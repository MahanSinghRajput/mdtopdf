/**
 * DOM-level block pagination pass for PDF rendering.
 *
 * Inserts `.pdf-page-spacer` elements before blocks that would otherwise be
 * sliced mid-element across a PDF page boundary (`pageHeightPx`), keeps
 * headings attached to the content below them, and splits oversized tables
 * between rows with repeated table headers.
 */

const ORPHAN_HEADING_BUFFER_PX = 56;
const TOP_OF_PAGE_TOLERANCE_PX = 3;

const HEADING_TAGS = new Set(['H1', 'H2', 'H3', 'H4', 'H5', 'H6']);
const ATOMIC_TAGS = new Set(['PRE', 'IMG', 'BLOCKQUOTE', 'HR', 'P', 'LI']);
const CONTAINER_TAGS = new Set(['UL', 'OL', 'DIV', 'SECTION', 'ARTICLE', 'NAV']);

/**
 * Adjust element positions inside `stage` so blocks align cleanly to
 * `pageHeightPx` page boundaries.
 *
 * Returns the total number of pages required.
 */
export function paginateStage(stage: HTMLElement, pageHeightPx: number): number {
  if (pageHeightPx <= 0) return 1;

  const state = { spacerCount: 0, maxSpacers: 500 };
  paginateChildren(stage, stage, pageHeightPx, state);

  const totalHeight = Math.max(1, stage.scrollHeight);
  return Math.max(1, Math.ceil(totalHeight / pageHeightPx));
}

interface PaginationState {
  spacerCount: number;
  maxSpacers: number;
}

function paginateChildren(
  parent: HTMLElement,
  stage: HTMLElement,
  pageHeightPx: number,
  state: PaginationState,
): void {
  let index = 0;
  while (index < parent.children.length && state.spacerCount < state.maxSpacers) {
    const el = parent.children[index] as HTMLElement;
    index++;

    if (
      el.tagName === 'STYLE' ||
      el.tagName === 'SCRIPT' ||
      el.classList.contains('pdf-page-spacer')
    ) {
      continue;
    }

    const stageTop = stage.getBoundingClientRect().top;
    const rect = el.getBoundingClientRect();
    const top = rect.top - stageTop;
    const bottom = rect.bottom - stageTop;
    const height = rect.height;

    if (el.classList.contains('page-break')) {
      const offsetInPage = top % pageHeightPx;
      if (offsetInPage > TOP_OF_PAGE_TOLERANCE_PX) {
        const currentPageEnd =
          (Math.floor(top / pageHeightPx) + 1) * pageHeightPx;
        insertSpacerBefore(el, currentPageEnd - top, state);
      }
      continue;
    }

    if (height <= 0) continue;

    const currentPageIdx = Math.max(0, Math.floor(top / pageHeightPx));
    const pageStartPx = currentPageIdx * pageHeightPx;
    const pageEndPx = (currentPageIdx + 1) * pageHeightPx;
    const nearPageTop = top - pageStartPx <= TOP_OF_PAGE_TOLERANCE_PX;

    // 1. Keep headings with at least a couple lines of following content.
    if (HEADING_TAGS.has(el.tagName)) {
      if (!nearPageTop && bottom > pageEndPx - ORPHAN_HEADING_BUFFER_PX) {
        insertSpacerBefore(el, pageEndPx - top, state);
      }
      continue;
    }

    // 2. Keep GitHub alerts & image fallback boxes intact when <= 1 page.
    if (
      el.classList.contains('gh-alert') ||
      el.classList.contains('md-image-fallback')
    ) {
      if (!nearPageTop && bottom > pageEndPx && height <= pageHeightPx - 8) {
        insertSpacerBefore(el, pageEndPx - top, state);
      }
      continue;
    }

    // 3. Handle tables: keep medium tables whole; split oversized tables between rows.
    if (el.tagName === 'TABLE') {
      if (!nearPageTop && bottom > pageEndPx && height <= pageHeightPx * 0.85) {
        insertSpacerBefore(el, pageEndPx - top, state);
        continue;
      }
      if (bottom > pageEndPx) {
        const didSplit = splitTableAtBoundary(
          el as HTMLTableElement,
          stageTop,
          pageEndPx,
          state,
        );
        if (didSplit) {
          // Re-check newly created continuation table on subsequent loop steps.
          continue;
        }
      }
      continue;
    }

    // 4. Oversized containers (lists, TOC, wrappers) descend into child items.
    if (
      (CONTAINER_TAGS.has(el.tagName) || el.classList.contains('pdf-toc')) &&
      height > pageHeightPx * 0.75
    ) {
      paginateChildren(el, stage, pageHeightPx, state);
      continue;
    }

    // 5. Atomic blocks (paragraphs, code blocks, images, list items, blockquotes).
    if (
      (ATOMIC_TAGS.has(el.tagName) || el.classList.contains('pdf-toc')) &&
      bottom > pageEndPx
    ) {
      if (!nearPageTop && height <= pageHeightPx - 8) {
        insertSpacerBefore(el, pageEndPx - top, state);
      } else if (el.children.length > 0 && height > pageHeightPx - 8) {
        paginateChildren(el, stage, pageHeightPx, state);
      }
    }
  }
}

function insertSpacerBefore(
  target: HTMLElement,
  spacerHeightPx: number,
  state: PaginationState,
): void {
  const rounded = Math.ceil(spacerHeightPx);
  if (rounded <= 0 || state.spacerCount >= state.maxSpacers) return;

  const spacer = target.ownerDocument.createElement('div');
  spacer.className = 'pdf-page-spacer';
  spacer.style.height = `${rounded}px`;
  target.parentNode?.insertBefore(spacer, target);
  state.spacerCount++;
}

/**
 * Split a table at the first tbody row crossing `pageEndPx`, cloning thead into
 * the continuation table and inserting a page spacer between the two tables.
 */
function splitTableAtBoundary(
  table: HTMLTableElement,
  stageTop: number,
  pageEndPx: number,
  state: PaginationState,
): boolean {
  const tbody = table.tBodies[0];
  if (!tbody || tbody.rows.length < 2) return false;

  const rows = Array.from(tbody.rows);
  const splitRowIndex = rows.findIndex((row, idx) => {
    if (idx === 0) return false;
    const rowBottom = row.getBoundingClientRect().bottom - stageTop;
    return rowBottom > pageEndPx;
  });

  if (splitRowIndex <= 0) return false;

  const splitRow = rows[splitRowIndex];
  const splitRowTop = splitRow.getBoundingClientRect().top - stageTop;

  const doc = table.ownerDocument;
  const nextTable = doc.createElement('table');
  if (table.className) nextTable.className = table.className;

  if (table.tHead) {
    nextTable.appendChild(table.tHead.cloneNode(true));
  }

  const nextBody = doc.createElement('tbody');
  for (let i = splitRowIndex; i < rows.length; i++) {
    nextBody.appendChild(rows[i]);
  }
  nextTable.appendChild(nextBody);

  table.parentNode?.insertBefore(nextTable, table.nextSibling);

  // Align the continuation table cleanly to the top of the next page.
  const gapToNextPage = Math.max(0, pageEndPx - splitRowTop);
  if (gapToNextPage > 0) {
    insertSpacerBefore(nextTable, gapToNextPage, state);
  }

  return true;
}
