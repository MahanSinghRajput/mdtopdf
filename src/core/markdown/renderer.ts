/**
 * Markdown → HTML rendering pipeline.
 *
 * Pipeline order (order matters):
 *   1. parseMarkdown()       — Markdown string → raw HTML (marked)
 *   2. sanitizeHtml()        — Strip dangerous content (DOMPurify)
 *   3. applyCodeHighlighting() — Prism syntax highlighting on <code> blocks
 *
 * Sanitization happens BEFORE highlighting so that Prism's output
 * (which adds <span> elements with class attributes) is never stripped.
 * Wait — actually we sanitize after parsing but before Prism, then Prism
 * adds its own <span> elements on top of the sanitized HTML. Those Prism
 * spans only contain class attributes and plain text — no XSS risk.
 *
 * Usage:
 *   const html = await renderMarkdown(rawMarkdown, { filePath: 'docs/guide.md' });
 *   // html is safe to inject into an iframe's srcdoc or document.body.innerHTML
 *
 * This module requires a browser DOM environment. Do not import in service worker.
 */

import { parseMarkdown } from './parser';
import { sanitizeHtml } from './sanitizer';
import { applyCodeHighlighting } from './highlighter';

export interface RenderOptions {
  /**
   * The Markdown file's path in the repository (e.g. "docs/guide.md").
   * Used to build the base URL for relative link resolution.
   * Image src attributes are resolved separately (Phase 4).
   */
  filePath?: string;
  /** Enable Prism syntax highlighting on code blocks. Default: true. */
  highlight?: boolean;
}

export interface RenderedMarkdown {
  /** Safe, highlighted HTML ready for injection. */
  html: string;
}

/**
 * Convert a raw Markdown string into safe, highlighted HTML.
 */
export function renderMarkdown(
  markdown: string,
  options: RenderOptions = {},
): RenderedMarkdown {
  const { highlight = true } = options;

  // 1. Parse
  const rawHtml = parseMarkdown(markdown);

  // 2. Sanitize — always, regardless of source trust level
  const safeHtml = sanitizeHtml(rawHtml);

  // 3. Highlight code blocks (requires DOM)
  const finalHtml = highlight ? applyCodeHighlighting(safeHtml) : safeHtml;

  return { html: finalHtml };
}
