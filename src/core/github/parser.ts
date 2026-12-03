import type { GitHubUrlResult } from '@/types';

// GitHub URL shapes we care about:
//   https://github.com/owner/repo
//   https://github.com/owner/repo/tree/branch
//   https://github.com/owner/repo/tree/branch/path/to/dir
//   https://github.com/owner/repo/blob/branch/path/to/file.md
//
// We deliberately do not support SSH URLs (git@github.com) since
// those never appear in the browser address bar.

const GITHUB_ORIGIN = 'https://github.com';

/**
 * Parse a GitHub URL from the browser address bar or user input.
 * Returns a typed discriminated union — callers must check `.valid`.
 */
export function parseGitHubUrl(raw: string): GitHubUrlResult {
  let url: URL;
  try {
    // Tolerate bare "github.com/owner/repo" without scheme.
    const normalized = raw.startsWith('http') ? raw : `https://${raw}`;
    url = new URL(normalized.trim());
  } catch {
    return { valid: false, reason: 'Not a valid URL.' };
  }

  if (url.hostname !== 'github.com') {
    return { valid: false, reason: 'URL must be on github.com.' };
  }

  // pathname = "/owner/repo[/tree|blob/branch[/...path]]"
  // Split and drop the leading empty segment.
  const segments = url.pathname.split('/').filter(Boolean);

  if (segments.length < 2) {
    return { valid: false, reason: 'URL must include a repository path (github.com/owner/repo).' };
  }

  const [owner, repo, verb, branch, ...rest] = segments;

  // Validate owner/repo names (GitHub allows alphanumeric, hyphens, underscores, dots).
  const namePattern = /^[a-zA-Z0-9._-]+$/;
  if (!namePattern.test(owner) || !namePattern.test(repo)) {
    return { valid: false, reason: 'Invalid repository owner or name.' };
  }

  if (!verb) {
    return { valid: true, owner, repo, branch: null, filePath: null, pageType: 'repo' };
  }

  if (verb !== 'tree' && verb !== 'blob') {
    // Covers /issues, /pulls, /actions etc.
    return {
      valid: true,
      owner,
      repo,
      branch: null,
      filePath: null,
      pageType: 'unknown',
    };
  }

  if (!branch) {
    return { valid: false, reason: 'URL is missing a branch name.' };
  }

  if (verb === 'blob') {
    const filePath = rest.join('/') || null;
    return { valid: true, owner, repo, branch, filePath, pageType: 'blob' };
  }

  // verb === 'tree'
  return { valid: true, owner, repo, branch, filePath: null, pageType: 'tree' };
}

/**
 * Returns true if the given URL is a GitHub.com page (any path).
 */
export function isGitHubUrl(url: string): boolean {
  try {
    return new URL(url).hostname === 'github.com';
  } catch {
    return false;
  }
}

/**
 * Build a canonical HTTPS GitHub repo URL.
 */
export function buildRepoUrl(owner: string, repo: string): string {
  return `${GITHUB_ORIGIN}/${owner}/${repo}`;
}

/**
 * Determine whether a file path is a Markdown file.
 */
export function isMarkdownPath(path: string): boolean {
  return /\.(md|markdown)$/i.test(path);
}

/**
 * Resolve a relative image path from a Markdown file's location to an
 * absolute path from the repository root.
 *
 * @param imageSrc    The src attribute from the Markdown, e.g. "../assets/logo.png"
 * @param mdFilePath  The Markdown file's path from repo root, e.g. "docs/guide.md"
 * @returns           Resolved path from repo root, e.g. "assets/logo.png"
 *                    Returns null for external URLs (http/https/data).
 */
export function resolveRelativeImagePath(
  imageSrc: string,
  mdFilePath: string,
): string | null {
  // External or data URLs — leave unchanged.
  if (/^(https?:|data:|\/\/)/i.test(imageSrc)) return null;

  // Treat the Markdown file's directory as the base.
  // e.g. "docs/guide.md" → base = "docs/"
  const mdDir = mdFilePath.includes('/')
    ? mdFilePath.slice(0, mdFilePath.lastIndexOf('/') + 1)
    : '';

  // Join and normalize using the URL constructor with a fake base.
  // This handles ../ and ./ correctly without Node.js path module.
  const fakeBase = `https://x.invalid/${mdDir}`;
  try {
    const resolved = new URL(imageSrc, fakeBase);
    // Strip the fake origin prefix and leading slash.
    return resolved.pathname.slice(1); // e.g. "assets/logo.png"
  } catch {
    return null;
  }
}

/**
 * Build a raw.githubusercontent.com URL for a file in a repo.
 */
export function buildRawGitHubUrl(
  owner: string,
  repo: string,
  branch: string,
  filePath: string,
): string {
  const encoded = filePath.split('/').map(encodeURIComponent).join('/');
  return `https://raw.githubusercontent.com/${owner}/${repo}/${branch}/${encoded}`;
}

/**
 * Generate a sanitized PDF filename from a repository name and file path.
 *
 * "owner/repo" + "docs/architecture.md" → "repo_docs-architecture.pdf"
 */
export function buildPdfFilename(
  repoName: string,
  filePath: string,
  format: 'repo-path' | 'path-only' = 'repo-path',
): string {
  // Strip .md / .markdown extension.
  const withoutExt = filePath.replace(/\.(md|markdown)$/i, '');
  // Replace path separators with dashes.
  const pathPart = withoutExt.replace(/\//g, '-');
  // Remove characters not safe in filenames.
  const sanitized = pathPart.replace(/[^a-zA-Z0-9._-]/g, '_');

  if (format === 'path-only') return `${sanitized}.pdf`;
  const repoSanitized = repoName.replace(/[^a-zA-Z0-9._-]/g, '_');
  return `${repoSanitized}_${sanitized}.pdf`;
}
