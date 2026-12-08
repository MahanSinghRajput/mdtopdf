/**
 * Relative & external image resolver for GitHub Markdown documents.
 *
 * Responsibilities:
 *   1. Parse sanitized HTML and locate all <img> elements.
 *   2. Handle GitHub theme fragments (#gh-dark-mode-only / #gh-light-mode-only).
 *   3. Resolve relative paths (./, ../, /, URL-encoded) against the Markdown
 *      file's actual directory in the repository, constructing raw.githubusercontent.com URLs.
 *   4. Normalize github.com/.../blob/... image URLs to raw.githubusercontent.com.
 *   5. Fetch images with concurrency control, timeout, and optional shared cache.
 *   6. Convert fetched images to self-contained data: URLs for reliable PDF rendering.
 *   7. Replace unavailable or unsupported images with a clean fallback block and
 *      collect structured ImageWarning entries without aborting the conversion.
 *
 * Requires a browser DOM environment (popup or offscreen document).
 */

import { buildRawGitHubUrl, resolveRelativeImagePath } from '@/core/github/parser';
import type { ImageResolutionResult, ImageWarning, PdfTheme } from '@/types';

const IMAGE_FETCH_TIMEOUT_MS = 10_000;
const IMAGE_CONCURRENCY = 4;

const EXTENSION_MIME_MAP: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
  svg: 'image/svg+xml',
  bmp: 'image/bmp',
  ico: 'image/x-icon',
  avif: 'image/avif',
};

const SUPPORTED_IMAGE_MIMES = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/gif',
  'image/webp',
  'image/svg+xml',
  'image/bmp',
  'image/x-icon',
  'image/vnd.microsoft.icon',
  'image/avif',
]);

export interface ImageCacheEntry {
  dataUrl: string;
}

export type ImageCache = Map<string, Promise<ImageCacheEntry>>;

export interface ResolveImagesOptions {
  owner: string;
  repo: string;
  branch: string;
  /** Markdown file path from repository root, e.g. "docs/architecture.md". */
  filePath: string;
  /** Active PDF theme — used to filter #gh-dark-mode-only / #gh-light-mode-only images. */
  theme?: PdfTheme;
  /** Optional shared cache across bulk exports to avoid duplicate image fetches. */
  cache?: ImageCache;
  signal?: AbortSignal;
}

/**
 * Resolve and embed all images in a sanitized HTML string.
 * Never throws for individual image failures — reports them via `warnings`.
 */
export async function resolveImagesInHtml(
  sanitizedHtml: string,
  options: ResolveImagesOptions,
): Promise<ImageResolutionResult> {
  const { owner, repo, branch, filePath, theme = 'light', cache, signal } = options;

  const container = document.createElement('div');
  container.innerHTML = sanitizedHtml;

  const images = Array.from(container.querySelectorAll('img'));
  if (images.length === 0) {
    return {
      html: container.innerHTML,
      totalImages: 0,
      resolvedCount: 0,
      warnings: [],
    };
  }

  const warnings: ImageWarning[] = [];
  let totalImages = 0;
  let resolvedCount = 0;

  // Build per-image resolution tasks.
  const tasks: Array<() => Promise<void>> = [];

  for (const img of images) {
    const rawSrc = img.getAttribute('src')?.trim() ?? '';

    // Respect GitHub's theme-only image hash convention.
    if (shouldHideForTheme(rawSrc, theme)) {
      img.remove();
      continue;
    }

    totalImages++;

    if (!rawSrc) {
      replaceWithFallback(img, img.getAttribute('alt') || 'Image', '(empty src)');
      warnings.push({ originalSrc: rawSrc, reason: 'Image has an empty src attribute.' });
      continue;
    }

    // Already an embedded data:image/* URL — validate format and keep.
    if (/^data:image\//i.test(rawSrc)) {
      img.removeAttribute('loading');
      resolvedCount++;
      continue;
    }

    // Reject unsafe or unsupported non-image data/blob schemes.
    if (/^(javascript:|vbscript:|data:)/i.test(rawSrc)) {
      replaceWithFallback(img, img.getAttribute('alt') || 'Image', rawSrc);
      warnings.push({ originalSrc: rawSrc, reason: 'Unsupported or unsafe image URL scheme.' });
      continue;
    }

    const target = resolveFetchTarget(rawSrc, owner, repo, branch, filePath);
    if (!target) {
      replaceWithFallback(img, img.getAttribute('alt') || 'Image', rawSrc);
      warnings.push({ originalSrc: rawSrc, reason: 'Could not resolve image path.' });
      continue;
    }

    tasks.push(async () => {
      try {
        const entry = await fetchImageCached(target.fetchUrl, cache, signal);
        img.setAttribute('src', entry.dataUrl);
        img.removeAttribute('loading');
        img.removeAttribute('srcset');
        resolvedCount++;
      } catch (err) {
        if (signal?.aborted) throw err;
        const reason = err instanceof Error ? err.message : 'Failed to load image.';

        if (target.isExternal) {
          // External CDN images may block fetch via CORS while still loading in <img>,
          // or genuinely fail (404). Probe via Image element before replacing.
          const reachable = await probeRemoteImage(target.fetchUrl, signal);
          if (reachable) {
            img.setAttribute('src', target.fetchUrl);
            img.removeAttribute('loading');
            warnings.push({
              originalSrc: rawSrc,
              resolvedUrl: target.fetchUrl,
              reason: 'External image kept as remote URL (CORS prevented local embedding).',
            });
            resolvedCount++;
            return;
          }
        }

        replaceWithFallback(img, img.getAttribute('alt') || 'Image', rawSrc);
        warnings.push({
          originalSrc: rawSrc,
          resolvedUrl: target.fetchUrl,
          reason,
        });
      }
    });
  }

  await runWithConcurrency(tasks, IMAGE_CONCURRENCY, signal);

  return {
    html: container.innerHTML,
    totalImages,
    resolvedCount,
    warnings,
  };
}

