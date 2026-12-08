/**
 * Relative link resolver for sanitized Markdown HTML.
 *
 * Converts relative <a href="..."> links against the Markdown file's
 * location in the repository into clickable GitHub web URLs, while leaving
 * same-document #anchors, mailto:, and external https:// links intact.
 */

import { resolveRelativeLinkUrl } from '@/core/github/parser';

export interface ResolveLinksOptions {
  owner: string;
  repo: string;
  branch: string;
  filePath: string;
}

/**
 * Rewrite relative <a href="..."> attributes in sanitized HTML to full
 * GitHub blob/tree URLs.
 */
export function resolveLinksInHtml(
  sanitizedHtml: string,
  options: ResolveLinksOptions,
): string {
  const { owner, repo, branch, filePath } = options;

  const container = document.createElement('div');
  container.innerHTML = sanitizedHtml;

  const links = container.querySelectorAll('a[href]');
  if (links.length === 0) return sanitizedHtml;

  for (const anchor of links) {
    const href = anchor.getAttribute('href');
    if (!href) continue;

    const resolved = resolveRelativeLinkUrl(href, owner, repo, branch, filePath);
    if (resolved) {
      anchor.setAttribute('href', resolved);
      anchor.setAttribute('target', '_blank');
      anchor.setAttribute('rel', 'noopener noreferrer');
    } else if (/^https?:\/\//i.test(href)) {
      anchor.setAttribute('target', '_blank');
      anchor.setAttribute('rel', 'noopener noreferrer');
    }
  }

  return container.innerHTML;
}
