/**
 * Table of Contents builder & post-pagination page number updater.
 *
 * All DOM text insertion uses `textContent` (never HTML interpolation)
 * to preserve sanitization guarantees.
 */

const MAX_TOC_HEADINGS = 60;

/**
 * Extract h1–h3 headings and prepend a Table of Contents block.
 * Returns the original HTML unchanged if the document has no headings.
 */
export function injectTableOfContents(html: string): string {
  const container = document.createElement('div');
  container.innerHTML = html;

  const headings = Array.from(
    container.querySelectorAll<HTMLElement>('h1, h2, h3'),
  ).slice(0, MAX_TOC_HEADINGS);

  if (headings.length === 0) return html;

  const nav = document.createElement('nav');
  nav.className = 'pdf-toc';
  nav.setAttribute('aria-label', 'Table of Contents');

  const title = document.createElement('h2');
  title.textContent = 'Table of Contents';
  nav.appendChild(title);

  const list = document.createElement('ol');
  list.className = 'pdf-toc-list';

  // Normalize levels relative to the highest heading level present (e.g. h2 becomes level 1 if no h1).
  const minLevel = Math.min(
    ...headings.map((h) => Number(h.tagName.slice(1)) || 1),
  );

  headings.forEach((heading, index) => {
    const rawLevel = Number(heading.tagName.slice(1)) || 1;
    const relativeLevel = Math.min(3, Math.max(1, rawLevel - minLevel + 1));

    const tocId = `pdf-toc-target-${index}`;
    heading.setAttribute('data-toc-id', tocId);

    const text = (heading.textContent ?? '').trim();
    if (!text) return;

    const item = document.createElement('li');
    item.className = `pdf-toc-item pdf-toc-item--level-${relativeLevel}`;

    const label = document.createElement('span');
    label.className = 'pdf-toc-title';
    label.textContent = text;

    const pageSpan = document.createElement('span');
    pageSpan.className = 'pdf-toc-page';
    pageSpan.setAttribute('data-toc-for', tocId);
    // Reserve width before pagination so filling in numbers never shifts layout.
    pageSpan.textContent = '—';

    item.appendChild(label);
    item.appendChild(pageSpan);
    list.appendChild(item);
  });

  if (list.children.length === 0) return html;

  nav.appendChild(list);

  // Add a clean page break after a substantial TOC (6+ entries).
  if (list.children.length >= 6) {
    const pageBreak = document.createElement('div');
    pageBreak.className = 'page-break';
    container.prepend(pageBreak);
  }

  container.prepend(nav);
  return container.innerHTML;
}

/**
 * Populate TOC page numbers after blocks have been paginated in the stage DOM.
 */
export function populateTocPageNumbers(
  stage: HTMLElement,
  pageHeightPx: number,
): void {
  const stageTop = stage.getBoundingClientRect().top;
  const pageEntries = stage.querySelectorAll<HTMLElement>('[data-toc-for]');

  for (const pageSpan of pageEntries) {
    const targetId = pageSpan.getAttribute('data-toc-for');
    if (!targetId) continue;

    const heading = stage.querySelector<HTMLElement>(`[data-toc-id="${targetId}"]`);
    if (!heading) continue;

    const headingTop = heading.getBoundingClientRect().top - stageTop;
    const pageNumber = Math.max(1, Math.floor(headingTop / pageHeightPx) + 1);
    pageSpan.textContent = String(pageNumber);
  }
}
