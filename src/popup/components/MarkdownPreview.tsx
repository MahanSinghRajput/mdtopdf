import { useState, useEffect, useRef } from 'react';
import { fetchRawMarkdown } from '@/core/github/api';
import { renderMarkdown } from '@/core/markdown/renderer';
import { buildPdfStyles, buildPdfDocument } from '@/core/pdf/styles';
import { DEFAULT_PDF_SETTINGS } from '@/types';

interface MarkdownPreviewProps {
  owner: string;
  repo: string;
  branch: string;
  filePath: string;
}

type PreviewState =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'ready'; docUrl: string }
  | { status: 'error'; message: string };

/**
 * Inline Markdown preview rendered inside a sandboxed Blob URL iframe.
 *
 * Uses a Blob URL for the iframe src so the content gets its own
 * opaque origin — bypassing the extension's CSP while keeping it isolated.
 *
 * This component doubles as an integration test for the parsing pipeline:
 *   fetch raw MD → parse → sanitize → highlight → embed in HTML doc → iframe.
 */
export function MarkdownPreview({
  owner,
  repo,
  branch,
  filePath,
}: MarkdownPreviewProps) {
  const [state, setState] = useState<PreviewState>({ status: 'idle' });
  const blobUrlRef = useRef<string | null>(null);

  useEffect(() => {
    // Revoke the previous Blob URL when this component unmounts or re-renders.
    return () => {
      if (blobUrlRef.current) {
        URL.revokeObjectURL(blobUrlRef.current);
        blobUrlRef.current = null;
      }
    };
  }, []);

  async function handlePreview() {
    setState({ status: 'loading' });
    if (blobUrlRef.current) {
      URL.revokeObjectURL(blobUrlRef.current);
      blobUrlRef.current = null;
    }

    try {
      const markdown = await fetchRawMarkdown(owner, repo, branch, filePath);
      const { html } = renderMarkdown(markdown, { filePath });
      const css = buildPdfStyles(DEFAULT_PDF_SETTINGS);
      const title = filePath.split('/').pop() ?? filePath;
      const doc = buildPdfDocument(html, css, title);

      const blob = new Blob([doc], { type: 'text/html' });
      const url = URL.createObjectURL(blob);
      blobUrlRef.current = url;

      setState({ status: 'ready', docUrl: url });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to load preview.';
      setState({ status: 'error', message });
    }
  }

  return (
    <div className="border-t border-border-subtle">
      {state.status === 'idle' && (
        <div className="px-3 py-2.5">
          <button
            onClick={handlePreview}
            className="text-xs text-accent hover:underline"
          >
            Preview rendered Markdown ↗
          </button>
        </div>
      )}

      {state.status === 'loading' && (
        <div className="px-3 py-2.5 text-xs text-ink-muted flex items-center gap-1.5">
          <span className="inline-block w-3 h-3 border-2 border-current border-t-transparent rounded-full animate-spin" />
          Rendering preview…
        </div>
      )}

      {state.status === 'error' && (
        <div className="px-3 py-2.5 text-xs text-danger">
          {state.message}{' '}
          <button onClick={handlePreview} className="underline">
            Retry
          </button>
        </div>
      )}

      {state.status === 'ready' && (
        <div className="flex flex-col">
          <div className="flex items-center justify-between px-3 py-1.5 bg-surface-1 border-b border-border-subtle">
            <span className="text-xs text-ink-muted font-medium">Preview</span>
            <button
              onClick={() => setState({ status: 'idle' })}
              className="text-xs text-ink-muted hover:text-ink-primary"
            >
              Close
            </button>
          </div>
          {/* Blob URL iframe — sandboxed, separate origin, no extension CSP issues */}
          <iframe
            src={state.docUrl}
            className="w-full border-0"
            style={{ height: '240px' }}
            title="Markdown preview"
            sandbox="allow-same-origin"
          />
        </div>
      )}
    </div>
  );
}
