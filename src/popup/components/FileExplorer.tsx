import { useState, useId } from 'react';
import { searchTree } from '@/core/github/tree';
import type { MarkdownFile, TreeNode } from '@/types';

interface FileExplorerProps {
  tree: TreeNode[];
  allFiles: MarkdownFile[];
  selected: Set<string>;
  onToggle: (path: string) => void;
  onSelectMany: (paths: string[]) => void;
  onDeselectMany: (paths: string[]) => void;
  onSelectAll: (files: MarkdownFile[]) => void;
  onClearAll: () => void;
  /** Optional directory path (or file path) to expand automatically, e.g. "docs/api". */
  initialExpandedPath?: string | null;
}

/**
 * Hierarchical Markdown file explorer.
 *
 * Shows a folder tree with expand/collapse and per-folder checkboxes.
 * When a search query is entered, switches to a flat list showing full paths.
 */
export function FileExplorer({
  tree,
  allFiles,
  selected,
  onToggle,
  onSelectMany,
  onDeselectMany,
  onSelectAll,
  onClearAll,
  initialExpandedPath,
}: FileExplorerProps) {
  const [query, setQuery] = useState('');
  const searchId = useId();

  const isSearching = query.trim().length > 0;
  const visibleNodes = isSearching ? searchTree(tree, query) : tree;
  const visibleFiles: MarkdownFile[] = isSearching
    ? visibleNodes.filter((n): n is TreeNode & { file: MarkdownFile } => Boolean(n.file)).map((n) => n.file)
    : allFiles;

  const visibleSelectedCount = visibleFiles.filter((f) => selected.has(f.path)).length;
  const allVisibleSelected =
    visibleFiles.length > 0 && visibleSelectedCount === visibleFiles.length;
  const someVisibleSelected = visibleSelectedCount > 0 && !allVisibleSelected;

  function handleSelectAllToggle() {
    if (isSearching) {
      const visiblePaths = visibleFiles.map((f) => f.path);
      if (allVisibleSelected) {
        onDeselectMany(visiblePaths);
      } else {
        onSelectMany(visiblePaths);
      }
      return;
    }

    if (allVisibleSelected) {
      onClearAll();
    } else {
      onSelectAll(visibleFiles);
    }
  }

  return (
    <div className="flex flex-col h-full min-h-0">
      {/* Search + bulk actions */}
      <div className="flex-shrink-0 px-3 pt-2.5 pb-2 space-y-2 border-b border-border-subtle">
        <div className="relative">
          <SearchIcon className="absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-muted w-3.5 h-3.5 pointer-events-none" />
          <input
            id={searchId}
            type="search"
            placeholder="Search Markdown files…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Search Markdown files"
            className="w-full pl-8 pr-3 py-1.5 text-sm rounded border border-border bg-white text-ink-primary placeholder:text-ink-muted focus:outline-none focus:ring-2 focus:ring-accent/40 focus:border-accent"
          />
        </div>

        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={handleSelectAllToggle}
            className="flex items-center gap-1.5 text-xs text-ink-secondary hover:text-ink-primary transition-colors"
          >
            <Checkbox checked={allVisibleSelected} indeterminate={someVisibleSelected} />
            <span>
              {allVisibleSelected ? 'Deselect all' : 'Select all'}
              {isSearching ? ' matching' : ''}
            </span>
          </button>

          <span className="text-xs text-ink-muted">
            {selected.size > 0 ? (
              <>
                <span className="font-medium text-ink-primary">{selected.size}</span>
                {' / '}
                {allFiles.length} selected
              </>
            ) : (
              `${allFiles.length} file${allFiles.length === 1 ? '' : 's'}`
            )}
          </span>
        </div>
      </div>

      {/* File list */}
      <div className="flex-1 overflow-y-auto" role="tree" aria-label="Markdown files">
        {visibleNodes.length === 0 ? (
          <div className="py-6 text-center text-xs text-ink-muted">
            No Markdown files match "{query}"
          </div>
        ) : isSearching ? (
          <div className="py-1">
            {visibleNodes.map((node) => (
              <FileRow
                key={node.path}
                node={node}
                selected={selected.has(node.path)}
                onToggle={onToggle}
                depth={0}
                showFullPath
              />
            ))}
          </div>
        ) : (
          <div className="py-1">
            {visibleNodes.map((node) =>
              node.type === 'dir' ? (
                <DirRow
                  key={node.path}
                  node={node}
                  selected={selected}
                  onToggle={onToggle}
                  onSelectMany={onSelectMany}
                  onDeselectMany={onDeselectMany}
                  depth={0}
                  initialExpandedPath={initialExpandedPath}
                />
              ) : (
                <FileRow
                  key={node.path}
                  node={node}
                  selected={selected.has(node.path)}
                  onToggle={onToggle}
                  depth={0}
                  showFullPath={false}
                />
              ),
            )}
          </div>
        )}
      </div>
    </div>
  );
}

