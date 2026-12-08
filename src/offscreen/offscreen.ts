/**
 * Offscreen document entry point.
 *
 * Only listens for messages targeted at `'offscreen'` and delegates DOM-heavy
 * Markdown rendering + PDF generation to `./renderer.ts`.
 * Note: Offscreen documents cannot access `chrome.downloads`, `chrome.tabs`,
 * or `chrome.storage` — the service worker handles downloads.
 */

import type {
  ExtensionMessage,
  OffscreenRenderPdfResponse,
} from '@/types';
import { enqueuePdfRender } from './renderer';

chrome.runtime.onMessage.addListener(
  (message: ExtensionMessage, _sender, sendResponse) => {
    if (message.target !== 'offscreen') return false;

    if (message.type === 'OFFSCREEN_PING') {
      sendResponse({ ready: true });
      return false;
    }

    if (message.type === 'OFFSCREEN_RENDER_PDF') {
      (async () => {
        try {
          const result = await enqueuePdfRender(message.payload);
          const response: OffscreenRenderPdfResponse = {
            success: true,
            result,
          };
          sendResponse(response);
        } catch (err) {
          const error = err instanceof Error ? err.message : String(err);
          console.error('[Offscreen] PDF generation failed:', err);
          const response: OffscreenRenderPdfResponse = {
            success: false,
            error,
          };
          sendResponse(response);
        }
      })();
      return true;
    }

    return false;
  },
);
