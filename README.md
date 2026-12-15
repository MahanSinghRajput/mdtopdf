# GitHub Markdown PDF

A Manifest V3 Chrome extension that converts Markdown files from public GitHub repositories into formatted, self-contained PDF documents — with relative images, repository links, syntax highlighting, tables, GitHub alerts, and pagination resolved directly in the browser without a backend server.

> **Project Status:** Phases 1–5 are implemented and working (extension foundation, repository explorer, sanitized Markdown rendering, relative image/link resolution, offscreen PDF generation, and Chrome Downloads integration). Phases 6–7 (dedicated bulk export queue UI with per-file progress/retry and Chrome Web Store release polish) are planned next. See [phaseWiseBuild.md](./phaseWiseBuild.md) for the full phase breakdown.

---

## Table of Contents

1. [Problem & Solution](#problem--solution)
2. [Features](#features)
3. [Technology Stack](#technology-stack)
4. [System Architecture](#system-architecture)
5. [Core Technical Subsystems](#core-technical-subsystems)
   - [1. GitHub URL Detection & Normalization](#1-github-url-detection--normalization)
   - [2. GitHub API Client, Fallback Traversal & Caching](#2-github-api-client-fallback-traversal--caching)
   - [3. Markdown Parsing, Sanitization & Syntax Highlighting](#3-markdown-parsing-sanitization--syntax-highlighting)
   - [4. Relative Image & Link Resolution](#4-relative-image--link-resolution)
   - [5. Offscreen PDF Engine, Pagination & TOC](#5-offscreen-pdf-engine-pagination--toc)
   - [6. Build Pipeline (Vite + MV3)](#6-build-pipeline-vite--mv3)
6. [Permissions, Security & Privacy](#permissions-security--privacy)
7. [Settings Reference](#settings-reference)
8. [Project Structure](#project-structure)
9. [Getting Started](#getting-started)
10. [Known Limitations](#known-limitations)

---

## Problem & Solution

Copying raw Markdown out of GitHub into third-party converters routinely breaks relative images (`![Architecture](../assets/architecture.png)`) and relative repository links because those converters resolve paths against a generic root or lack repository context (owner, repo, branch, and the Markdown file's directory).

**GitHub Markdown PDF** solves this locally inside the browser:
- Detects the active repository, branch, directory, or `.md`/`.markdown` file directly from the current GitHub tab (or via manual URL entry outside GitHub).
- Fetches raw `.md` content from `raw.githubusercontent.com` rather than scraping GitHub's rendered DOM.
- Resolves every relative image path from the **Markdown file's directory** to `raw.githubusercontent.com`, fetches and validates the binary image, converts it into an embedded `data:` URL, and waits for image decoding before rendering the PDF inside a dedicated MV3 offscreen document.

---

## Features

### Currently Implemented (Phases 1–5)
- **Contextual GitHub Detection:** Recognizes repository homepages (`/owner/repo`), branch views (`/tree/branch`), directory subpaths (`/tree/branch/docs`), and Markdown file pages (`/blob/branch/path/to/file.md`), with manual URL input outside GitHub.
- **Searchable Repository Explorer:** Hierarchical folder-first tree of `.md` and `.markdown` files with expand/collapse, per-folder checkbox selection, search filtering, and select/deselect matching controls.
- **Rate-Limit & Truncated-Tree Resilience:** Automatic BFS Contents API fallback (`CONTENTS_FALLBACK_REQUEST_CAP = 40`) when the recursive Git tree API reports `truncated: true`, `10`-minute `chrome.storage.session` tree caching, and direct `raw.githubusercontent.com` preview/export on `.md` blob pages even when `api.github.com` is rate-limited.
- **Rich Markdown Support:** Headings, paragraphs, emphasis, strikethrough, inline code, fenced code blocks with Prism.js syntax highlighting (16+ languages + aliases), GFM tables, task lists, nested lists, blockquotes, horizontal rules, and GitHub alerts (`[!NOTE]`, `[!TIP]`, `[!IMPORTANT]`, `[!WARNING]`, `[!CAUTION]`).
- **Relative Image & Link Resolution:** Handles `./`, `../`, repo-root `/`, nested directories, URL-encoded filenames without double-encoding, `github.com/.../blob/...` image rewrites, `#gh-dark-mode-only` / `#gh-light-mode-only` theme filtering, external URLs, MIME inference for `raw.githubusercontent.com`, and graceful `.md-image-fallback` placeholders with warning counts.
- **Live Sandboxed Preview:** On `.md` blob pages, renders an isolated Blob-URL iframe preview reflecting active theme, code style, embedded images, and image warnings.
- **Configurable PDF Output:** Page size (`A4` / `Letter`), orientation (`portrait` / `landscape`), PDF theme (`light` / `dark`), code theme (`GitHub` / `Monokai` / `Dracula`), optional Table of Contents with computed page numbers, page-number footers, block-aware pagination + multi-page table splitting, and customizable filenames (`repo_file-path.pdf` or `file-path.pdf`), downloaded via `chrome.downloads`.

### Planned (Phases 6–7)
- **Phase 6 — Dedicated Bulk Export Queue UI:** Background-owned batch queue persisted in `chrome.storage.session` (surviving popup close), detailed per-file progress bar/counts (`completed`, `remaining`, `failed`), per-file failure list, cancellation, retry-failed action, and combined-PDF readiness.
- **Phase 7 — Polish & Web Store Packaging:** Expanded repository/Markdown edge-case test coverage, PNG extension icons (`16x16`, `48x48`, `128x128`), and Chrome Web Store submission readiness.

---

## Technology Stack

| Layer | Technology | Version | Purpose |
|-------|------------|---------|---------|
| Extension Platform | Chrome Manifest V3 | `manifest_version: 3` | Popup, background service worker, offscreen document, Downloads & Storage APIs |
| UI Framework | React + TypeScript | `18.3.1` / `5.6.3` | Popup interface, hooks, typed message passing |
| Styling | Tailwind CSS + PostCSS | `3.4.14` | Restrained developer-tool popup UI |
| Build Tool | Vite + Rollup | `5.4.10` | Multi-entry extension bundling (`popup`, `offscreen`, `background`) |
| Markdown Parser | `marked` | `18.3.0` | GFM parsing + custom GitHub alerts renderer extension |
| HTML Sanitizer | `dompurify` | `3.5.0` | Strict HTML tag/attribute/protocol sanitization before DOM operations |
| Code Highlighting | `prismjs` | `1.30.0` | Syntax tokenizing across curated languages and aliases |
| PDF Engine | `jspdf` + `html2canvas` | `4.2.1` / `1.4.1` | High-DPI chunked DOM rasterization, themed backgrounds, headers/footers, PDF output |

---

## System Architecture

Chrome Manifest V3 enforces strict context boundaries: **service workers** have no DOM (`document`, `canvas`, `DOMParser`, `Image`), **offscreen documents** have a full DOM but no access to `chrome.downloads`, `chrome.tabs`, or `chrome.storage`, and **extension popups** close whenever focus leaves the popup window.

The extension separates responsibilities across three execution contexts using typed `chrome.runtime` message routing (`target: 'background' | 'offscreen'`):

```mermaid
flowchart LR
  subgraph Popup["Popup UI (popup.html / popup.js)"]
    UI["App + FileExplorer + SettingsPanel"]
    Hooks["useActiveTabContext\nuseRepoTree\nuseSelection\nuseSettings\nusePdfExport"]
    Preview["MarkdownPreview\n(Sandboxed Blob-URL iframe)"]
  end

  subgraph SW["Background Service Worker (background.js)"]
    Router["Message Router\nGET_ACTIVE_TAB_URL\nEXPORT_FILE\nDOWNLOAD_PDF"]
    OffscreenMgr["Offscreen Lifecycle\nensureOffscreenDocument()\n20s Keepalive Ping"]
    Downloads["chrome.downloads.download()"]
  end

  subgraph Offscreen["Offscreen Document (offscreen.html / offscreen.js)"]
    Queue["Serialized Render Queue\nenqueuePdfRender() + ImageCache"]
    Pipeline["Markdown + Asset Pipeline\nfetchRawMarkdown -> parse -> sanitize\n-> resolveLinks -> resolveImages -> Prism"]
    Engine["JsPdfEngine\npaginateStage -> html2canvas chunks -> jsPDF"]
  end

  GitHub["GitHub\napi.github.com\nraw.githubusercontent.com"]

  Hooks -- "GET_ACTIVE_TAB_URL / EXPORT_FILE\n(target: 'background')" --> Router
  Router --> OffscreenMgr
  OffscreenMgr -- "OFFSCREEN_PING / OFFSCREEN_RENDER_PDF\n(target: 'offscreen')" --> Queue
  Queue --> Pipeline --> Engine
  Engine -- "PdfGenerationResult (dataUrl)" --> Router
  Router --> Downloads
  Pipeline -- "fetch raw .md & images" --> GitHub
  Hooks -- "fetch repo metadata & git tree" --> GitHub
  Preview -- "fetch raw .md & images" --> GitHub
```

### Why PDF Generation Runs in an Offscreen Document
1. **Service Worker Isolation:** Both `html2canvas` and `DOMPurify` require a browser DOM; running them in the service worker is impossible in MV3.
2. **Popup Lifecycle:** Generating multi-page PDFs with remote image embedding inside the popup would abort immediately if the user clicked another window. Delegating `EXPORT_FILE` to `service-worker.ts` → `offscreen.html` → `chrome.downloads` keeps exports independent of popup focus.
3. **Serialized Offscreen Stage:** [src/offscreen/renderer.ts](file:///Users/mahansingh/Downloads/mdtopdf/src/offscreen/renderer.ts) serializes requests through a promise queue (`renderQueue`) so concurrent exports never collide on `#pdf-stage` and shares a bounded in-memory `ImageCache` (`<= 100` entries) per `owner/repo@branch`.
4. **MV3 Keepalive & Recovery:** [src/background/service-worker.ts](file:///Users/mahansingh/Downloads/mdtopdf/src/background/service-worker.ts) runs a `20s` `chrome.runtime.getPlatformInfo()` keepalive interval only while an `EXPORT_FILE` operation is in flight (avoiding Chromium's 30s idle SW shutdown) and automatically closes/recreates an unresponsive offscreen document if `OFFSCREEN_PING` fails.

---

## Core Technical Subsystems

### 1. GitHub URL Detection & Normalization
Implemented in [src/core/github/parser.ts](file:///Users/mahansingh/Downloads/mdtopdf/src/core/github/parser.ts) and [src/popup/hooks/useActiveTabContext.ts](file:///Users/mahansingh/Downloads/mdtopdf/src/popup/hooks/useActiveTabContext.ts):

- Queries the active tab via `GET_ACTIVE_TAB_URL` (`chrome.tabs.query({ active: true, currentWindow: true })`, backed by the `tabs` permission).
- `parseGitHubUrl(raw)` tolerates bare `github.com/owner/repo` inputs without a scheme, validates owner/repo characters (`/^[a-zA-Z0-9._-]+$/`), strips `.git` on repo URLs, decodes branch/file segments via `safeDecodeURIComponent`, and rejects reserved top-level GitHub routes (`settings`, `orgs`, `marketplace`, `explore`, `login`, `search`, `issues`, `pulls`, etc.).
- Classifies URLs into `'repo'`, `'blob'` (extracts `filePath`), `'tree'` (extracts `dirPath` to auto-expand the target folder in the explorer), or `'unknown'`.

### 2. GitHub API Client, Fallback Traversal & Caching
Implemented in [src/core/github/api.ts](file:///Users/mahansingh/Downloads/mdtopdf/src/core/github/api.ts), [src/core/github/tree.ts](file:///Users/mahansingh/Downloads/mdtopdf/src/core/github/tree.ts), and [src/popup/hooks/useRepoTree.ts](file:///Users/mahansingh/Downloads/mdtopdf/src/popup/hooks/useRepoTree.ts):

- **Default Branch Resolution:** Bare `/owner/repo` URLs first fetch `GET /repos/{owner}/{repo}` to resolve `default_branch`.
- **Primary Tree Fetch:** Calls `GET /repos/{owner}/{repo}/git/trees/{branch}?recursive=1` and filters `type === 'blob'` entries ending in `.md` or `.markdown`.
- **Truncated Tree Fallback:** When GitHub sets `truncated: true` on massive repositories, `fetchTreeViaContents` runs a breadth-first traversal over `GET /repos/{owner}/{repo}/contents/{dir}?ref=${branch}`, capped at `CONTENTS_FALLBACK_REQUEST_CAP = 40` requests to protect the unauthenticated IP budget (`60 req/hr`). If the cap is reached with directories still queued, `truncated: true` is surfaced to the UI as a warning banner.
- **Rate-Limit Handling & Session Caching:** Detects HTTP `403` with `X-RateLimit-Remaining: 0` or HTTP `429`, parses `X-RateLimit-Reset` into a local timestamp, caches repo trees in `chrome.storage.session` for 10 minutes (`TREE_CACHE_TTL_MS`, bypassed on manual retry), and keeps direct `MarkdownPreview` + single-file export enabled on `.md` blob URLs even when `api.github.com` returns an error.
- **Hierarchical Tree Construction:** `buildFileTree` sorts directories before files alphabetically at every level and omits directories that contain zero Markdown files.

### 3. Markdown Parsing, Sanitization & Syntax Highlighting
Implemented in `src/core/markdown/` and orchestrated by [src/core/markdown/renderer.ts](file:///Users/mahansingh/Downloads/mdtopdf/src/core/markdown/renderer.ts):

1. **`parseMarkdown(markdown)`** ([src/core/markdown/parser.ts](file:///Users/mahansingh/Downloads/mdtopdf/src/core/markdown/parser.ts)): Instantiates a fresh `Marked` instance per render (`gfm: true`, `breaks: false`) with a custom `githubAlertsExtension()` converting `> [!NOTE]`, `> [!TIP]`, `> [!IMPORTANT]`, `> [!WARNING]`, and `> [!CAUTION]` blockquotes into `<div class="gh-alert gh-alert-*">` blocks.
2. **`sanitizeHtml(rawHtml)`** ([src/core/markdown/sanitizer.ts](file:///Users/mahansingh/Downloads/mdtopdf/src/core/markdown/sanitizer.ts)): Runs `DOMPurify.sanitize` immediately after parsing with explicit `ALLOWED_TAGS` and `ALLOWED_ATTR` (`ALLOW_UNKNOWN_PROTOCOLS: false`), stripping `<script>`, event handlers, and dangerous `javascript:`/`data:` URLs while preserving task list `<input type="checkbox">` attributes and alert/code classes.
3. **`markTaskListItems(html)`**: Adds `.task-list-item` to `<li>` items whose first child is a checkbox `<input>`, because `html2canvas` does not evaluate modern CSS `:has()` selectors reliably.
4. **`resolveLinksInHtml` & `resolveImagesInHtml`**: Rewrites relative links and fetches/embeds images on the already-sanitized DOM.
5. **`applyCodeHighlighting(html)`** ([src/core/markdown/highlighter.ts](file:///Users/mahansingh/Downloads/mdtopdf/src/core/markdown/highlighter.ts)): Maps shorthand language fences (`js`, `ts`, `py`, `sh`, `shell`, `zsh`, `yml`, `md`, `c++`) and applies Prism.js highlighting across bundled languages (`typescript`, `jsx`, `tsx`, `bash`, `python`, `json`, `yaml`, `markdown`, `css`, `go`, `rust`, `java`, `c`, `cpp`, `sql`, `diff`).

### 4. Relative Image & Link Resolution
Implemented in [src/core/github/parser.ts](file:///Users/mahansingh/Downloads/mdtopdf/src/core/github/parser.ts), [src/core/markdown/image-resolver.ts](file:///Users/mahansingh/Downloads/mdtopdf/src/core/markdown/image-resolver.ts), and [src/core/markdown/link-resolver.ts](file:///Users/mahansingh/Downloads/mdtopdf/src/core/markdown/link-resolver.ts):

```
Markdown file:  docs/sub/architecture.md
Image source:   ../assets/my%20diagram.png
  ├── Base dir: https://x.invalid/docs/sub/
  ├── Resolved: docs/assets/my diagram.png   (single-pass decode prevents %2520)
  └── Raw URL:  https://raw.githubusercontent.com/{owner}/{repo}/{branch}/docs/assets/my%20diagram.png
```

- **Path Resolution:** Uses `new URL(trimmed, 'https://x.invalid/' + mdDir)` so `./`, `../`, nested folders, and leading `/` (repo-root relative in GitHub Markdown) normalize identically to GitHub's renderer without Node's `path` module.
- **GitHub Blob Rewriting & Protocol Handling:** Converts `https://github.com/{owner}/{repo}/blob|raw/{branch}/{path}?raw=true` into `raw.githubusercontent.com` URLs, expands protocol-relative `//...` URLs to `https:`, leaves already-valid `data:image/*` URLs intact, and rejects `javascript:`, `vbscript:`, or non-image `data:` URLs.
- **Theme Hash Filtering:** Drops `#gh-dark-mode-only` images when rendering light theme and `#gh-light-mode-only` images when rendering dark theme.
- **Fetching, MIME Inference & Data-URL Embedding:**
  - Fetches up to `IMAGE_CONCURRENCY = 8` images concurrently with a `5,000 ms` timeout and optional shared `ImageCache`.
  - Rejects `text/html` / `application/json` error responses and infers MIME types from extensions when `raw.githubusercontent.com` responds with `text/plain` or `application/octet-stream` (common for `.svg`).
  - Converts `Blob` payloads to `data:` URLs via `FileReader.readAsDataURL` (so SVG assets rendered inside `<img>` never execute scripts and `html2canvas` never hits cross-origin canvas tainting).
- **Failure Handling & Canvas Safety:**
  - In **Preview mode** (`keepExternalOnCorsError: true`), CORS-blocked external images are probed via `new Image()`; if reachable, the remote URL is kept with an informational warning.
  - In **PDF export mode** (`keepExternalOnCorsError: false`), unreadable/CORS-blocked images are immediately replaced with `.md-image-fallback` boxes displaying the alt text and original URL so `html2canvas` never stalls or taints.
- **Link Resolution:** `resolveLinksInHtml` rewrites relative `<a href="...">` paths to `https://github.com/{owner}/{repo}/blob|tree/{branch}/...` while preserving `#fragments`, query strings, and external URLs.

### 5. Offscreen PDF Engine, Pagination & TOC
Implemented in [src/core/pdf/](file:///Users/mahansingh/Downloads/mdtopdf/src/core/pdf/generator.ts):

- **Swappable Engine Contract (`PdfEngine`):** [src/core/pdf/engine.ts](file:///Users/mahansingh/Downloads/mdtopdf/src/core/pdf/engine.ts) decouples `generateMarkdownPdf()` from `JsPdfEngine` so a different PDF backend can be swapped in without touching Markdown/image processing or extension messaging.
- **Geometry & Theming:** [src/core/pdf/settings.ts](file:///Users/mahansingh/Downloads/mdtopdf/src/core/pdf/settings.ts) computes exact dimensions and margins (`14mm` top/left/right, `16mm` bottom for footers) for `A4` (`210×297 mm`) and `Letter` (`215.9×279.4 mm`) in `portrait` or `landscape` at `96 DPI` (`contentWidthPx`, `pageHeightPx`). [src/core/pdf/styles.ts](file:///Users/mahansingh/Downloads/mdtopdf/src/core/pdf/styles.ts) generates theme-specific CSS (`light`/`dark`, `github`/`monokai`/`dracula`, wrapping `<pre>` code lines in `pdfMode`, and capping `img` height to `pageHeightPx - 16` so images fit within a page).
- **Block-Aware DOM Pagination:** [src/core/pdf/paginator.ts](file:///Users/mahansingh/Downloads/mdtopdf/src/core/pdf/paginator.ts) walks elements inside `#pdf-stage` and inserts `.pdf-page-spacer` elements to:
  - Keep headings attached to following content (`ORPHAN_HEADING_BUFFER_PX = 56`).
  - Push indivisible blocks (`pre`, `img`, `p`, `li`, `blockquote`, `.gh-alert`, `.md-image-fallback`) cleanly onto the next page if they cross a boundary.
  - Keep medium tables intact (`<= 85%` of page height) and split oversized tables between `<tbody>` rows while cloning `<thead>` onto the continuation table.
- **Table of Contents:** [src/core/pdf/toc.ts](file:///Users/mahansingh/Downloads/mdtopdf/src/core/pdf/toc.ts) extracts up to 60 `h1`–`h3` headings (`textContent` only), prepends a `.pdf-toc` block (adding a page break if 6+ entries), and calls `populateTocPageNumbers()` after pagination to fill exact page numbers.
- **Chunked Canvas Capture & PDF Assembly:** [src/core/pdf/jspdf-engine.ts](file:///Users/mahansingh/Downloads/mdtopdf/src/core/pdf/jspdf-engine.ts):
  - Flushes synchronous layout (`void stage.offsetHeight`) rather than `requestAnimationFrame`, because Chromium suspends `rAF` in hidden offscreen documents.
  - Captures `#pdf-stage` via `html2canvas` (`scale: 1.5`, `imageTimeout: 2000`, `allowTaint: false`) in vertical chunks of `PAGES_PER_CANVAS_CHUNK = 8` pages to stay well below Chromium's canvas height limits.
  - Paints full-page theme backgrounds (preventing white margins in dark mode), slices each page into `JPEG` (`0.92`) images, draws divider + truncated title + `Page X of Y` footers, normalizes the PDF `data:` URL, and hands off to `service-worker.ts` for `chrome.downloads.download()`.

### 6. Build Pipeline (Vite + MV3)
Implemented in [vite.config.ts](file:///Users/mahansingh/Downloads/mdtopdf/vite.config.ts):
- Configures three Rollup entry points: `src/popup.html`, `src/offscreen.html`, and `src/background/service-worker.ts`.
- Outputs flat `dist/popup.js`, `dist/offscreen.js`, `dist/background.js`, `dist/assets/popup.css`, and shared `dist/chunks/*.js` (pure modules with no DOM globals inside chunks imported by `background.js`).
- A custom `chromeExtensionHtml()` Rollup plugin moves Vite's emitted `dist/src/*.html` files up to `dist/popup.html` and `dist/offscreen.html`, rewrites `../` asset URLs to `./`, and removes `dist/src/`.

---

## Permissions, Security & Privacy

Declared in [public/manifest.json](file:///Users/mahansingh/Downloads/mdtopdf/public/manifest.json):

| Field | Value | Justification |
|-------|-------|---------------|
| `permissions` | `tabs`, `storage`, `downloads`, `offscreen` | Read active tab URL; persist user settings (`sync`) & short-lived repo trees (`session`); trigger PDF file downloads; host DOM PDF stage in `offscreen.html` |
| `host_permissions` | `https://github.com/*`, `https://api.github.com/*`, `https://raw.githubusercontent.com/*` | Fetch repository metadata/trees, raw Markdown files, and relative repository images |
| `content_security_policy` | `script-src 'self'; object-src 'none';` | Strict MV3 extension-page CSP |

- **No Backend / No Telemetry / No Credentials:** All API calls, Markdown parsing, image embedding, and PDF rendering execute locally inside the user's browser on public repository data.
- **XSS Mitigation:** All parsed Markdown HTML passes through `DOMPurify` before DOM inspection; TOC generation uses `textContent`; live previews render inside `<iframe sandbox="allow-same-origin">` pointing to an isolated Blob URL.

---

## Settings Reference

Stored under key `pdfSettings` in `chrome.storage.sync` ([src/types/index.ts](file:///Users/mahansingh/Downloads/mdtopdf/src/types/index.ts), [src/popup/hooks/useSettings.ts](file:///Users/mahansingh/Downloads/mdtopdf/src/popup/hooks/useSettings.ts)):

| Setting | Options | Default |
|---------|---------|---------|
| `pageSize` | `A4`, `Letter` | `A4` |
| `orientation` | `portrait`, `landscape` | `portrait` |
| `theme` | `light`, `dark` | `light` |
| `codeTheme` | `github`, `monokai`, `dracula` | `github` |
| `includeTableOfContents` | `true`, `false` | `false` |
| `filenameFormat` | `repo-path` (`<repo>_<path>.pdf`), `path-only` (`<path>.pdf`) | `repo-path` |

---

## Project Structure

```text
mdtopdf/
├── public/
│   └── manifest.json                 # Active MV3 extension manifest copied to dist/
├── src/
│   ├── popup.html                    # Popup Vite HTML entry
│   ├── offscreen.html                # Offscreen PDF stage HTML entry
│   ├── types/
│   │   └── index.ts                  # Domain, settings, and runtime message types
│   ├── background/
│   │   └── service-worker.ts         # Tab URL query, offscreen lifecycle, keepalive, downloads
│   ├── offscreen/
│   │   ├── offscreen.ts              # Offscreen message listener
│   │   └── renderer.ts               # Serialized PDF queue & per-repo ImageCache
│   ├── core/
│   │   ├── github/
│   │   │   ├── api.ts                # REST API client, truncated Contents fallback, raw fetch
│   │   │   ├── parser.ts             # GitHub URL parser, image/link path resolvers, filenames
│   │   │   └── tree.ts               # Hierarchical file tree builder & search
│   │   ├── markdown/
│   │   │   ├── parser.ts             # Marked + GFM + GitHub blockquote alerts extension
│   │   │   ├── sanitizer.ts          # DOMPurify allowlist sanitization
│   │   │   ├── highlighter.ts        # Prism.js syntax highlighting + language aliases
│   │   │   ├── image-resolver.ts     # Relative/external image fetch, MIME check, data URL & fallback
│   │   │   ├── link-resolver.ts      # Relative Markdown link rewriting to GitHub blob/tree URLs
│   │   │   └── renderer.ts           # Full sync & async Markdown-to-HTML pipelines
│   │   └── pdf/
│   │       ├── engine.ts             # PdfEngine interface
│   │       ├── settings.ts           # Page geometry (mm/px) & theme footer palettes
│   │       ├── styles.ts             # Light/dark + code theme CSS & PDF document wrapper
│   │       ├── toc.ts                # Heading TOC injection & post-pagination page numbering
│   │       ├── paginator.ts          # Block-aware DOM pagination & table splitting
│   │       ├── jspdf-engine.ts       # html2canvas chunked capture + jsPDF assembly
│   │       └── generator.ts          # End-to-end single-file PDF generation orchestrator
│   └── popup/
│       ├── index.tsx                 # React root mount
│       ├── App.tsx                   # Top-level view state, explorer, export banners, preview
│       ├── styles.css                # Tailwind base & 400px popup layout
│       ├── hooks/
│       │   ├── useActiveTabContext.ts
│       │   ├── useRepoTree.ts        # Repo tree loader with 10m chrome.storage.session cache
│       │   ├── useSelection.ts
│       │   ├── useSettings.ts
│       │   └── usePdfExport.ts
│       └── components/
│           ├── Header.tsx
│           ├── RepoInput.tsx
│           ├── RepoInfo.tsx
│           ├── FileExplorer.tsx
│           ├── ExportBar.tsx
│           ├── MarkdownPreview.tsx
│           ├── SettingsPanel.tsx
│           ├── Banner.tsx
│           ├── States.tsx
│           └── ui.tsx
├── vite.config.ts
├── tailwind.config.js
├── tsconfig.json
└── package.json
```

*(Note: `src/manifest.json` and `src/popup/popup.html` are unused Phase 1 artifacts kept outside the active Vite entry points; `dist/` is built from `public/manifest.json`, `src/popup.html`, and `src/offscreen.html`.)*

---

## Getting Started

### Prerequisites
- Node.js `>= 20` and `npm`
- Google Chrome (or any Chromium browser supporting Manifest V3 & `chrome.offscreen`)

### Install & Build

```bash
npm install
npm run type-check   # tsc --noEmit
npm run build        # outputs unpacked extension to dist/
```

For watch-mode rebuilds during development:

```bash
npm run dev
```

### Load Unpacked in Chrome
1. Open `chrome://extensions`.
2. Enable **Developer mode** in the top-right corner.
3. Click **Load unpacked** and select the `dist/` directory.
4. Click **Reload** (`↻`) on the extension card after each `npm run build`.

---

## Known Limitations

- **Rasterized PDF Pages:** Because `JsPdfEngine` renders DOM slices via `html2canvas` into high-DPI `JPEG` (`scale: 1.5`) pages inside `jsPDF`, text inside exported PDFs is not vector-selectable/searchable. (The `PdfEngine` interface is isolated so a vector or print-based engine can replace it later.)
- **Unauthenticated GitHub Rate Limit:** Public REST API requests are limited by GitHub to **60 requests/hour per public IP**. Shared networks/VPNs share this IP quota. (Token authentication and private repositories are not yet implemented.)
- **CORS on External Images during PDF Export:** Relative repository images (`raw.githubusercontent.com`) and `github.com` assets bypass CORS via `host_permissions`, whereas third-party CDN images without `Access-Control-Allow-Origin` headers fall back to `.md-image-fallback` blocks in PDF exports to prevent canvas tainting.
- **Branch Names Containing Slashes:** Multi-segment branch names like `feat/docs` inside `/tree/...` or `/blob/...` URLs cannot be unambiguously separated from directory paths without additional API queries; single-segment branch names (`main`, `master`, `v2`, etc.) work directly.
- **Mermaid & Math:** Mermaid diagram rendering and LaTeX math rendering are not yet implemented.
- **Batch Progress UI:** Multi-file selection currently exports sequentially with a top-level status banner in the popup; dedicated per-file batch queue persistence, progress list, and retry UI belong to Phase 6.
