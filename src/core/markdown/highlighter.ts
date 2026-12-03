/**
 * Syntax highlighting using Prism.js.
 *
 * We import a curated set of languages rather than the full Prism bundle
 * to keep the popup bundle lean. Languages can be added here as needed.
 *
 * The highlighting approach:
 *   1. Receive a sanitized HTML string.
 *   2. Insert it into a temporary off-screen <div>.
 *   3. Call Prism.highlightAllUnder() on that element.
 *   4. Return the modified innerHTML.
 *
 * This runs in the popup (browser context) where the DOM is available.
 * It must NOT run in the service worker.
 *
 * Language aliases: Prism uses its own names, so we map common aliases
 * (e.g. "js" → "javascript", "ts" → "typescript").
 */

import Prism from 'prismjs';
// Core languages — each import side-effects into the Prism registry.
import 'prismjs/components/prism-typescript';
import 'prismjs/components/prism-jsx';
import 'prismjs/components/prism-tsx';
import 'prismjs/components/prism-bash';
import 'prismjs/components/prism-python';
import 'prismjs/components/prism-json';
import 'prismjs/components/prism-yaml';
import 'prismjs/components/prism-markdown';
import 'prismjs/components/prism-css';
import 'prismjs/components/prism-go';
import 'prismjs/components/prism-rust';
import 'prismjs/components/prism-java';
import 'prismjs/components/prism-c';
import 'prismjs/components/prism-cpp';
import 'prismjs/components/prism-sql';
import 'prismjs/components/prism-diff';

// Map common shorthands to Prism's registered language keys.
const LANGUAGE_ALIASES: Record<string, string> = {
  js: 'javascript',
  ts: 'typescript',
  py: 'python',
  sh: 'bash',
  shell: 'bash',
  zsh: 'bash',
  yml: 'yaml',
  md: 'markdown',
  'c++': 'cpp',
};

/**
 * Apply Prism syntax highlighting to all <code class="language-*"> blocks
 * inside the given HTML string. Returns the highlighted HTML.
 *
 * @param html   Sanitized HTML string from the Markdown pipeline.
 */
export function applyCodeHighlighting(html: string): string {
  // Create an off-screen container. Using createElement avoids touching
  // the live document until we're done processing.
  const container = document.createElement('div');
  container.innerHTML = html;

  container.querySelectorAll('code[class*="language-"]').forEach((el) => {
    const className = el.className;
    const match = className.match(/language-([^\s]+)/);
    if (!match) return;

    const rawLang = match[1].toLowerCase();
    const lang = LANGUAGE_ALIASES[rawLang] ?? rawLang;

    if (!Prism.languages[lang]) {
      // Unknown language — Prism will silently skip, which is correct.
      return;
    }

    // Remap the class to the canonical Prism language name.
    el.className = el.className.replace(/language-[^\s]+/, `language-${lang}`);
  });

  // Prism.highlightAllUnder walks all code[class*="language-"] descendants.
  Prism.highlightAllUnder(container);

  return container.innerHTML;
}
