/**
 * HTML sanitizer wrapping DOMPurify.
 *
 * We sanitize AFTER parsing Markdown to HTML, so that:
 *   - Malicious Markdown containing raw HTML tags is defanged
 *   - Prism class attributes survive (they're on <code> and <span> elements)
 *   - GitHub alert classes survive
 *
 * DOMPurify configuration:
 *   - Allows safe HTML elements and attributes by default
 *   - Explicitly allows: class, id, checked, disabled (for task list inputs)
 *   - Strips: javascript:, data: in href/src, event handlers
 *   - Keeps data-* attributes for future extensibility
 *
 * Note: DOMPurify requires a DOM environment. This module must only be
 * imported in browser contexts (popup, offscreen document) — not the service worker.
 */

import DOMPurify from 'dompurify';

// Additional tags we need that DOMPurify may restrict.
const ALLOWED_TAGS = [
  // Standard content
  'h1','h2','h3','h4','h5','h6',
  'p','br','hr','pre','code','blockquote',
  'ul','ol','li',
  'table','thead','tbody','tr','th','td',
  'strong','em','del','s','ins','mark','sup','sub',
  'a','img',
  'details','summary',
  // For task lists
  'input',
  // For GitHub alerts
  'div','span',
  // Figures
  'figure','figcaption',
];

const ALLOWED_ATTR = [
  'href','src','alt','title','class','id',
  // Task list checkboxes
  'type','checked','disabled',
  // Tables
  'align','colspan','rowspan',
  // For images
  'width','height','loading',
  // Data attributes (future-ready)
  'data-*',
  // Accessibility
  'role','aria-label','aria-hidden',
];

/**
 * Sanitize an HTML string produced by the Markdown parser.
 * Returns a safe HTML string ready for injection into the DOM.
 */
export function sanitizeHtml(rawHtml: string): string {
  return DOMPurify.sanitize(rawHtml, {
    ALLOWED_TAGS,
    ALLOWED_ATTR,
    // Allow relative URLs in href/src — image resolution handles these.
    ALLOW_UNKNOWN_PROTOCOLS: false,
    // Keep github alert class names, Prism language classes, etc.
    FORCE_BODY: false,
  });
}
