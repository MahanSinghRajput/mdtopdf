# GitHub Markdown PDF — Phase-Wise Build Guide

This document records the incremental build plan for **GitHub Markdown PDF**, detailing what was implemented in each completed phase, key engineering problems encountered and resolved, verification checks, and the roadmap for upcoming phases.

---

## Phase Overview

| Phase | Scope | Status | Git Milestone |
|------:|-------|--------|---------------|
| **1** | Extension foundation (Vite, React, TS, Tailwind, MV3, URL parser, settings) | ✅ Complete | [`d0b06fb`](../../commit/d0b06fb) |
| **2** | GitHub REST API client, truncated tree fallback, hierarchical explorer & search | ✅ Complete | [`d0b06fb`](../../commit/d0b06fb) & [`9022ab2`](../../commit/9022ab2) |
| **3** | Markdown parser (`marked` + alerts), `DOMPurify` sanitizer, Prism.js highlighting, PDF CSS & preview | ✅ Complete | [`d0b06fb`](../../commit/d0b06fb) |
| **4** | Relative & external image resolution, `data:` URL embedding, relative link rewriting | ✅ Complete | [`9022ab2`](../../commit/9022ab2) |
| **5** | Offscreen PDF engine (`jsPDF` + `html2canvas`), block pagination, TOC, Chrome downloads & perf fixes | ✅ Complete (latest fixes in working tree) | [`78ae3d5`](../../commit/78ae3d5) |
| **6** | Bulk export queue in `chrome.storage.session`, per-file progress UI, failure reporting & retry | ⬜ Planned (Next) | — |
| **7** | Edge-case hardening, large-repo stress tests, PNG icons & Chrome Web Store preparation | ⬜ Planned | — |

---

## Phase 1 — Extension Foundation

### Goal
Establish a strict TypeScript + React + Tailwind Manifest V3 Chrome extension build with active-tab GitHub URL detection, manual repository URL entry, and persisted PDF settings.