interface FetchTarget {
  fetchUrl: string;
  isExternal: boolean;
}

/**
 * Determine the concrete fetch URL for an img src attribute.
 */
export function resolveFetchTarget(
  rawSrc: string,
  owner: string,
  repo: string,
  branch: string,
  mdFilePath: string,
): FetchTarget | null {
  const trimmed = rawSrc.trim();

  // Protocol-relative external URL (//example.com/foo.png)
  if (trimmed.startsWith('//')) {
    return { fetchUrl: `https:${trimmed}`, isExternal: true };
  }

  // Absolute HTTP/HTTPS URL
  if (/^https?:\/\//i.test(trimmed)) {
    const rewrittenGitHub = rewriteGitHubBlobImageUrl(trimmed);
    if (rewrittenGitHub) {
      return { fetchUrl: rewrittenGitHub, isExternal: false };
    }
    return { fetchUrl: trimmed, isExternal: true };
  }

  // Relative path in the repository
  const repoRelativePath = resolveRelativeImagePath(trimmed, mdFilePath);
  if (!repoRelativePath) return null;

  const rawUrl = buildRawGitHubUrl(owner, repo, branch, repoRelativePath);
  return { fetchUrl: rawUrl, isExternal: false };
}

/**
 * Convert GitHub web blob image URLs into raw.githubusercontent.com URLs.
 * e.g. https://github.com/owner/repo/blob/main/assets/pic.png?raw=true
 *   -> https://raw.githubusercontent.com/owner/repo/main/assets/pic.png
 */
export function rewriteGitHubBlobImageUrl(urlStr: string): string | null {
  try {
    const url = new URL(urlStr);
    if (url.hostname !== 'github.com') return null;

    const segments = url.pathname.split('/').filter(Boolean);
    // Expected: [owner, repo, 'blob' | 'raw', branch, ...path]
    if (segments.length < 5) return null;
    const [owner, repo, verb, branch, ...rest] = segments;
    if (verb !== 'blob' && verb !== 'raw') return null;

    const filePath = rest.join('/');
    if (!filePath) return null;

    return buildRawGitHubUrl(owner, repo, branch, filePath);
  } catch {
    return null;
  }
}

function shouldHideForTheme(src: string, theme: PdfTheme): boolean {
  const lower = src.toLowerCase();
  if (theme === 'light' && lower.includes('#gh-dark-mode-only')) return true;
  if (theme === 'dark' && lower.includes('#gh-light-mode-only')) return true;
  return false;
}

async function fetchImageCached(
  url: string,
  cache?: ImageCache,
  signal?: AbortSignal,
): Promise<ImageCacheEntry> {
  if (cache) {
    const existing = cache.get(url);
    if (existing) return existing;
  }

  const promise = fetchImageAsDataUrl(url, signal);

  if (cache) {
    cache.set(url, promise);
    // Evict failed cache entries so retries can try again.
    promise.catch(() => {
      if (cache.get(url) === promise) {
        cache.delete(url);
      }
    });
  }

  return promise;
}

