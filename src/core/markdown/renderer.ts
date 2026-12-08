/**
 * Markdown → HTML rendering pipeline.
 *
 * Pipeline order:
 *   1. parseMarkdown()       — Markdown string → raw HTML (marked)
 *   2. sanitizeHtml()        — Strip dangerous tags, schemes & event handlers (DOMPurify)
 *   3. resolveLinksInHtml()  — Rewrite relative links to GitHub URLs (optional repo context)
 *   4. resolveImagesInHtml() — Resolve relative images & embed as data URLs (async)
 *   5. applyCodeHighlighting() — Prism syntax highlighting on <code> blocks
 *
 * Sanitization ALWAYS runs immediately after parsing so untrusted Markdown
 * is neutralized before any DOM-based link/image resolution or highlighting.
 *
 * This module requires a browser DOM environment. Do not import in service worker.
 */

import { parseMarkdown } from './parser';
import { sanitizeHtml } from './sanitizer';
import { applyCodeHighlighting } from './highlighter';
import { resolveImagesInHtml, type ImageCache } from './image-resolver';
import { resolveLinksInHtml } from './link-resolver';
import type { ImageWarning, PdfTheme } from '@/types';

export interface RenderOptions {
  /**
   * The Markdown file's path in the repository (e.g. "docs/guide.md").
   */
  filePath?: string;
  /** Enable Prism syntax highlighting on code blocks. Default: true. */
  highlight?: boolean;
}

export interface RenderWithAssetsOptions extends RenderOptions {
  owner: string;
  repo: string;
  branch: string;
  filePath: string;
  theme?: PdfTheme;
  imageCache?: ImageCache;
  signal?: AbortSignal;
}

export interface RenderedMarkdown {
  /** Safe, highlighted HTML ready for injection. */
  html: string;
}

export interface RenderedMarkdownWithAssets extends RenderedMarkdown {
  totalImages: number;
  resolvedImages: number;
  imageWarnings: ImageWarning[];
}

/**
 * Tag <li> items containing task checkboxes with `.task-list-item` so renderers
 * that lack CSS `:has()` support (such as html2canvas) hide bullet markers cleanly.
 */
function markTaskListItems(html: string): string {
  const container = document.createElement('div');
  container.innerHTML = html;
  container.querySelectorAll('li').forEach((li) => {
    const first = li.firstElementChild;
    if (first && first.tagName === 'INPUT' && first.getAttribute('type') === 'checkbox') {
      li.classList.add('task-list-item');
    }
  });
  return container.innerHTML;
}

/**
 * Synchronous Markdown → safe, highlighted HTML (without asset resolution).
 */
export function renderMarkdown(
  markdown: string,
  options: RenderOptions = {},
): RenderedMarkdown {
  const { highlight = true } = options;

  const rawHtml = parseMarkdown(markdown);
  const safeHtml = markTaskListItems(sanitizeHtml(rawHtml));
  const finalHtml = highlight ? applyCodeHighlighting(safeHtml) : safeHtml;

  return { html: finalHtml };
}

/**
 * Full async Markdown → HTML pipeline including relative link resolution and
 * relative/external image fetching & data-URL embedding.
 */
export async function renderMarkdownWithAssets(
  markdown: string,
  options: RenderWithAssetsOptions,
): Promise<RenderedMarkdownWithAssets> {
  const {
    owner,
    repo,
    branch,
    filePath,
    theme = 'light',
    highlight = true,
    imageCache,
    signal,
  } = options;

  const rawHtml = parseMarkdown(markdown);
  const safeHtml = markTaskListItems(sanitizeHtml(rawHtml));

  const linkedHtml = resolveLinksInHtml(safeHtml, {
    owner,
    repo,
    branch,
    filePath,
  });

  const imageResult = await resolveImagesInHtml(linkedHtml, {
    owner,
    repo,
    branch,
    filePath,
    theme,
    cache: imageCache,
    signal,
  });

  const finalHtml = highlight
    ? applyCodeHighlighting(imageResult.html)
    : imageResult.html;

  return {
    html: finalHtml,
    totalImages: imageResult.totalImages,
    resolvedImages: imageResult.resolvedCount,
    imageWarnings: imageResult.warnings,
  };
}
