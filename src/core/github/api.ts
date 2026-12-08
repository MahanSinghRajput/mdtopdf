/**
 * GitHub REST API client for the extension.
 *
 * Scope: public repository data only. No auth token in Phase 1.
 * Unauthenticated rate limit: 60 requests/hour per IP.
 *
 * All functions throw `GitHubApiError` on HTTP errors so callers can
 * distinguish API failures from network failures.
 */

import type {
  GitHubRepoInfo,
  GitHubTreeResponse,
  GitHubContentsItem,
  MarkdownFile,
  RepoTree,
} from '@/types';
import { buildRawGitHubUrl, isMarkdownPath } from './parser';

const API_BASE = 'https://api.github.com';

// Maximum number of Contents API requests when falling back from a truncated tree.
// At 60 req/hour unauthenticated this caps exposure to ~3 minutes of rate-limit budget.
const CONTENTS_FALLBACK_REQUEST_CAP = 40;

export class GitHubApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly isRateLimit: boolean = false,
  ) {
    super(message);
    this.name = 'GitHubApiError';
  }
}

async function apiFetch<T>(path: string, signal?: AbortSignal): Promise<T> {
  const url = path.startsWith('http') ? path : `${API_BASE}${path}`;

  const response = await fetch(url, {
    headers: {
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
    },
    signal,
  });

  if (!response.ok) {
    const isRateLimit = response.status === 403 || response.status === 429;
    const body = await response.json().catch(() => ({}));
    const message =
      (body as { message?: string }).message ??
      `GitHub API error ${response.status}`;

    if (isRateLimit) {
      const rateLimitRemaining = response.headers.get('X-RateLimit-Remaining');
      const rateLimitReset = response.headers.get('X-RateLimit-Reset');
      if (response.status === 429 || rateLimitRemaining === '0') {
        const resetText = formatRateLimitReset(rateLimitReset);
        throw new GitHubApiError(
          `GitHub API rate limit reached${resetText}.`,
          response.status,
          true,
        );
      }
    }

    if (response.status === 404) {
      throw new GitHubApiError(
        'Repository not found, private, or the branch/path does not exist.',
        404,
      );
    }

    throw new GitHubApiError(message, response.status, response.status === 429);
  }

  return response.json() as Promise<T>;
}

function formatRateLimitReset(resetHeader: string | null): string {
  if (!resetHeader) return ' — try again later';
  const epochSeconds = Number(resetHeader);
  if (!Number.isFinite(epochSeconds) || epochSeconds <= 0) return '';
  const resetDate = new Date(epochSeconds * 1000);
  const timeStr = resetDate.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  });
  return ` (resets around ${timeStr})`;
}

/**
 * Fetch basic repository metadata: default branch, visibility.
 * Used when the user navigates to a bare repo URL without a branch.
 */
export async function fetchRepoInfo(
  owner: string,
  repo: string,
  signal?: AbortSignal,
): Promise<GitHubRepoInfo> {
  return apiFetch<GitHubRepoInfo>(
    `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`,
    signal,
  );
}

/**
 * Fetch the full Markdown file list for a repository.
 *
 * Strategy:
 * 1. Try the recursive Git tree API — fast, single request.
 * 2. If the response is truncated (> ~100k files in the repo),
 *    fall back to traversing directories via the Contents API.
 *    The fallback is capped at CONTENTS_FALLBACK_REQUEST_CAP requests
 *    to protect the unauthenticated rate limit budget.
 */
export async function fetchRepoTree(
  owner: string,
  repo: string,
  branch: string,
  signal?: AbortSignal,
): Promise<RepoTree> {
  const treeResponse = await apiFetch<GitHubTreeResponse>(
    `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/git/trees/${encodeURIComponent(branch)}?recursive=1`,
    signal,
  );

  if (!treeResponse.truncated) {
    const files = treeResponse.tree
      .filter((item) => item.type === 'blob' && isMarkdownPath(item.path))
      .map((item) => ({
        path: item.path,
        sha: item.sha,
        size: item.size ?? 0,
      }));

    return { files, truncated: false };
  }

  // Tree is truncated — fall back to the Contents API.
  // This is rare (requires a repo with > ~100k total files).
  const { files, hitCap } = await fetchTreeViaContents(
    owner,
    repo,
    branch,
    signal,
  );

  return { files, truncated: hitCap };
}

/**
 * Traverse the repository directory tree using the Contents API.
 * BFS traversal capped at CONTENTS_FALLBACK_REQUEST_CAP requests.
 * Returns all Markdown files found within that budget.
 */
async function fetchTreeViaContents(
  owner: string,
  repo: string,
  branch: string,
  signal?: AbortSignal,
): Promise<{ files: MarkdownFile[]; hitCap: boolean }> {
  const files: MarkdownFile[] = [];
  const queue: string[] = ['']; // start from root
  let requestCount = 0;

  while (queue.length > 0 && requestCount < CONTENTS_FALLBACK_REQUEST_CAP) {
    const dirPath = queue.shift()!;
    const encodedOwner = encodeURIComponent(owner);
    const encodedRepo = encodeURIComponent(repo);
    const encodedBranch = encodeURIComponent(branch);
    const encodedDir = dirPath
      ? dirPath.split('/').map(encodeURIComponent).join('/')
      : '';
    const apiPath = encodedDir
      ? `/repos/${encodedOwner}/${encodedRepo}/contents/${encodedDir}?ref=${encodedBranch}`
      : `/repos/${encodedOwner}/${encodedRepo}/contents?ref=${encodedBranch}`;

    requestCount++;

    let items: GitHubContentsItem[];
    try {
      items = await apiFetch<GitHubContentsItem[]>(apiPath, signal);
    } catch (err) {
      // If a single directory fetch fails, skip it rather than aborting everything.
      console.warn(`[api] Contents fetch failed for "${dirPath}":`, err);
      continue;
    }

    // Defensive check: the API returns a single object (not array) for files.
    if (!Array.isArray(items)) continue;

    for (const item of items) {
      if (item.type === 'file' && isMarkdownPath(item.path)) {
        files.push({ path: item.path, sha: item.sha, size: item.size });
      } else if (item.type === 'dir') {
        queue.push(item.path);
      }
    }
  }

  const hitCap = requestCount >= CONTENTS_FALLBACK_REQUEST_CAP && queue.length > 0;
  return { files, hitCap };
}

/**
 * Fetch the raw Markdown content of a file.
 * Uses raw.githubusercontent.com — does not count against API rate limits.
 */
export async function fetchRawMarkdown(
  owner: string,
  repo: string,
  branch: string,
  filePath: string,
  signal?: AbortSignal,
): Promise<string> {
  const url = buildRawGitHubUrl(owner, repo, branch, filePath);

  const response = await fetch(url, { signal });

  if (!response.ok) {
    throw new Error(
      `Failed to fetch ${filePath}: HTTP ${response.status}`,
    );
  }

  return response.text();
}