async function fetchImageAsDataUrl(
  url: string,
  outerSignal?: AbortSignal,
): Promise<ImageCacheEntry> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), IMAGE_FETCH_TIMEOUT_MS);

  const onOuterAbort = () => controller.abort();
  outerSignal?.addEventListener('abort', onOuterAbort, { once: true });

  try {
    const response = await fetch(url, { signal: controller.signal });
    if (!response.ok) {
      throw new Error(`Image request failed (HTTP ${response.status}).`);
    }

    const rawBlob = await response.blob();
    const mimeType = resolveImageMimeType(rawBlob.type, url);
    if (!mimeType) {
      throw new Error(
        `Unsupported image format (${rawBlob.type || 'unknown content type'}).`,
      );
    }

    const typedBlob =
      rawBlob.type === mimeType ? rawBlob : new Blob([rawBlob], { type: mimeType });

    const dataUrl = await blobToDataUrl(typedBlob);
    return { dataUrl };
  } catch (err) {
    if (controller.signal.aborted && !outerSignal?.aborted) {
      throw new Error('Image request timed out.');
    }
    throw err;
  } finally {
    clearTimeout(timer);
    outerSignal?.removeEventListener('abort', onOuterAbort);
  }
}

/**
 * Determine a valid image MIME type from the HTTP Content-Type or URL extension.
 * Returns null if the response is clearly not a supported image (e.g. text/html).
 */
export function resolveImageMimeType(contentType: string, url: string): string | null {
  const normalized = contentType.split(';')[0].trim().toLowerCase();

  if (normalized === 'text/html' || normalized === 'application/json') {
    return null;
  }

  if (SUPPORTED_IMAGE_MIMES.has(normalized)) {
    return normalized;
  }

  // raw.githubusercontent.com sometimes returns text/plain or application/octet-stream
  // for .svg or binary image assets — infer from the file extension.
  if (
    !normalized ||
    normalized === 'application/octet-stream' ||
    normalized === 'text/plain'
  ) {
    const ext = extractExtension(url);
    if (ext && EXTENSION_MIME_MAP[ext]) {
      return EXTENSION_MIME_MAP[ext];
    }
  }

  // Fallback for other image/* subtypes (e.g. image/tiff)
  if (normalized.startsWith('image/')) {
    return normalized;
  }

  return null;
}

function extractExtension(urlStr: string): string | null {
  try {
    const pathname = new URL(urlStr).pathname;
    const lastSegment = pathname.split('/').pop() ?? '';
    const dot = lastSegment.lastIndexOf('.');
    if (dot === -1) return null;
    return lastSegment.slice(dot + 1).toLowerCase();
  } catch {
    return null;
  }
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Failed to encode image as data URL.'));
      }
    };
    reader.onerror = () => reject(new Error('Failed to read image blob.'));
    reader.readAsDataURL(blob);
  });
}

function probeRemoteImage(url: string, signal?: AbortSignal): Promise<boolean> {
  if (signal?.aborted) return Promise.resolve(false);

  return new Promise((resolve) => {
    const probe = new Image();
    let settled = false;

    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      probe.onload = null;
      probe.onerror = null;
      resolve(ok);
    };

    const timer = setTimeout(() => finish(false), 5000);
    probe.onload = () => finish(true);
    probe.onerror = () => finish(false);
    probe.src = url;
  });
}

function replaceWithFallback(img: HTMLImageElement, alt: string, src: string): void {
  const doc = img.ownerDocument;
  const fallback = doc.createElement('div');
  fallback.className = 'md-image-fallback';
  fallback.setAttribute('role', 'img');
  fallback.setAttribute('aria-label', alt);

  const label = doc.createElement('span');
  label.className = 'md-image-fallback-title';
  label.textContent = alt ? `Image unavailable: ${alt}` : 'Image unavailable';

  const detail = doc.createElement('span');
  detail.className = 'md-image-fallback-src';
  detail.textContent = src;

  fallback.appendChild(label);
  fallback.appendChild(detail);

  img.replaceWith(fallback);
}

async function runWithConcurrency(
  tasks: Array<() => Promise<void>>,
  limit: number,
  signal?: AbortSignal,
): Promise<void> {
  let index = 0;
  async function worker() {
    while (index < tasks.length) {
      if (signal?.aborted) return;
      const current = index++;
      await tasks[current]();
    }
  }

  const workers = Array.from({ length: Math.min(limit, tasks.length) }, () => worker());
  await Promise.all(workers);
}

/**
 * Wait until all <img> elements inside a DOM root (such as an iframe body)
 * have finished loading/decoding before PDF rendering begins.
 */
export async function waitForImagesLoaded(
  root: ParentNode,
  timeoutMs = 8000,
): Promise<void> {
  const imgs = Array.from(root.querySelectorAll('img'));
  if (imgs.length === 0) return;

  await Promise.all(
    imgs.map(
      (img) =>
        new Promise<void>((resolve) => {
          if (img.complete) {
            resolve();
            return;
          }

          let settled = false;
          const done = () => {
            if (settled) return;
            settled = true;
            clearTimeout(timer);
            img.removeEventListener('load', done);
            img.removeEventListener('error', done);
            resolve();
          };

          const timer = setTimeout(done, timeoutMs);
          img.addEventListener('load', done);
          img.addEventListener('error', done);
        }),
    ),
  );
}
