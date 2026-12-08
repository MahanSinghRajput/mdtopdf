// Core domain types shared across popup, background and core modules.
// Keep these pure data types — no class instances, no functions.

export interface RepoContext {
  owner: string;
  repo: string;
  branch: string;
  /** The URL the user is currently viewing, if on GitHub. */
  currentUrl?: string;
  /** If the user is on a specific Markdown file page. */
  currentFilePath?: string;
}

export interface ParsedGitHubUrl {
  valid: true;
  owner: string;
  repo: string;
  branch: string | null;
  /** The file path if on a blob URL, e.g. "docs/README.md". */
  filePath: string | null;
  /** The directory path if on a tree subpath URL, e.g. "docs" or "docs/api". */
  dirPath: string | null;
  /** The page type inferred from the URL structure. */
  pageType: 'repo' | 'blob' | 'tree' | 'unknown';
}

export interface InvalidGitHubUrl {
  valid: false;
  reason: string;
}

export type GitHubUrlResult = ParsedGitHubUrl | InvalidGitHubUrl;

export interface MarkdownFile {
  /** Full path from repo root, e.g. "docs/architecture.md". */
  path: string;
  /** SHA from the Git tree. */
  sha: string;
  size: number;
}

export interface RepoTree {
  files: MarkdownFile[];
  /**
   * True when the GitHub API returned a truncated recursive tree and we used
   * the Contents API fallback. If the fallback also hit its request cap, some
   * files may still be missing — the UI should warn the user.
   */
  truncated: boolean;
}

// GitHub REST API response shapes (only the fields we use).

export interface GitHubRepoInfo {
  default_branch: string;
  private: boolean;
  full_name: string;
}

export interface GitHubTreeItem {
  path: string;
  type: 'blob' | 'tree' | 'commit';
  sha: string;
  size?: number;
  url: string;
}

export interface GitHubTreeResponse {
  sha: string;
  tree: GitHubTreeItem[];
  truncated: boolean;
}

export interface GitHubContentsItem {
  name: string;
  path: string;
  type: 'file' | 'dir' | 'symlink' | 'submodule';
  sha: string;
  size: number;
  download_url: string | null;
}

// Hierarchical tree node for the file explorer UI.
// Directories only appear if they contain at least one Markdown file (deep).
export interface TreeNode {
  type: 'file' | 'dir';
  name: string;
  path: string;
  // Only set for file nodes.
  file?: MarkdownFile;
  // Only set for dir nodes.
  children?: TreeNode[];
}

export type ExportStatus = 'idle' | 'processing' | 'done' | 'error';

export interface ImageWarning {
  /** Original src attribute found in the Markdown/HTML. */
  originalSrc: string;
  /** Resolved fetch URL, if resolution succeeded. */
  resolvedUrl?: string;
  /** Human-readable reason the image could not be embedded. */
  reason: string;
}

export interface ImageResolutionResult {
  /** HTML with resolved images embedded as data URLs (or fallback placeholders). */
  html: string;
  /** Total <img> elements found in the document. */
  totalImages: number;
  /** Number of images successfully embedded or verified ready. */
  resolvedCount: number;
  /** Warnings for images that failed to fetch, decode, or had unsupported formats. */
  warnings: ImageWarning[];
}

export interface ExportJob {
  file: MarkdownFile;
  status: ExportStatus;
  error?: string;
}

export type PdfPageSize = 'A4' | 'Letter';
export type PdfOrientation = 'portrait' | 'landscape';
export type PdfTheme = 'light' | 'dark';
export type CodeTheme = 'github' | 'monokai' | 'dracula';

export interface PdfSettings {
  pageSize: PdfPageSize;
  orientation: PdfOrientation;
  theme: PdfTheme;
  codeTheme: CodeTheme;
  includeTableOfContents: boolean;
  filenameFormat: 'repo-path' | 'path-only';
}

export const DEFAULT_PDF_SETTINGS: PdfSettings = {
  pageSize: 'A4',
  orientation: 'portrait',
  theme: 'light',
  codeTheme: 'github',
  includeTableOfContents: false,
  filenameFormat: 'repo-path',
};

export interface PdfGenerationInput {
  owner: string;
  repo: string;
  branch: string;
  filePath: string;
  settings: PdfSettings;
}

export interface PdfGenerationResult {
  filename: string;
  dataUrl: string;
  pageCount: number;
  totalImages: number;
  resolvedImages: number;
  imageWarnings: ImageWarning[];
}

export interface ExportFileSuccess {
  success: true;
  filename: string;
  pageCount: number;
  totalImages: number;
  resolvedImages: number;
  imageWarnings: ImageWarning[];
}

export interface ExportFileFailure {
  success: false;
  filename: string;
  error: string;
}

export type ExportFileResponse = ExportFileSuccess | ExportFileFailure;

// Message types for popup ↔ service worker ↔ offscreen communication.
export type MessageType =
  | 'GET_ACTIVE_TAB_URL'
  | 'DOWNLOAD_PDF'
  | 'EXPORT_FILE'
  | 'OFFSCREEN_PING'
  | 'OFFSCREEN_RENDER_PDF';

export interface GetActiveTabUrlMessage {
  target?: 'background';
  type: 'GET_ACTIVE_TAB_URL';
}

export interface DownloadPdfMessage {
  target?: 'background';
  type: 'DOWNLOAD_PDF';
  dataUrl: string;
  filename: string;
}

export interface ExportFileMessage {
  target: 'background';
  type: 'EXPORT_FILE';
  payload: PdfGenerationInput;
}

export interface OffscreenPingMessage {
  target: 'offscreen';
  type: 'OFFSCREEN_PING';
}

export interface OffscreenRenderPdfMessage {
  target: 'offscreen';
  type: 'OFFSCREEN_RENDER_PDF';
  payload: PdfGenerationInput;
}

export type ExtensionMessage =
  | GetActiveTabUrlMessage
  | DownloadPdfMessage
  | ExportFileMessage
  | OffscreenPingMessage
  | OffscreenRenderPdfMessage;

export interface GetActiveTabUrlResponse {
  url: string | null;
}

export interface DownloadPdfResponse {
  success: boolean;
  error?: string;
}

export type OffscreenRenderPdfResponse =
  | { success: true; result: PdfGenerationResult }
  | { success: false; error: string };
