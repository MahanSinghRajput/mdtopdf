import { useState, useEffect, useRef } from 'react';
import { fetchRawMarkdown } from '@/core/github/api';
import { renderMarkdownWithAssets } from '@/core/markdown/renderer';
import { buildPdfStyles, buildPdfDocument } from '@/core/pdf/styles';
import type { ImageWarning, PdfSettings } from '@/types';

interface MarkdownPreviewProps {
  owner: string;
  repo: string;
  branch: string;
  filePath: string;
  settings: PdfSettings;
}

type PreviewState =
  | { status: 'idle' }
  | { status: 'loading' }
  | {
      status: 'ready';
      docUrl: string;
      totalImages: number;
      resolvedImages: number;
      warnings: ImageWarning[];
    }
  | { status: 'error'; message: string };

/**
 * Inline Markdown preview rendered inside a sandboxed Blob URL iframe.
 *
 * Uses a Blob URL for the iframe src so the content gets its own
 * opaque origin — bypassing the extension's CSP while keeping it isolated.
 * Resolves relative links and embeds repository images as data URLs so
 * relative assets render identically to the upcoming PDF output.
 */
export function MarkdownPreview({
  owner,
  repo,
  branch,
  filePath,
  settings,
}: MarkdownPreviewProps) {
  const [state, setState] = useState<PreviewState>({ status: 'idle' });
  const blobUrlRef = useRef<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    // Reset preview when switching files/branches/repos.
    setState({ status: 'idle' });
    abortRef.current?.abort();
    if (blobUrlRef.current) {
      URL.revokeObjectURL(blobUrlRef.current);
      blobUrlRef.current = null;
    }

    return () => {
      abortRef.current?.abort();
      if (blobUrlRef.current) {
        URL.revokeObjectURL(blobUrlRef.current);
        blobUrlRef.current = null;
      }
    };
  }, [owner, repo, branch, filePath]);

  async function handlePreview() {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setState({ status: 'loading' });
    if (blobUrlRef.current) {
      URL.revokeObjectURL(blobUrlRef.current);
      blobUrlRef.current = null;
    }

    try {
      const markdown = await fetchRawMarkdown(
        owner,
        repo,
        branch,
        filePath,
        controller.signal,
      );

      const rendered = await renderMarkdownWithAssets(markdown, {
        owner,
        repo,
        branch,
        filePath,
        theme: settings.theme,
        signal: controller.signal,
      });

      if (controller.signal.aborted) return;

      const css = buildPdfStyles(settings);
      const title = filePath.split('/').pop() ?? filePath;
      const doc = buildPdfDocument(rendered.html, css, title);

      const blob = new Blob([doc], { type: 'text/html' });
      const url = URL.createObjectURL(blob);
      blobUrlRef.current = url;

      setState({
        status: 'ready',
        docUrl: url,
        totalImages: rendered.totalImages,
        resolvedImages: rendered.resolvedImages,
        warnings: rendered.imageWarnings,
      });
    } catch (err) {
      if (controller.signal.aborted) return;
      const message = err instanceof Error ? err.message : 'Failed to load preview.';
      setState({ status: 'error', message });
    }
  }

  return (
    <div className="border-t border-border-subtle flex-shrink-0">
      {state.status === 'idle' && (
        <div className="px-3 py-2 flex items-center justify-between">
          <span className="text-xs text-ink-muted font-mono truncate mr-2" title={filePath}>
            {filePath}
          </span>
          <button
            type="button"
            onClick={handlePreview}
            className="text-xs text-accent hover:underline flex-shrink-0"
          >
            Preview Markdown
          </button>
        </div>
      )}

      {state.status === 'loading' && (
        <div className="px-3 py-2 text-xs text-ink-muted flex items-center gap-1.5">
          <span className="inline-block w-3 h-3 border-2 border-current border-t-transparent rounded-full animate-spin" />
          Rendering preview &amp; resolving images…
        </div>
      )}

      {state.status === 'error' && (
        <div className="px-3 py-2 text-xs text-danger">
          {state.message}{' '}
          <button type="button" onClick={handlePreview} className="underline">
            Retry
          </button>
        </div>
      )}

      {state.status === 'ready' && (
        <div className="flex flex-col">
          <div className="flex items-center justify-between px-3 py-1.5 bg-surface-1 border-b border-border-subtle">
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-xs text-ink-muted font-medium">Preview</span>
              {state.totalImages > 0 && (
                <span className="text-2xs text-ink-muted">
                  {state.resolvedImages}/{state.totalImages} images
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={() => setState({ status: 'idle' })}
              className="text-xs text-ink-muted hover:text-ink-primary"
            >
              Close
            </button>
          </div>

          {state.warnings.length > 0 && (
            <div className="px-3 py-1.5 bg-warning-bg border-b border-warning/20 text-2xs text-warning">
              {state.warnings.length} image warning{state.warnings.length === 1 ? '' : 's'}:{' '}
              {state.warnings[0].originalSrc} ({state.warnings[0].reason})
            </div>
          )}

          {/* Blob URL iframe — sandboxed, separate origin, no extension CSP issues */}
          <iframe
            src={state.docUrl}
            className="w-full border-0"
            style={{ height: '210px' }}
            title="Markdown preview"
            sandbox="allow-same-origin"
          />
        </div>
      )}
    </div>
  );
}