// ─── Tree rows ───────────────────────────────────────────────────────────────

interface DirRowProps {
  node: TreeNode;
  selected: Set<string>;
  onToggle: (path: string) => void;
  onSelectMany: (paths: string[]) => void;
  onDeselectMany: (paths: string[]) => void;
  depth: number;
  initialExpandedPath?: string | null;
}

function shouldExpandInitially(
  dirPath: string,
  depth: number,
  initialExpandedPath?: string | null,
): boolean {
  if (depth === 0) return true;
  if (!initialExpandedPath) return false;
  return (
    initialExpandedPath === dirPath ||
    initialExpandedPath.startsWith(`${dirPath}/`)
  );
}

function DirRow({
  node,
  selected,
  onToggle,
  onSelectMany,
  onDeselectMany,
  depth,
  initialExpandedPath,
}: DirRowProps) {
  const [expanded, setExpanded] = useState(() =>
    shouldExpandInitially(node.path, depth, initialExpandedPath),
  );

  const dirFiles = getAllFilesInDir(node);
  const dirPaths = dirFiles.map((f) => f.path);
  const selectedCount = dirPaths.filter((p) => selected.has(p)).length;
  const allSelected = dirPaths.length > 0 && selectedCount === dirPaths.length;
  const someSelected = selectedCount > 0 && !allSelected;

  function handleFolderCheckboxClick() {
    if (allSelected) {
      onDeselectMany(dirPaths);
    } else {
      onSelectMany(dirPaths);
    }
  }

  return (
    <div role="treeitem" aria-expanded={expanded}>
      <div
        className="flex items-center w-full pr-3 py-1 gap-1.5 hover:bg-surface-1 group"
        style={{ paddingLeft: `${12 + depth * 14}px` }}
      >
        <button
          type="button"
          onClick={handleFolderCheckboxClick}
          className="flex items-center justify-center p-0.5 rounded hover:bg-surface-2"
          aria-label={`${allSelected ? 'Deselect' : 'Select'} all files in ${node.name}`}
        >
          <Checkbox checked={allSelected} indeterminate={someSelected} />
        </button>

        <button
          type="button"
          onClick={() => setExpanded((e) => !e)}
          className="flex items-center flex-1 min-w-0 gap-1.5 text-left"
        >
          <ChevronIcon
            className={`w-3 h-3 text-ink-muted flex-shrink-0 transition-transform ${
              expanded ? 'rotate-90' : ''
            }`}
          />
          <FolderIcon className="w-3.5 h-3.5 text-ink-muted flex-shrink-0" />
          <span className="text-sm text-ink-primary flex-1 truncate font-medium">
            {node.name}
          </span>
          {someSelected || allSelected ? (
            <span className="text-2xs text-ink-muted flex-shrink-0">
              {selectedCount}/{dirFiles.length}
            </span>
          ) : (
            <span className="text-2xs text-ink-muted flex-shrink-0 opacity-0 group-hover:opacity-100">
              {dirFiles.length}
            </span>
          )}
        </button>
      </div>

      {expanded && node.children && (
        <div role="group">
          {node.children.map((child) =>
            child.type === 'dir' ? (
              <DirRow
                key={child.path}
                node={child}
                selected={selected}
                onToggle={onToggle}
                onSelectMany={onSelectMany}
                onDeselectMany={onDeselectMany}
                depth={depth + 1}
                initialExpandedPath={initialExpandedPath}
              />
            ) : (
              <FileRow
                key={child.path}
                node={child}
                selected={selected.has(child.path)}
                onToggle={onToggle}
                depth={depth + 1}
                showFullPath={false}
              />
            ),
          )}
        </div>
      )}
    </div>
  );
}

