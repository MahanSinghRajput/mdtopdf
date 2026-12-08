import type { ImageCache } from '@/core/markdown/image-resolver';
import { generateMarkdownPdf } from '@/core/pdf/generator';
import { JsPdfEngine } from '@/core/pdf/jspdf-engine';
import type { PdfGenerationInput, PdfGenerationResult } from '@/types';

let renderQueue: Promise<unknown> = Promise.resolve();
let lastRepoKey = '';
let sharedImageCache: ImageCache = new Map();

function getStageElements(): { stage: HTMLElement; styleEl: HTMLStyleElement } {
  const stage = document.getElementById('pdf-stage');
  const styleEl = document.getElementById('pdf-styles');
  if (!stage || !(styleEl instanceof HTMLStyleElement)) {
    throw new Error('Offscreen PDF render stage is missing from DOM.');
  }
  return { stage, styleEl };
}

/**
 * Render a GitHub Markdown file into a PDF inside the offscreen DOM stage.
 * Calls are serialized so concurrent exports never interfere on `#pdf-stage`.
 */
export function enqueuePdfRender(
  input: PdfGenerationInput,
): Promise<PdfGenerationResult> {
  const run = renderQueue.then(async () => {
    const repoKey = `${input.owner}/${input.repo}@${input.branch}`;
    if (repoKey !== lastRepoKey || sharedImageCache.size > 100) {
      sharedImageCache = new Map();
      lastRepoKey = repoKey;
    }

    const host = getStageElements();
    const engine = new JsPdfEngine(host);

    return generateMarkdownPdf(input, {
      engine,
      imageCache: sharedImageCache,
    });
  });

  // Keep the queue advancing even if one render rejects.
  renderQueue = run.catch(() => undefined);
  return run;
}
