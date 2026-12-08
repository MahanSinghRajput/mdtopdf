import { jsPDF } from 'jspdf';
import html2canvas from 'html2canvas';
import { waitForImagesLoaded } from '@/core/markdown/image-resolver';
import type { PdfEngine, PdfEngineOutput, PdfRenderInput } from './engine';
import { paginateStage } from './paginator';
import { getPdfPageGeometry, getPdfThemePalette } from './settings';
import { populateTocPageNumbers } from './toc';

const RENDER_SCALE = 2;
const PAGES_PER_CANVAS_CHUNK = 5;

export interface JsPdfEngineHost {
  stage: HTMLElement;
  styleEl: HTMLStyleElement;
}

/**
 * Client-side HTML-to-PDF engine built on html2canvas + jsPDF.
 *
 * Renders sanitized HTML into an isolated DOM stage at exact page width,
 * runs block-aware pagination (`paginateStage`) to avoid splitting code blocks
 * and images across page boundaries, captures vertical chunks to stay safely
 * beneath Chromium's max canvas height, and paints full-theme backgrounds +
 * page-number footers onto each PDF page.
 *
 * Limitations:
 *   - Output pages are high-DPI rasterized slices (text is not vector-selectable).
 *   - Requires a DOM context (offscreen document or browser window).
 */
export class JsPdfEngine implements PdfEngine {
  readonly name = 'jspdf-html2canvas';

  constructor(private readonly host: JsPdfEngineHost) {}

  async renderToPdf(input: PdfRenderInput): Promise<PdfEngineOutput> {
    const { html, css, title, settings, signal } = input;
    const { stage, styleEl } = this.host;

    throwIfAborted(signal);

    const geometry = getPdfPageGeometry(settings);
    const palette = getPdfThemePalette(settings.theme);

    // Clear previous render artifacts before mounting new HTML.
    styleEl.textContent = css;
    stage.style.width = `${geometry.contentWidthPx}px`;
    stage.style.background = palette.backgroundHex;
    stage.innerHTML = html;

    try {
      // Wait for fonts and embedded data-URL images before measuring layout.
      if (stage.ownerDocument.fonts?.ready) {
        await stage.ownerDocument.fonts.ready;
      }
      await waitForImagesLoaded(stage);
      throwIfAborted(signal);

      // Give layout a frame to settle after image decoding.
      await nextAnimationFrame();
      throwIfAborted(signal);

      const pageCount = paginateStage(stage, geometry.pageHeightPx);

      if (settings.includeTableOfContents) {
        populateTocPageNumbers(stage, geometry.pageHeightPx);
      }

      const totalHeightPx = Math.max(1, stage.scrollHeight);

      const pdf = new jsPDF({
        orientation: settings.orientation,
        unit: 'mm',
        format: settings.pageSize.toLowerCase(),
        compress: true,
      });

      pdf.setProperties({
        title,
        creator: 'GitHub Markdown PDF',
      });

      for (
        let chunkStartPage = 0;
        chunkStartPage < pageCount;
        chunkStartPage += PAGES_PER_CANVAS_CHUNK
      ) {
        throwIfAborted(signal);

        const chunkEndPage = Math.min(
          pageCount,
          chunkStartPage + PAGES_PER_CANVAS_CHUNK,
        );
        const chunkStartPx = chunkStartPage * geometry.pageHeightPx;
        const remainingPx = Math.max(1, totalHeightPx - chunkStartPx);
        const chunkHeightPx = Math.min(
          (chunkEndPage - chunkStartPage) * geometry.pageHeightPx,
          remainingPx,
        );

        const chunkCanvas = await html2canvas(stage, {
          scale: RENDER_SCALE,
          backgroundColor: palette.backgroundHex,
          logging: false,
          useCORS: true,
          allowTaint: false,
          x: 0,
          y: chunkStartPx,
          width: geometry.contentWidthPx,
          height: chunkHeightPx,
          scrollX: 0,
          scrollY: 0,
          windowWidth: geometry.contentWidthPx,
          windowHeight: Math.max(totalHeightPx, chunkStartPx + chunkHeightPx),
        });

        for (let pageIdx = chunkStartPage; pageIdx < chunkEndPage; pageIdx++) {
          throwIfAborted(signal);

          if (pageIdx > 0) {
            pdf.addPage();
          }

          // Paint full-page background first so dark themes have zero white margins.
          pdf.setFillColor(palette.backgroundHex);
          pdf.rect(0, 0, geometry.pageWidthMm, geometry.pageHeightMm, 'F');

          const offsetInChunkPx =
            (pageIdx - chunkStartPage) * geometry.pageHeightPx;
          const sliceCssHeight = Math.min(
            geometry.pageHeightPx,
            chunkHeightPx - offsetInChunkPx,
          );

          if (sliceCssHeight > 0) {
            const pageCanvas = sliceCanvas(
              chunkCanvas,
              0,
              Math.round(offsetInChunkPx * RENDER_SCALE),
              Math.round(geometry.contentWidthPx * RENDER_SCALE),
              Math.max(1, Math.round(sliceCssHeight * RENDER_SCALE)),
            );

            const mmPerPx = geometry.contentWidthMm / geometry.contentWidthPx;
            const sliceHeightMm = sliceCssHeight * mmPerPx;

            pdf.addImage(
              pageCanvas,
              'PNG',
              geometry.marginLeftMm,
              geometry.marginTopMm,
              geometry.contentWidthMm,
              sliceHeightMm,
              undefined,
              'FAST',
            );
          }

          drawPageFooter(
            pdf,
            geometry,
            palette,
            title,
            pageIdx + 1,
            pageCount,
          );
        }
      }

      const rawDataUrl = pdf.output('datauristring');
      const dataUrl = rawDataUrl.replace(
        /^data:application\/pdf;[^,]*;base64,/,
        'data:application/pdf;base64,',
      );

      return { dataUrl, pageCount };
    } finally {
      stage.innerHTML = '';
      styleEl.textContent = '';
    }
  }
}