interface FileRowProps {
  node: TreeNode;
  selected: boolean;
  onToggle: (path: string) => void;
  depth: number;
  showFullPath: boolean;
}

function FileRow({ node, selected, onToggle, depth, showFullPath }: FileRowProps) {
  return (
    <button
      type="button"
      role="treeitem"
      aria-selected={selected}
      onClick={() => onToggle(node.path)}
      className={`flex items-center w-full px-3 py-1 gap-2 hover:bg-surface-1 text-left group ${
        selected ? 'bg-accent-subtle' : ''
      }`}
      style={{ paddingLeft: `${12 + depth * 14}px` }}
      title={node.path}
    >
      <Checkbox checked={selected} />
      <FileIcon className="w-3.5 h-3.5 text-ink-muted flex-shrink-0" />
      <span
        className={`text-sm flex-1 truncate ${
          selected ? 'text-ink-primary font-medium' : 'text-ink-secondary'
        }`}
      >
        {showFullPath ? node.path : node.name}
      </span>
    </button>
  );
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

function getAllFilesInDir(node: TreeNode): MarkdownFile[] {
  const files: MarkdownFile[] = [];
  if (node.type === 'file' && node.file) return [node.file];
  if (node.children) {
    for (const child of node.children) {
      files.push(...getAllFilesInDir(child));
    }
  }
  return files;
}

// ─── Micro-components ────────────────────────────────────────────────────────

function Checkbox({
  checked,
  indeterminate = false,
}: {
  checked: boolean;
  indeterminate?: boolean;
}) {
  return (
    <span
      className={`
        inline-flex items-center justify-center w-3.5 h-3.5 flex-shrink-0 rounded-sm border transition-colors
        ${checked ? 'bg-accent border-accent' : indeterminate ? 'bg-white border-accent' : 'bg-white border-border'}
      `}
      aria-hidden
    >
      {checked && (
        <svg width="8" height="8" viewBox="0 0 8 8" fill="none">
          <path
            d="M1.5 4L3.5 6L6.5 2"
            stroke="white"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      )}
      {indeterminate && !checked && (
        <span className="block w-2 h-px bg-accent" />
      )}
    </span>
  );
}

function SearchIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 16 16" fill="currentColor">
      <path d="M10.68 11.74a6 6 0 0 1-7.922-8.982 6 6 0 0 1 8.982 7.922l3.04 3.04-.708.708-3.392-3.688ZM11 6.5a4.5 4.5 0 1 1-9 0 4.5 4.5 0 0 1 9 0Z" />
    </svg>
  );
}

function ChevronIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 12 12" fill="currentColor">
      <path
        d="M4.5 2.5L8 6l-3.5 3.5"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
    </svg>
  );
}

function FolderIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 16 16" fill="currentColor">
      <path d="M1.75 1A1.75 1.75 0 0 0 0 2.75v10.5C0 14.216.784 15 1.75 15h12.5A1.75 1.75 0 0 0 16 13.25v-8.5A1.75 1.75 0 0 0 14.25 3H7.5a.25.25 0 0 1-.2-.1l-.9-1.2C6.07 1.26 5.55 1 5 1H1.75Z" />
    </svg>
  );
}

function FileIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 16 16" fill="currentColor">
      <path d="M2 1.75C2 .784 2.784 0 3.75 0h6.586c.464 0 .909.184 1.237.513l2.914 2.914c.329.328.513.773.513 1.237v9.586A1.75 1.75 0 0 1 13.25 16h-9.5A1.75 1.75 0 0 1 2 14.25Zm1.75-.25a.25.25 0 0 0-.25.25v12.5c0 .138.112.25.25.25h9.5a.25.25 0 0 0 .25-.25V6h-2.75A1.75 1.75 0 0 1 8.75 4.25V1.5Zm6.75.914V4.25c0 .138.112.25.25.25h1.836Z" />
    </svg>
  );
}
