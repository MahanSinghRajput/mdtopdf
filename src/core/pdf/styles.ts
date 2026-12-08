import type { PdfSettings } from '@/types';

/**
 * Generate the CSS injected into the PDF rendering iframe.
 *
 * Design goals:
 * - Readable at standard PDF viewing sizes (100% zoom on A4).
 * - Monochrome-friendly — no background images or gradients in light theme.
 * - Code blocks have clean, distinguishable backgrounds.
 * - Tables are readable with alternating row tints.
 * - Page break hints prevent splitting code blocks, images, and tables.
 *
 * The CSS is generated as a function (not a static file) so settings like
 * theme and code style can be applied without a build step.
 */
export interface PdfStylesOptions {
  /** Cap image height so single images never span across page breaks. */
  maxImageHeightPx?: number;
  /** When true, wraps long code lines instead of horizontal scroll clipping. */
  pdfMode?: boolean;
}

export function buildPdfStyles(
  settings: PdfSettings,
  options: PdfStylesOptions = {},
): string {
  const isDark = settings.theme === 'dark';
  const { maxImageHeightPx, pdfMode = false } = options;

  // Core colour tokens for light/dark switching.
  const colors = isDark
    ? {
        bg: '#0d1117',
        surface: '#161b22',
        text: '#e6edf3',
        textMuted: '#8b949e',
        border: '#30363d',
        link: '#58a6ff',
        codeBg: '#161b22',
        codeText: '#e6edf3',
        preBg: '#161b22',
        preBorder: '#30363d',
        blockquoteBorder: '#3d444d',
        blockquoteText: '#8b949e',
        tableBorder: '#30363d',
        tableHeadBg: '#161b22',
        tableRowAlt: '#0d1117',
        // Alert colours (dark)
        noteBg: '#121d2f',
        noteBorder: '#1f6feb',
        noteText: '#58a6ff',
        tipBg: '#0f2a1d',
        tipBorder: '#238636',
        tipText: '#3fb950',
        importantBg: '#1e1138',
        importantBorder: '#8957e5',
        importantText: '#bc8cff',
        warningBg: '#2a1f00',
        warningBorder: '#9e6a03',
        warningText: '#d29922',
        cautionBg: '#2d1215',
        cautionBorder: '#da3633',
        cautionText: '#ff7b72',
      }
    : {
        bg: '#ffffff',
        surface: '#f6f8fa',
        text: '#1f2328',
        textMuted: '#57606a',
        border: '#d0d7de',
        link: '#0969da',
        codeBg: '#f6f8fa',
        codeText: '#24292f',
        preBg: '#f6f8fa',
        preBorder: '#d0d7de',
        blockquoteBorder: '#d0d7de',
        blockquoteText: '#57606a',
        tableBorder: '#d0d7de',
        tableHeadBg: '#f6f8fa',
        tableRowAlt: '#f6f8fa',
        // Alert colours (light)
        noteBg: '#ddf4ff',
        noteBorder: '#0969da',
        noteText: '#0969da',
        tipBg: '#dafbe1',
        tipBorder: '#1a7f37',
        tipText: '#1a7f37',
        importantBg: '#fbefff',
        importantBorder: '#8250df',
        importantText: '#8250df',
        warningBg: '#fff8c5',
        warningBorder: '#9a6700',
        warningText: '#9a6700',
        cautionBg: '#ffebe9',
        cautionBorder: '#cf222e',
        cautionText: '#cf222e',
      };

  const codeThemeStyle = buildCodeTheme(settings.codeTheme, isDark);

  return `
/* ─── Reset & Base ───────────────────────────────────────────────────────── */
*, *::before, *::after { box-sizing: border-box; }

body {
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Helvetica, Arial, sans-serif;
  font-size: 11pt;
  line-height: 1.6;
  color: ${colors.text};
  background: ${colors.bg};
  margin: 0;
  padding: 0;
  -webkit-print-color-adjust: exact;
  print-color-adjust: exact;
}

/* ─── Headings ───────────────────────────────────────────────────────────── */
h1, h2, h3, h4, h5, h6 {
  font-weight: 600;
  line-height: 1.25;
  margin-top: 1.5em;
  margin-bottom: 0.5em;
  color: ${colors.text};
  page-break-after: avoid;
}
h1 { font-size: 2em;   border-bottom: 1px solid ${colors.border}; padding-bottom: 0.3em; }
h2 { font-size: 1.5em; border-bottom: 1px solid ${colors.border}; padding-bottom: 0.3em; }
h3 { font-size: 1.25em; }
h4 { font-size: 1em; }
h5 { font-size: 0.875em; }
h6 { font-size: 0.85em; color: ${colors.textMuted}; }

/* ─── Body text ──────────────────────────────────────────────────────────── */
p { margin: 0 0 1em; }
strong { font-weight: 600; }
em { font-style: italic; }
del { text-decoration: line-through; color: ${colors.textMuted}; }

a { color: ${colors.link}; text-decoration: none; }
a:hover { text-decoration: underline; }

hr {
  border: none;
  border-top: 1px solid ${colors.border};
  margin: 1.5em 0;
}

/* ─── Lists ──────────────────────────────────────────────────────────────── */
ul, ol {
  padding-left: 2em;
  margin: 0 0 1em;
}
li { margin: 0.25em 0; }
li > ul, li > ol { margin-top: 0.25em; margin-bottom: 0; }

#pdf-stage > :first-child {
  margin-top: 0;
}

/* Task lists */
ul li.task-list-item,
ul li:has(> input[type="checkbox"]) {
  list-style: none;
  margin-left: -1.4em;
}
input[type="checkbox"] {
  margin-right: 0.4em;
  vertical-align: middle;
}

/* ─── Blockquotes ────────────────────────────────────────────────────────── */
blockquote {
  margin: 0 0 1em;
  padding: 0.5em 1em;
  border-left: 4px solid ${colors.blockquoteBorder};
  color: ${colors.blockquoteText};
}
blockquote > :last-child { margin-bottom: 0; }

/* ─── Inline code ────────────────────────────────────────────────────────── */
code {
  font-family: "SFMono-Regular", Consolas, "Liberation Mono", Menlo, monospace;
  font-size: 0.875em;
  background: ${colors.codeBg};
  color: ${colors.codeText};
  padding: 0.15em 0.4em;
  border-radius: 3px;
  border: 1px solid ${colors.border};
}
pre code {
  background: none;
  border: none;
  padding: 0;
  font-size: 0.85em;
}

/* ─── Code blocks ────────────────────────────────────────────────────────── */
pre {
  font-family: "SFMono-Regular", Consolas, "Liberation Mono", Menlo, monospace;
  font-size: 0.85em;
  line-height: 1.5;
  background: ${colors.preBg};
  border: 1px solid ${colors.preBorder};
  border-radius: 6px;
  padding: 1em;
  ${pdfMode ? 'white-space: pre-wrap; word-break: break-word; overflow-x: visible;' : 'overflow-x: auto;'}
  margin: 0 0 1em;
  page-break-inside: avoid;
}

/* ─── Tables ─────────────────────────────────────────────────────────────── */
table {
  width: 100%;
  border-collapse: collapse;
  margin: 0 0 1em;
  font-size: 0.9em;
  page-break-inside: avoid;
}
th, td {
  border: 1px solid ${colors.tableBorder};
  padding: 0.5em 0.75em;
  text-align: left;
}
thead tr { background: ${colors.tableHeadBg}; font-weight: 600; }
tbody tr:nth-child(even) { background: ${colors.tableRowAlt}; }

/* ─── Images ─────────────────────────────────────────────────────────────── */
img {
  max-width: 100%;
  ${maxImageHeightPx ? `max-height: ${maxImageHeightPx}px;` : ''}
  width: auto;
  height: auto;
  vertical-align: middle;
  margin: 0.4em 0;
  page-break-inside: avoid;
}

.md-image-fallback {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 0.65em 0.9em;
  margin: 0.6em 0;
  border: 1px dashed ${colors.border};
  border-radius: 6px;
  background: ${colors.surface};
  color: ${colors.textMuted};
  font-size: 0.85em;
  page-break-inside: avoid;
}
.md-image-fallback-title {
  font-weight: 600;
  color: ${colors.text};
}
.md-image-fallback-src {
  font-family: "SFMono-Regular", Consolas, "Liberation Mono", Menlo, monospace;
  font-size: 0.9em;
  word-break: break-all;
}

/* ─── GitHub Alerts ──────────────────────────────────────────────────────── */
.gh-alert {
  padding: 0.75em 1em;
  border-radius: 6px;
  margin: 0 0 1em;
  border-left: 4px solid;
  page-break-inside: avoid;
}
.gh-alert > :last-child { margin-bottom: 0; }

.gh-alert-label {
  display: block;
  font-weight: 600;
  font-size: 0.875em;
  margin-bottom: 0.4em;
  text-transform: uppercase;
  letter-spacing: 0.03em;
}

.gh-alert-note     { background: ${colors.noteBg};     border-color: ${colors.noteBorder}; }
.gh-alert-note .gh-alert-label { color: ${colors.noteText}; }

.gh-alert-tip      { background: ${colors.tipBg};      border-color: ${colors.tipBorder}; }
.gh-alert-tip .gh-alert-label { color: ${colors.tipText}; }

.gh-alert-important { background: ${colors.importantBg}; border-color: ${colors.importantBorder}; }
.gh-alert-important .gh-alert-label { color: ${colors.importantText}; }

.gh-alert-warning  { background: ${colors.warningBg};  border-color: ${colors.warningBorder}; }
.gh-alert-warning .gh-alert-label { color: ${colors.warningText}; }

.gh-alert-caution  { background: ${colors.cautionBg};  border-color: ${colors.cautionBorder}; }
.gh-alert-caution .gh-alert-label { color: ${colors.cautionText}; }

/* ─── Table of Contents ──────────────────────────────────────────────────── */
.pdf-toc {
  margin-bottom: 1.5em;
  padding: 1em 1.25em;
  border: 1px solid ${colors.border};
  border-radius: 6px;
  background: ${colors.surface};
}
.pdf-toc h2 { margin-top: 0; margin-bottom: 0.6em; border: none; font-size: 1.15em; }
.pdf-toc-list {
  list-style: none;
  padding-left: 0;
  margin: 0;
}
.pdf-toc-item {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
  margin: 0.28em 0;
  font-size: 0.92em;
}
.pdf-toc-item--level-2 { padding-left: 1em; }
.pdf-toc-item--level-3 { padding-left: 2em; color: ${colors.textMuted}; }
.pdf-toc-title {
  color: ${colors.link};
  flex: 1;
  min-width: 0;
}
.pdf-toc-page {
  color: ${colors.textMuted};
  font-family: "SFMono-Regular", Consolas, "Liberation Mono", Menlo, monospace;
  font-size: 0.85em;
  flex-shrink: 0;
}

/* ─── Page break utilities ───────────────────────────────────────────────── */
.page-break { page-break-before: always; }
.pdf-page-spacer {
  display: block;
  width: 100%;
  margin: 0;
  padding: 0;
  pointer-events: none;
}

/* ─── Code theme ─────────────────────────────────────────────────────────── */
${codeThemeStyle}
  `.trim();
}