function sliceCanvas(
  source: HTMLCanvasElement,
  sx: number,
  sy: number,
  sw: number,
  sh: number,
): HTMLCanvasElement {
  const safeW = Math.min(sw, Math.max(1, source.width - sx));
  const safeH = Math.min(sh, Math.max(1, source.height - sy));

  const slice = source.ownerDocument.createElement('canvas');
  slice.width = safeW;
  slice.height = safeH;

  const ctx = slice.getContext('2d');
  if (ctx) {
    ctx.drawImage(source, sx, sy, safeW, safeH, 0, 0, safeW, safeH);
  }
  return slice;
}

function drawPageFooter(
  pdf: jsPDF,
  geometry: ReturnType<typeof getPdfPageGeometry>,
  palette: ReturnType<typeof getPdfThemePalette>,
  title: string,
  pageNumber: number,
  totalPages: number,
): void {
  const dividerY = geometry.pageHeightMm - geometry.marginBottomMm + 4;
  const textY = geometry.pageHeightMm - 6.5;

  pdf.setDrawColor(palette.footerDividerHex);
  pdf.setLineWidth(0.2);
  pdf.line(
    geometry.marginLeftMm,
    dividerY,
    geometry.pageWidthMm - geometry.marginRightMm,
    dividerY,
  );

  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(8);
  pdf.setTextColor(palette.footerTextHex);

  const maxTitleWidth = geometry.contentWidthMm - 28;
  const truncatedTitle = truncateTextToWidth(pdf, title, maxTitleWidth);
  pdf.text(truncatedTitle, geometry.marginLeftMm, textY);

  pdf.text(
    `Page ${pageNumber} of ${totalPages}`,
    geometry.pageWidthMm - geometry.marginRightMm,
    textY,
    { align: 'right' },
  );
}

function truncateTextToWidth(pdf: jsPDF, text: string, maxWidthMm: number): string {
  if (pdf.getTextWidth(text) <= maxWidthMm) return text;
  let trimmed = text;
  while (trimmed.length > 3 && pdf.getTextWidth(`${trimmed}…`) > maxWidthMm) {
    trimmed = trimmed.slice(0, -1);
  }
  return `${trimmed}…`;
}

function nextAnimationFrame(): Promise<void> {
  return new Promise((resolve) => requestAnimationFrame(() => resolve()));
}

function throwIfAborted(signal?: AbortSignal): void {
  if (signal?.aborted) {
    throw new DOMException('PDF export cancelled.', 'AbortError');
  }
}
