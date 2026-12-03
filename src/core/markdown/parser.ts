/**
 * Markdown parser configuration using `marked` v18.
 *
 * We configure a local Marked instance (not global) to avoid mutation
 * side-effects between renders in the same popup session.
 *
 * Custom extension: GitHub-style blockquote alerts.
 *   > [!NOTE], > [!TIP], > [!IMPORTANT], > [!WARNING], > [!CAUTION]
 *
 * These are detected via the blockquote renderer. The [!TYPE] prefix
 * lives in the first paragraph token's text — we strip it and re-render
 * the remaining body content.
 */

import { Marked } from 'marked';
import type { Tokens } from 'marked';

const ALERT_TYPES = ['NOTE', 'TIP', 'IMPORTANT', 'WARNING', 'CAUTION'] as const;
type AlertType = (typeof ALERT_TYPES)[number];

function isAlertType(s: string): s is AlertType {
  return ALERT_TYPES.includes(s.toUpperCase() as AlertType);
}

/** Returns the CSS class suffix for a given alert type. */
function alertCssClass(type: AlertType): string {
  return `gh-alert-${type.toLowerCase()}`;
}

/** Capitalise first letter, lowercase the rest. */
function titleCase(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();
}

function githubAlertsExtension() {
  return {
    renderer: {
      blockquote(this: { parser: { parse: (tokens: Tokens.Generic[]) => string } }, token: Tokens.Blockquote) {
        // Check if first child paragraph starts with [!TYPE]
        const firstToken = token.tokens?.[0];
        if (!firstToken || firstToken.type !== 'paragraph') return false;

        const alertMatch = (firstToken as Tokens.Paragraph).text.match(
          /^\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]\s*\n?/i,
        );
        if (!alertMatch || !isAlertType(alertMatch[1])) return false;

        const alertType = alertMatch[1].toUpperCase() as AlertType;
        const label = titleCase(alertType);
        const css = alertCssClass(alertType);

        // Strip the [!TYPE]\n prefix from the first paragraph's text.
        // We rebuild the paragraph token with the stripped text.
        const bodyText = (firstToken as Tokens.Paragraph).text
          .slice(alertMatch[0].length)
          .trim();

        // Collect the remaining tokens (after the first paragraph).
        const remainingTokens = token.tokens.slice(1);

        // Build the body HTML:
        // - If the first paragraph had body content after [!TYPE], include it.
        // - Then include any subsequent block tokens.
        let bodyHtml = '';
        if (bodyText) {
          // Re-wrap in a paragraph token for rendering.
          const bodyParagraph: Tokens.Paragraph = {
            type: 'paragraph',
            raw: bodyText,
            text: bodyText,
            tokens: [{ type: 'text', raw: bodyText, text: bodyText } as Tokens.Text],
          };
          bodyHtml += this.parser.parse([bodyParagraph as Tokens.Generic, ...remainingTokens]);
        } else {
          bodyHtml += this.parser.parse(remainingTokens as Tokens.Generic[]);
        }

        return `<div class="gh-alert ${css}" role="note"><span class="gh-alert-label">${label}</span>${bodyHtml}</div>\n`;
      },
    },
  };
}

/**
 * Parse a Markdown string into an HTML string (unsanitized).
 * Always sanitize the output before rendering to users.
 */
export function parseMarkdown(markdown: string): string {
  const instance = new Marked();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  instance.use(githubAlertsExtension() as any);

  const result = instance.parse(markdown, { gfm: true, breaks: false });

  if (typeof result !== 'string') {
    throw new Error('[markdown] Unexpected async result from marked.parse');
  }

  return result;
}
