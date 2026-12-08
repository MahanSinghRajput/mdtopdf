// Service worker for GitHub Markdown PDF.
//
// Responsibilities:
//   1. Answer GET_ACTIVE_TAB_URL requests from the popup.
//   2. Manage the offscreen document lifecycle for DOM-based PDF rendering.
//   3. Trigger PDF downloads via chrome.downloads (unavailable inside offscreen).
//
// Important: service workers are ephemeral. Never store user/job state in
// module-level variables across events. Only an in-turn creation mutex is held
// transiently while chrome.offscreen.createDocument() resolves.

import { buildPdfFilename } from '@/core/github/parser';
import type {
  DownloadPdfResponse,
  ExportFileResponse,
  ExtensionMessage,
  GetActiveTabUrlResponse,
  OffscreenRenderPdfResponse,
  PdfGenerationInput,
} from '@/types';

const OFFSCREEN_URL = 'offscreen.html';
let creatingOffscreen: Promise<void> | null = null;

chrome.runtime.onMessage.addListener(
  (message: ExtensionMessage, _sender, sendResponse) => {
    if (message.target === 'offscreen') return false;

    if (message.type === 'GET_ACTIVE_TAB_URL') {
      handleGetActiveTabUrl(sendResponse);
      return true;
    }

    if (message.type === 'DOWNLOAD_PDF') {
      handleDownloadPdf(message.dataUrl, message.filename, sendResponse);
      return true;
    }

    if (message.type === 'EXPORT_FILE') {
      handleExportFile(message.payload, sendResponse);
      return true;
    }

    return false;
  },
);

async function handleGetActiveTabUrl(
  sendResponse: (r: GetActiveTabUrlResponse) => void,
): Promise<void> {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    sendResponse({ url: tab?.url ?? null });
  } catch (err) {
    console.error('[SW] Failed to query active tab:', err);
    sendResponse({ url: null });
  }
}

async function handleDownloadPdf(
  dataUrl: string,
  filename: string,
  sendResponse: (r: DownloadPdfResponse) => void,
): Promise<void> {
  try {
    await chrome.downloads.download({
      url: dataUrl,
      filename,
      conflictAction: 'uniquify',
      saveAs: false,
    });
    sendResponse({ success: true });
  } catch (err) {
    const error = err instanceof Error ? err.message : String(err);
    console.error('[SW] Download failed:', error);
    sendResponse({ success: false, error });
  }
}

async function handleExportFile(
  payload: PdfGenerationInput,
  sendResponse: (r: ExportFileResponse) => void,
): Promise<void> {
  const fallbackFilename = buildPdfFilename(
    payload.repo,
    payload.filePath,
    payload.settings.filenameFormat,
  );

  try {
    await ensureOffscreenDocument();

    const response = (await chrome.runtime.sendMessage({
      target: 'offscreen',
      type: 'OFFSCREEN_RENDER_PDF',
      payload,
    })) as OffscreenRenderPdfResponse | undefined;

    if (!response) {
      sendResponse({
        success: false,
        filename: fallbackFilename,
        error: 'Offscreen PDF renderer did not respond.',
      });
      return;
    }

    if (!response.success) {
      sendResponse({
        success: false,
        filename: fallbackFilename,
        error: response.error,
      });
      return;
    }

    const { result } = response;
    await chrome.downloads.download({
      url: result.dataUrl,
      filename: result.filename,
      conflictAction: 'uniquify',
      saveAs: false,
    });

    sendResponse({
      success: true,
      filename: result.filename,
      pageCount: result.pageCount,
      totalImages: result.totalImages,
      resolvedImages: result.resolvedImages,
      imageWarnings: result.imageWarnings,
    });
  } catch (err) {
    const error = err instanceof Error ? err.message : String(err);
    console.error('[SW] Export failed:', error);
    sendResponse({
      success: false,
      filename: fallbackFilename,
      error,
    });
  }
}

async function ensureOffscreenDocument(): Promise<void> {
  if (await chrome.offscreen.hasDocument()) {
    await waitForOffscreenReady();
    return;
  }

  if (creatingOffscreen) {
    await creatingOffscreen;
    return;
  }

  creatingOffscreen = (async () => {
    try {
      if (await chrome.offscreen.hasDocument()) return;
      await chrome.offscreen.createDocument({
        url: OFFSCREEN_URL,
        reasons: [
          chrome.offscreen.Reason.BLOBS,
          chrome.offscreen.Reason.DOM_PARSER,
        ],
        justification:
          'Render sanitized GitHub Markdown HTML and convert it into PDF documents.',
      });
      await waitForOffscreenReady();
    } finally {
      creatingOffscreen = null;
    }
  })();

  await creatingOffscreen;
}

async function waitForOffscreenReady(): Promise<void> {
  for (let attempt = 0; attempt < 10; attempt++) {
    try {
      const res = (await chrome.runtime.sendMessage({
        target: 'offscreen',
        type: 'OFFSCREEN_PING',
      })) as { ready?: boolean } | undefined;
      if (res?.ready) return;
    } catch {
      // Listener may still be initializing right after createDocument().
    }
    await new Promise((resolve) => setTimeout(resolve, 40));
  }
  throw new Error('Timed out waiting for offscreen PDF renderer.');
}