### Files Created
- **Project & Build Config:** `package.json`, `tsconfig.json`, `tailwind.config.js`, `postcss.config.js`, `vite.config.ts`, `public/manifest.json`
- **Shared Domain Types:** [src/types/index.ts](file:///Users/mahansingh/Downloads/mdtopdf/src/types/index.ts) (`ParsedGitHubUrl`, `PdfSettings`, `DEFAULT_PDF_SETTINGS`, extension messages)
- **URL Parser & Path Utilities:** [src/core/github/parser.ts](file:///Users/mahansingh/Downloads/mdtopdf/src/core/github/parser.ts)
- **Service Worker:** [src/background/service-worker.ts](file:///Users/mahansingh/Downloads/mdtopdf/src/background/service-worker.ts) (`GET_ACTIVE_TAB_URL`, `DOWNLOAD_PDF`)
- **Popup Shell & Hooks:** [src/popup.html](file:///Users/mahansingh/Downloads/mdtopdf/src/popup.html), [src/popup/index.tsx](file:///Users/mahansingh/Downloads/mdtopdf/src/popup/index.tsx), [src/popup/App.tsx](file:///Users/mahansingh/Downloads/mdtopdf/src/popup/App.tsx), [src/popup/styles.css](file:///Users/mahansingh/Downloads/mdtopdf/src/popup/styles.css), [src/popup/hooks/useActiveTabContext.ts](file:///Users/mahansingh/Downloads/mdtopdf/src/popup/hooks/useActiveTabContext.ts), [src/popup/hooks/useSettings.ts](file:///Users/mahansingh/Downloads/mdtopdf/src/popup/hooks/useSettings.ts)
- **Popup Components:** `Header.tsx`, `RepoInput.tsx`, `RepoInfo.tsx`, `SettingsPanel.tsx`, `States.tsx`, `ui.tsx`

### Key Design Decisions & Fixes
- **Scoped Permissions instead of `activeTab`:** Declared `tabs`, `storage`, and `downloads` with host permissions scoped strictly to `github.com`, `api.github.com`, and `raw.githubusercontent.com`, because `activeTab` is not granted reliably from popup/side-panel interactions.
- **Vite HTML Output Flattening:** Vite emits HTML entry points nested under `dist/src/*.html`. Added the custom `chromeExtensionHtml()` Rollup plugin in [vite.config.ts](file:///Users/mahansingh/Downloads/mdtopdf/vite.config.ts) to move HTML files to `dist/` root and rewrite asset references to `./`.
- **Settings Persistence:** Saved `PdfSettings` under `pdfSettings` in `chrome.storage.sync`, merging with `DEFAULT_PDF_SETTINGS` on load so future options migrate seamlessly.

### Verification
- `tsc --noEmit` passed with 0 errors.
- `vite build` produced loadable `dist/` artifacts.
- Parser smoke tests verified URL classification (`repo`, `blob`, `tree`, invalid hosts) and path normalization.

---

## Phase 2 — GitHub API Client & Repository Explorer

### Goal
Fetch repository metadata and `.md`/`.markdown` file trees from the GitHub REST API, handle truncated trees gracefully, and render a searchable, hierarchical folder/file explorer.

### Files Created & Updated
- **GitHub API Client:** [src/core/github/api.ts](file:///Users/mahansingh/Downloads/mdtopdf/src/core/github/api.ts) (`GitHubApiError`, `fetchRepoInfo`, `fetchRepoTree`, `fetchTreeViaContents`, `fetchRawMarkdown`)
- **Tree Builder & Search:** [src/core/github/tree.ts](file:///Users/mahansingh/Downloads/mdtopdf/src/core/github/tree.ts) (`buildFileTree`, `flattenTree`, `searchTree`)
- **Hooks & UI:** [src/popup/hooks/useRepoTree.ts](file:///Users/mahansingh/Downloads/mdtopdf/src/popup/hooks/useRepoTree.ts), [src/popup/hooks/useSelection.ts](file:///Users/mahansingh/Downloads/mdtopdf/src/popup/hooks/useSelection.ts), [src/popup/components/FileExplorer.tsx](file:///Users/mahansingh/Downloads/mdtopdf/src/popup/components/FileExplorer.tsx), [src/popup/components/ExportBar.tsx](file:///Users/mahansingh/Downloads/mdtopdf/src/popup/components/ExportBar.tsx), [src/popup/components/Banner.tsx](file:///Users/mahansingh/Downloads/mdtopdf/src/popup/components/Banner.tsx)

### Key Design Decisions & Fixes
- **Truncated Tree Fallback:** When `/git/trees/{branch}?recursive=1` returns `truncated: true`, `fetchTreeViaContents` falls back to BFS directory traversal via `/contents` capped at `40` requests (`CONTENTS_FALLBACK_REQUEST_CAP`), displaying a warning banner if the cap cuts off remaining directories.
- **URL Parser & Input Refinements (`9022ab2`):**
  - Prevented `useRepoTree` from firing `GET /repos//` when opened outside GitHub (`!owner || !repo` short-circuits to `idle`).
  - Added `dirPath` parsing for `/tree/{branch}/subdir` URLs so `FileExplorer` auto-expands the current folder.
  - Added reserved GitHub route filtering (`settings`, `orgs`, `marketplace`, etc.) and `.git` suffix stripping.
  - Changed `RepoInput` from `type="url"` to `type="text"` (`inputMode="url"`) so bare `github.com/owner/repo` inputs pass to inline validation.
  - Added per-folder checkboxes (`selectMany` / `deselectMany`) and `All (N)` export alongside `Export this file` on blob pages.

### Verification
- Unit tests verified alphabetical directory-first sorting, case-insensitive path search, non-truncated tree filtering, mocked truncated Contents API fallback, and `403`/`429` rate-limit detection.

---

## Phase 3 — Markdown Parsing, Sanitization & Styling

### Goal
Parse raw repository Markdown into sanitized, syntax-highlighted HTML and preview it in an isolated PDF-styled frame.

### Files Created & Updated
- **Markdown Pipeline:** [src/core/markdown/parser.ts](file:///Users/mahansingh/Downloads/mdtopdf/src/core/markdown/parser.ts), [src/core/markdown/sanitizer.ts](file:///Users/mahansingh/Downloads/mdtopdf/src/core/markdown/sanitizer.ts), [src/core/markdown/highlighter.ts](file:///Users/mahansingh/Downloads/mdtopdf/src/core/markdown/highlighter.ts), [src/core/markdown/renderer.ts](file:///Users/mahansingh/Downloads/mdtopdf/src/core/markdown/renderer.ts)
- **Styles & Preview:** [src/core/pdf/styles.ts](file:///Users/mahansingh/Downloads/mdtopdf/src/core/pdf/styles.ts), [src/popup/components/MarkdownPreview.tsx](file:///Users/mahansingh/Downloads/mdtopdf/src/popup/components/MarkdownPreview.tsx)

### Key Design Decisions & Fixes
- **Local `Marked` Instance + Alerts Extension:** Avoided mutating global `marked` state by instantiating `new Marked()` per parse and attaching `githubAlertsExtension()` to transform `> [!NOTE]`, `> [!TIP]`, `> [!IMPORTANT]`, `> [!WARNING]`, and `> [!CAUTION]` blockquotes.
- **Sanitization Order:** `DOMPurify` sanitizes raw HTML *before* DOM resolution and Prism highlighting so untrusted HTML tags, event handlers, and `javascript:` URIs are stripped first.
- **CSP-Safe Preview:** `MarkdownPreview` renders generated HTML inside a Blob URL `<iframe sandbox="allow-same-origin">` (revoked on unmount or re-render), bypassing extension-page inline style constraints safely.

### Verification
- Verified headings, emphasis, GFM tables, checkboxes, fenced code classes, and all GitHub alert types in Node tests plus `tsc` and `vite build`.

---

## Phase 4 — Relative Image & Link Resolution

### Goal
Resolve relative image and document links from each Markdown file's actual directory inside the repository, embed images locally as `data:` URLs, and handle missing or unsupported assets gracefully.

### Files Created & Updated
- **Asset Resolvers:** [src/core/markdown/image-resolver.ts](file:///Users/mahansingh/Downloads/mdtopdf/src/core/markdown/image-resolver.ts), [src/core/markdown/link-resolver.ts](file:///Users/mahansingh/Downloads/mdtopdf/src/core/markdown/link-resolver.ts)
- **URL Helpers & Pipeline Integration:** [src/core/github/parser.ts](file:///Users/mahansingh/Downloads/mdtopdf/src/core/github/parser.ts), [src/core/markdown/renderer.ts](file:///Users/mahansingh/Downloads/mdtopdf/src/core/markdown/renderer.ts), [src/core/pdf/styles.ts](file:///Users/mahansingh/Downloads/mdtopdf/src/core/pdf/styles.ts), [src/popup/components/MarkdownPreview.tsx](file:///Users/mahansingh/Downloads/mdtopdf/src/popup/components/MarkdownPreview.tsx), [src/types/index.ts](file:///Users/mahansingh/Downloads/mdtopdf/src/types/index.ts)

### Key Design Decisions & Fixes
- **Double-Encoding Bug Prevention:** URL-encoded Markdown image paths (`my%20diagram.png`) previously risked being double-encoded (`%2520`) by `encodeURIComponent`. Added `safeDecodeURIComponent()` so normalized segments encode exactly once in `buildRawGitHubUrl()`.
- **GitHub URL Normalization & Theme Filtering:** Rewrites `github.com/{owner}/{repo}/blob|raw/{branch}/...` image links to `raw.githubusercontent.com` and drops `#gh-dark-mode-only` / `#gh-light-mode-only` assets opposite the selected theme.
- **SVG & Binary MIME Inference:** `raw.githubusercontent.com` serves some image assets (especially `.svg`) with `text/plain` or `application/octet-stream`. `resolveImageMimeType()` rejects `text/html` / `application/json` error payloads while inferring `image/*` MIME types from extensions.
- **Graceful Fallback:** Failed or unsupported images are replaced with `.md-image-fallback` DOM boxes and recorded as `ImageWarning` entries without aborting document conversion.

### Verification
- Verified `../`, `./`, root `/`, URL-encoded filenames, external query-string preservation, `github.com/blob` rewriting, MIME inference, and relative link `#anchor` preservation via unit tests (`21/21` passing at commit `9022ab2`).

---

## Phase 5 — PDF Generation, Pagination & Downloads

### Goal
Build a modular client-side HTML-to-PDF rendering pipeline using an MV3 offscreen document, apply page/theme/TOC settings, and download generated PDFs via `chrome.downloads`.

### Files Created & Updated
- **PDF Core Modules:**
  - [src/core/pdf/engine.ts](file:///Users/mahansingh/Downloads/mdtopdf/src/core/pdf/engine.ts) (`PdfEngine` interface)
  - [src/core/pdf/settings.ts](file:///Users/mahansingh/Downloads/mdtopdf/src/core/pdf/settings.ts) (`getPdfPageGeometry`, `getPdfThemePalette`)
  - [src/core/pdf/toc.ts](file:///Users/mahansingh/Downloads/mdtopdf/src/core/pdf/toc.ts) (`injectTableOfContents`, `populateTocPageNumbers`)
  - [src/core/pdf/paginator.ts](file:///Users/mahansingh/Downloads/mdtopdf/src/core/pdf/paginator.ts) (`paginateStage`, `splitTableAtBoundary`)
  - [src/core/pdf/jspdf-engine.ts](file:///Users/mahansingh/Downloads/mdtopdf/src/core/pdf/jspdf-engine.ts) (`JsPdfEngine`)
  - [src/core/pdf/generator.ts](file:///Users/mahansingh/Downloads/mdtopdf/src/core/pdf/generator.ts) (`generateMarkdownPdf`)
- **Offscreen Document & Worker Wiring:**
  - [src/offscreen.html](file:///Users/mahansingh/Downloads/mdtopdf/src/offscreen.html), [src/offscreen/offscreen.ts](file:///Users/mahansingh/Downloads/mdtopdf/src/offscreen/offscreen.ts), [src/offscreen/renderer.ts](file:///Users/mahansingh/Downloads/mdtopdf/src/offscreen/renderer.ts)
  - [src/background/service-worker.ts](file:///Users/mahansingh/Downloads/mdtopdf/src/background/service-worker.ts), [public/manifest.json](file:///Users/mahansingh/Downloads/mdtopdf/public/manifest.json)
- **Popup Export Hook & Feedback:** [src/popup/hooks/usePdfExport.ts](file:///Users/mahansingh/Downloads/mdtopdf/src/popup/hooks/usePdfExport.ts), [src/popup/App.tsx](file:///Users/mahansingh/Downloads/mdtopdf/src/popup/App.tsx), [src/popup/components/Banner.tsx](file:///Users/mahansingh/Downloads/mdtopdf/src/popup/components/Banner.tsx)

### Key Engineering Fixes (Post-`78ae3d5` Performance & Resilience Pass)
During real Chrome testing of `78ae3d5`, exporting timed out at ~30s with `"A listener indicated an asynchronous response by returning true, but the message channel closed before a response was received"`. Root causes diagnosed and fixed:
1. **Hidden Offscreen `requestAnimationFrame` Stall:** `JsPdfEngine` originally awaited `requestAnimationFrame()` before measuring layout, which Chromium suspends inside invisible offscreen documents until the 30s MV3 service-worker idle limit killed the worker. Replaced with synchronous reflow (`void stage.offsetHeight`).
2. **Canvas & Image Latency:** Switched page capture in `JsPdfEngine` to `RENDER_SCALE = 1.5`, `PAGES_PER_CANVAS_CHUNK = 8`, `JPEG` (`0.92`), and `imageTimeout: 2000`; raised image fetch concurrency (`8`) with `5s` timeouts; set `keepExternalOnCorsError: false` for PDF exports so CORS-blocked remote images don't stall `html2canvas`; added a `15s` timeout on `fetchRawMarkdown`.
3. **Service Worker Keepalive & Recovery:** Added a scoped `20s` `chrome.runtime.getPlatformInfo()` keepalive interval during active `EXPORT_FILE` operations and automatic recovery (`closeDocument()` + recreate) if an existing offscreen document stops answering `OFFSCREEN_PING`.
4. **Rate-Limit Resilience:** Added `10`-minute `chrome.storage.session` caching in `useRepoTree.ts` and allowed direct preview/export of active `.md` blob pages even when `api.github.com` returns rate-limit `403`/`429`.
5. **`html2canvas` CSS Gaps:** Added `.task-list-item` tagging in `renderer.ts` because `html2canvas` does not reliably evaluate `:has(> input[type="checkbox"])`.

### Verification
- `npx tsc --noEmit` — passed (`0` errors).
- `npm run build` — passed cleanly across `popup`, `offscreen`, and `background` bundles.
- `run_tests.mjs` — `24/24` unit tests passed (URL parsing, image/link resolution, tree building, mocked GitHub API, Markdown parsing, PDF geometry/palettes, `jsPDF` data URI generation).
- **Headless Google Chrome Integration Test:** Verified bundled `JsPdfEngine` + `renderMarkdown` directly inside Chromium (`--headless=new`):
  - 1-page Light PDF: `ok: true`, `pages: 1`, `bytes: 33412`, `ms: 115`.
  - 5-page Dark + Dracula + TOC + 45-row split table PDF: `ok: true`, `pages: 5`, `bytes: 543912`, `ms: 109`.

---

## Phase 6 — Bulk Export, Progress & Failure Reporting *(Planned)*

### Goal
Move multi-file orchestration out of the ephemeral popup lifecycle into the service worker so large bulk exports survive popup close, report per-file progress, tolerate individual file errors, and support retry/cancel.

### Planned Deliverables
1. **Background Batch Queue (`src/background/service-worker.ts` & `src/types/index.ts`):**
   - Persist `BatchExportState` (`status`, `owner`, `repo`, `branch`, `jobs`, `currentFile`, `imageWarnings`, `cancelled`) in `chrome.storage.session`.
   - Message handlers: `START_BATCH_EXPORT`, `CANCEL_BATCH_EXPORT`, `RETRY_FAILED_EXPORT`.
   - Future-ready `mode: 'separate' | 'combined'` field on batch requests.
2. **Large-Repository Resilience:**
   - Isolate per-file exceptions (`404`, empty Markdown, timeout, render error) and continue remaining files.
   - Brief inter-file pacing + single retry backoff on `raw.githubusercontent.com` `429`/`503` bursts while reusing bounded offscreen `ImageCache`.
3. **Conversion Progress UI (`src/popup/components/ExportProgress.tsx` & `usePdfExport.ts`):**
   - Hydrate live progress from `chrome.storage.session` + `chrome.storage.onChanged` whenever the popup reopens.
   - Display progress bar, active file, counts (`Completed`, `Remaining`, `Failed`), scrollable per-file status list with inline error reasons/warnings, **Cancel**, **Retry failed (N)**, and **Back to files**.

---

## Phase 7 — Polish, Edge Cases & Chrome Web Store Release *(Planned)*

### Goal
Harden edge cases across diverse real-world GitHub repositories, finalize extension packaging/assets, and complete pre-release verification.

### Planned Deliverables
- **Repository & Markdown Edge Cases:** Nested `../../` image chains, uppercase/unusual `.MARKDOWN` extensions, deeply nested TOCs, very wide tables, empty/image-only files, and large monorepos triggering `truncated: true`.
- **Rate-Limit & Network UX Polish:** Clearer offline handling, optional personal access token consideration (if expanded beyond public unauthenticated scope), and batch memory stress testing.
- **Extension Assets & Store Readiness:** Generate real PNG icons (`16x16`, `48x48`, `128x128`) referenced in `public/manifest.json`, strip unused Phase 1 legacy files (`src/manifest.json`, `src/popup/popup.html`), audit permissions, and prepare `CHROMEWEBSTORE.md` + release ZIP exclusion checks.
