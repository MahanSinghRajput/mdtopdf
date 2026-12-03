// Service worker for GitHub Markdown PDF.
//
// Responsibilities:
//   1. Answer GET_ACTIVE_TAB_URL requests from the popup.
//   2. Trigger PDF downloads via chrome.downloads on behalf of the popup
//      (offscreen documents and popup pages cannot call chrome.downloads).
//
// Important: service workers are ephemeral. Never store state in module-level
// variables. All persistent state lives in chrome.storage.

import type {
  ExtensionMessage,
  GetActiveTabUrlResponse,
  DownloadPdfResponse,
} from '@/types';

chrome.runtime.onMessage.addListener(
  (message: ExtensionMessage, _sender, sendResponse) => {
    if (message.type === 'GET_ACTIVE_TAB_URL') {
      handleGetActiveTabUrl(sendResponse);
      return true; // keep channel open for async sendResponse
    }

    if (message.type === 'DOWNLOAD_PDF') {
      handleDownloadPdf(message.dataUrl, message.filename, sendResponse);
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
    await chrome.downloads.download({ url: dataUrl, filename, saveAs: false });
    sendResponse({ success: true });
  } catch (err) {
    const error = err instanceof Error ? err.message : String(err);
    console.error('[SW] Download failed:', error);
    sendResponse({ success: false, error });
  }
}
