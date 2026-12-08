import type { PdfSettings } from '@/types';

export interface PdfRenderInput {
  /** Sanitized, highlighted HTML body with images embedded. */
  html: string;
  /** Document CSS generated for the active theme & code style. */
  css: string;
  /** Human-readable header/footer title (e.g. "owner/repo · docs/guide.md"). */
  title: string;
  /** Active PDF export preferences. */
  settings: PdfSettings;
  /** Optional abort signal to cancel long-running renders. */
  signal?: AbortSignal;
}

export interface PdfEngineOutput {
  /** Self-contained PDF data URL ready for chrome.downloads.download(). */
  dataUrl: string;
  /** Total number of rendered PDF pages. */
  pageCount: number;
}

/**
 * Modular HTML-to-PDF rendering contract.
 * Swap implementations (e.g., jsPDF+html2canvas, vector layout, or native host)
 * without changing the Markdown pipeline, offscreen worker, or UI.
 */
export interface PdfEngine {
  readonly name: string;
  renderToPdf(input: PdfRenderInput): Promise<PdfEngineOutput>;
}
