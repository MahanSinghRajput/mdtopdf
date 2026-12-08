import { fetchRawMarkdown } from '@/core/github/api';
import { buildPdfFilename } from '@/core/github/parser';
import { renderMarkdownWithAssets } from '@/core/markdown/renderer';
import type { ImageCache } from '@/core/markdown/image-resolver';
import type { PdfGenerationInput, PdfGenerationResult } from '@/types';
import type { PdfEngine } from './engine';
import { getPdfPageGeometry } from './settings';
import { buildPdfStyles } from './styles';
import { injectTableOfContents } from './toc';

export interface GeneratePdfOptions {
  engine: PdfEngine;
  imageCache?: ImageCache;
  signal?: AbortSignal;
}

/**
 * Full single-file export pipeline:
 *   raw Markdown -> sanitized/linked/highlighted HTML with embedded images
 *   -> optional TOC -> PDF CSS -> PdfEngine -> dataUrl + filename + metadata.
 */
export async function generateMarkdownPdf(
  input: PdfGenerationInput,
  options: GeneratePdfOptions,
): Promise<PdfGenerationResult> {
  const { owner, repo, branch, filePath, settings } = input;
  const { engine, imageCache, signal } = options;

  const markdown = await fetchRawMarkdown(owner, repo, branch, filePath, signal);

  if (!markdown.trim()) {
    throw new Error(`Markdown file "${filePath}" is empty.`);
  }

  const rendered = await renderMarkdownWithAssets(markdown, {
    owner,
    repo,
    branch,
    filePath,
    theme: settings.theme,
    highlight: true,
    imageCache,
    signal,
  });

  const bodyHtml = settings.includeTableOfContents
    ? injectTableOfContents(rendered.html)
    : rendered.html;

  const geometry = getPdfPageGeometry(settings);
  const css = buildPdfStyles(settings, {
    pdfMode: true,
    maxImageHeightPx: Math.max(120, geometry.pageHeightPx - 16),
  });

  const title = `${owner}/${repo} · ${filePath}`;
  const pdfOutput = await engine.renderToPdf({
    html: bodyHtml,
    css,
    title,
    settings,
    signal,
  });

  const filename = buildPdfFilename(repo, filePath, settings.filenameFormat);

  return {
    filename,
    dataUrl: pdfOutput.dataUrl,
    pageCount: pdfOutput.pageCount,
    totalImages: rendered.totalImages,
    resolvedImages: rendered.resolvedImages,
    imageWarnings: rendered.imageWarnings,
  };
}