/**
 * Returns Prism token CSS for the chosen code theme.
 * We write these by hand (not importing Prism CSS files) so we can
 * apply them scoped to <pre><code> without polluting extension page styles.
 */
function buildCodeTheme(theme: 'github' | 'monokai' | 'dracula', isDark: boolean): string {
  if (theme === 'monokai') {
    return `
/* Monokai */
pre { background: #272822; color: #f8f8f2; border-color: #3e3d32; }
.token.comment, .token.prolog, .token.doctype, .token.cdata { color: #75715e; }
.token.punctuation { color: #f8f8f2; }
.token.property, .token.tag, .token.constant, .token.symbol, .token.deleted { color: #f92672; }
.token.boolean, .token.number { color: #ae81ff; }
.token.selector, .token.attr-name, .token.string, .token.char, .token.builtin, .token.inserted { color: #a6e22e; }
.token.operator, .token.entity, .token.url, .token.variable { color: #f8f8f2; }
.token.atrule, .token.attr-value, .token.function, .token.class-name { color: #e6db74; }
.token.keyword { color: #66d9ef; }
.token.regex, .token.important { color: #fd971f; }
    `.trim();
  }

  if (theme === 'dracula') {
    return `
/* Dracula */
pre { background: #282a36; color: #f8f8f2; border-color: #44475a; }
.token.comment, .token.prolog, .token.doctype, .token.cdata { color: #6272a4; }
.token.punctuation { color: #f8f8f2; }
.token.namespace { opacity: 0.7; }
.token.property, .token.tag, .token.constant, .token.symbol, .token.deleted { color: #ff79c6; }
.token.boolean, .token.number { color: #bd93f9; }
.token.selector, .token.attr-name, .token.string, .token.char, .token.builtin, .token.inserted { color: #50fa7b; }
.token.operator, .token.entity, .token.url, .token.variable { color: #f8f8f2; }
.token.atrule, .token.attr-value, .token.function, .token.class-name { color: #ffb86c; }
.token.keyword { color: #ff79c6; }
.token.regex, .token.important { color: #ffb86c; }
    `.trim();
  }

  // GitHub theme (default) — adapts to light/dark PDF theme.
  return isDark
    ? `
/* GitHub Dark */
pre { background: #161b22; color: #e6edf3; border-color: #30363d; }
.token.comment, .token.prolog, .token.doctype, .token.cdata { color: #8b949e; }
.token.punctuation { color: #e6edf3; }
.token.property, .token.tag, .token.deleted { color: #ff7b72; }
.token.boolean, .token.number, .token.constant, .token.symbol { color: #79c0ff; }
.token.selector, .token.attr-name, .token.string, .token.char, .token.inserted { color: #a5d6ff; }
.token.operator { color: #e6edf3; }
.token.atrule, .token.attr-value, .token.function, .token.class-name { color: #d2a8ff; }
.token.keyword { color: #ff7b72; }
.token.regex, .token.important { color: #ffa657; }
.token.variable { color: #ffa657; }
      `.trim()
    : `
/* GitHub Light */
pre { background: #f6f8fa; color: #24292f; border-color: #d0d7de; }
.token.comment, .token.prolog, .token.doctype, .token.cdata { color: #6e7781; }
.token.punctuation { color: #24292f; }
.token.property, .token.tag, .token.deleted { color: #cf222e; }
.token.boolean, .token.number, .token.constant, .token.symbol { color: #0550ae; }
.token.selector, .token.attr-name, .token.string, .token.char, .token.inserted { color: #0a3069; }
.token.operator { color: #24292f; }
.token.atrule, .token.attr-value, .token.function, .token.class-name { color: #8250df; }
.token.keyword { color: #cf222e; }
.token.regex, .token.important { color: #953800; }
.token.variable { color: #953800; }
      `.trim();
}

/**
 * Wrap the rendered HTML in a full document structure for the PDF iframe.
 *
 * @param bodyHtml  The rendered, sanitized Markdown HTML.
 * @param css       CSS from buildPdfStyles().
 * @param title     Document title (usually the filename).
 */
export function buildPdfDocument(bodyHtml: string, css: string, title: string): string {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>${escapeHtmlAttr(title)}</title>
  <style>${css}</style>
</head>
<body>
${bodyHtml}
</body>
</html>`;
}

function escapeHtmlAttr(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
}
