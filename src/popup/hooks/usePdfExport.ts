import { useState, useCallback } from 'react';
import type {
  ExportFileResponse,
  ImageWarning,
  MarkdownFile,
  PdfSettings,
} from '@/types';

export type ExportFeedback =
  | { status: 'idle' }
  | { status: 'exporting'; currentFile: string; completed: number; total: number }
  | {
      status: 'done';
      exportedCount: number;
      failedCount: number;
      lastFilename: string;
      lastPageCount: number;
      imageWarnings: ImageWarning[];
      failedMessages: string[];
    }
  | { status: 'error'; message: string };

/**
 * Coordinates PDF generation and download via the background service worker
 * and offscreen renderer so exports survive popup focus loss.
 */
export function usePdfExport() {
  const [feedback, setFeedback] = useState<ExportFeedback>({ status: 'idle' });

  const resetFeedback = useCallback(() => {
    setFeedback({ status: 'idle' });
  }, []);

  const exportFiles = useCallback(
    async (
      owner: string,
      repo: string,
      branch: string,
      files: MarkdownFile[],
      settings: PdfSettings,
    ) => {
      if (files.length === 0) return;

      let exportedCount = 0;
      let lastFilename = '';
      let lastPageCount = 0;
      const imageWarnings: ImageWarning[] = [];
      const failedMessages: string[] = [];

      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        setFeedback({
          status: 'exporting',
          currentFile: file.path,
          completed: i,
          total: files.length,
        });

        try {
          const response = (await chrome.runtime.sendMessage({
            target: 'background',
            type: 'EXPORT_FILE',
            payload: {
              owner,
              repo,
              branch,
              filePath: file.path,
              settings,
            },
          })) as ExportFileResponse | undefined;

          if (!response) {
            failedMessages.push(`${file.path}: No response from extension service worker.`);
            continue;
          }

          if (!response.success) {
            failedMessages.push(`${file.path}: ${response.error}`);
            continue;
          }

          exportedCount++;
          lastFilename = response.filename;
          lastPageCount = response.pageCount;
          imageWarnings.push(...response.imageWarnings);
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          failedMessages.push(`${file.path}: ${msg}`);
        }
      }

      if (exportedCount === 0 && failedMessages.length > 0) {
        setFeedback({
          status: 'error',
          message: failedMessages[0],
        });
        return;
      }

      setFeedback({
        status: 'done',
        exportedCount,
        failedCount: failedMessages.length,
        lastFilename,
        lastPageCount,
        imageWarnings,
        failedMessages,
      });
    },
    [],
  );

  return {
    feedback,
    isExporting: feedback.status === 'exporting',
    exportFiles,
    resetFeedback,
  };
}
