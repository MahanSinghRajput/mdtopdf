import type { MarkdownFile } from '@/types';
import { Button } from './ui';

interface ExportBarProps {
  allFiles: MarkdownFile[];
  selectedFiles: MarkdownFile[];
  /** Called when user clicks "Export selected" or "Export all". */
  onExport: (files: MarkdownFile[]) => void;
  /** True while export is running (disables buttons). */
  exporting?: boolean;
  /** Quick-export the current Markdown file (Phase 1 blob detection). */
  currentFile?: MarkdownFile;
}

/**
 * Fixed bottom action bar for triggering PDF exports.
 * Shows context-aware button labels based on selection state.
 */
export function ExportBar({
  allFiles,
  selectedFiles,
  onExport,
  exporting = false,
  currentFile,
}: ExportBarProps) {
  const hasSelection = selectedFiles.length > 0;

  return (
    <div className="flex-shrink-0 border-t border-border bg-surface-0 px-3 py-2.5 flex items-center gap-2">
      {currentFile && !hasSelection && (
        <>
          <Button
            variant="primary"
            size="md"
            className="flex-1"
            onClick={() => onExport([currentFile])}
            loading={exporting}
          >
            Export this file
          </Button>
          {allFiles.length > 1 && (
            <Button
              variant="secondary"
              size="md"
              onClick={() => onExport(allFiles)}
              loading={exporting}
              title={`Export all ${allFiles.length} files`}
            >
              All ({allFiles.length})
            </Button>
          )}
        </>
      )}

      {hasSelection && (
        <Button
          variant="primary"
          size="md"
          className="flex-1"
          onClick={() => onExport(selectedFiles)}
          loading={exporting}
        >
          Export {selectedFiles.length} file{selectedFiles.length !== 1 ? 's' : ''}
        </Button>
      )}

      {!hasSelection && !currentFile && (
        <Button
          variant="primary"
          size="md"
          className="flex-1"
          onClick={() => onExport(allFiles)}
          loading={exporting}
          disabled={allFiles.length === 0}
        >
          Export all ({allFiles.length})
        </Button>
      )}

      {hasSelection && allFiles.length > selectedFiles.length && (
        <Button
          variant="secondary"
          size="md"
          onClick={() => onExport(allFiles)}
          loading={exporting}
          title={`Export all ${allFiles.length} files`}
        >
          All ({allFiles.length})
        </Button>
      )}
    </div>
  );
}
