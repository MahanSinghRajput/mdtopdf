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

  const [owner, rawRepo, verb, rawBranch, ...rest] = segments;

  const RESERVED_OWNER_PATHS = new Set([
    'settings',
    'orgs',
    'organizations',
    'marketplace',
    'explore',
    'topics',
    'trending',
    'collections',
    'events',
    'sponsors',
    'features',
    'enterprise',
    'pricing',
    'login',
    'signup',
    'search',
    'pulls',
    'issues',
    'notifications',
    'codespaces',
    'copilot',
  ]);

  if (RESERVED_OWNER_PATHS.has(owner.toLowerCase())) {
    return { valid: false, reason: 'URL does not point to a GitHub repository.' };
  }

  const repo = !verb ? rawRepo.replace(/\.git$/i, '') : rawRepo;

  // Validate owner/repo names (GitHub allows alphanumeric, hyphens, underscores, dots).
  const namePattern = /^[a-zA-Z0-9._-]+$/;
  if (!namePattern.test(owner) || !repo || !namePattern.test(repo)) {
    return { valid: false, reason: 'Invalid repository owner or name.' };
  }

  if (!verb) {
    return {
      valid: true,
      owner,
      repo,
      branch: null,
      filePath: null,
      dirPath: null,
      pageType: 'repo',
    };
  }

  if (verb !== 'tree' && verb !== 'blob') {
    // Covers /issues, /pulls, /actions etc.
    return {
      valid: true,
      owner,
      repo,
      branch: null,
      filePath: null,
      dirPath: null,
      pageType: 'unknown',
    };
  }

  if (!rawBranch) {
    return { valid: false, reason: 'URL is missing a branch name.' };
  }

  const branch = safeDecodeURIComponent(rawBranch);

  if (verb === 'blob') {
    const filePath = rest.map((s) => safeDecodeURIComponent(s)).join('/') || null;
    return {
      valid: true,
      owner,
      repo,
      branch,
      filePath,
      dirPath: null,
      pageType: 'blob',
    };
  }

  // verb === 'tree'
  const dirPath = rest.map((s) => safeDecodeURIComponent(s)).join('/') || null;
  return {
    valid: true,
    owner,
    repo,
    branch,
    filePath: null,
    dirPath,
    pageType: 'tree',
  };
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
 * @returns           Decoded, normalized path from repo root, e.g. "assets/logo.png"
 *                    Returns null for external URLs (http/https/data) or empty/anchor-only src.
 */
export function resolveRelativeImagePath(
  imageSrc: string,
  mdFilePath: string,
): string | null {
  const trimmed = imageSrc.trim();
  if (!trimmed || trimmed.startsWith('#')) return null;

  // External, protocol-relative, or inline URLs — leave unchanged.
  if (/^(https?:|data:|blob:|\/\/)/i.test(trimmed)) return null;

  // Treat the Markdown file's directory as the base.
  // e.g. "docs/guide.md" → base = "docs/"
  const normalizedMdPath = mdFilePath.replace(/^\/+/, '');
  const mdDir = normalizedMdPath.includes('/')
    ? normalizedMdPath.slice(0, normalizedMdPath.lastIndexOf('/') + 1)
    : '';

  // Join and normalize using the URL constructor with a fake base.
  // This handles ../, ./, and leading / (repo root) cleanly.
  const fakeBase = `https://x.invalid/${mdDir}`;
  try {
    const resolved = new URL(trimmed, fakeBase);
    // Only accept paths that stayed on our fake host.
    if (resolved.hostname !== 'x.invalid') return null;

    // Strip leading slash and decode percent-encoded segments so downstream
    // buildRawGitHubUrl encodes them exactly once without double-encoding %20.
    const rawPath = resolved.pathname.slice(1);
    if (!rawPath) return null;

    return rawPath
      .split('/')
      .map((seg) => safeDecodeURIComponent(seg))
      .join('/');
  } catch {
    return null;
  }
}

/**
 * Safely decode a URI component, returning the original string if malformed
 * (e.g. a literal "%" character in a filename).
 */
export function safeDecodeURIComponent(segment: string): string {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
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
  const encodedPath = filePath
    .replace(/^\/+/, '')
    .split('/')
    .map((seg) => encodeURIComponent(safeDecodeURIComponent(seg)))
    .join('/');
  const encodedBranch = branch
    .split('/')
    .map((seg) => encodeURIComponent(safeDecodeURIComponent(seg)))
    .join('/');
  return `https://raw.githubusercontent.com/${owner}/${repo}/${encodedBranch}/${encodedPath}`;
}

/**
 * Resolve a relative link (href) from a Markdown file's location to a GitHub
 * web URL (blob/tree), preserving query strings and #fragments.
 * Returns null for absolute URLs, mailto/tel links, or same-document #anchors.
 */
export function resolveRelativeLinkUrl(
  href: string,
  owner: string,
  repo: string,
  branch: string,
  mdFilePath: string,
): string | null {
  const trimmed = href.trim();
  if (!trimmed || trimmed.startsWith('#')) return null;
  if (/^(https?:|mailto:|tel:|data:|javascript:|\/\/)/i.test(trimmed)) return null;

  const normalizedMdPath = mdFilePath.replace(/^\/+/, '');
  const mdDir = normalizedMdPath.includes('/')
    ? normalizedMdPath.slice(0, normalizedMdPath.lastIndexOf('/') + 1)
    : '';

  const fakeBase = `https://x.invalid/${mdDir}`;
  try {
    const resolved = new URL(trimmed, fakeBase);
    if (resolved.hostname !== 'x.invalid') return null;

    const repoPath = resolved.pathname.slice(1);
    if (!repoPath) {
      return `${GITHUB_ORIGIN}/${owner}/${repo}/tree/${branch}${resolved.hash}`;
    }

    const encodedPath = repoPath
      .split('/')
      .map((seg) => encodeURIComponent(safeDecodeURIComponent(seg)))
      .join('/');

    // Use /blob/ by default (GitHub redirects /blob/ for directories to /tree/ automatically,
    // except trailing slash clearly indicates a directory).
    const verb = repoPath.endsWith('/') ? 'tree' : 'blob';
    return `${GITHUB_ORIGIN}/${owner}/${repo}/${verb}/${branch}/${encodedPath}${resolved.search}${resolved.hash}`;
  } catch {
    return null;
  }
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
