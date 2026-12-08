import { useState, useCallback } from 'react';
import type { MarkdownFile } from '@/types';

interface UseSelectionResult {
  selected: Set<string>;
  toggle: (path: string) => void;
  selectMany: (paths: string[]) => void;
  deselectMany: (paths: string[]) => void;
  selectAll: (files: MarkdownFile[]) => void;
  clearAll: () => void;
  isSelected: (path: string) => boolean;
  count: number;
}

/**
 * Manages the set of selected Markdown file paths.
 * Selection is tracked by file path (repo-root-relative).
 */
export function useSelection(): UseSelectionResult {
  const [selected, setSelected] = useState<Set<string>>(new Set());

  const toggle = useCallback((path: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(path)) {
        next.delete(path);
      } else {
        next.add(path);
      }
      return next;
    });
  }, []);

  const selectMany = useCallback((paths: string[]) => {
    setSelected((prev) => {
      const next = new Set(prev);
      for (const path of paths) next.add(path);
      return next;
    });
  }, []);

  const deselectMany = useCallback((paths: string[]) => {
    setSelected((prev) => {
      const next = new Set(prev);
      for (const path of paths) next.delete(path);
      return next;
    });
  }, []);

  const selectAll = useCallback((files: MarkdownFile[]) => {
    setSelected(new Set(files.map((f) => f.path)));
  }, []);

  const clearAll = useCallback(() => {
    setSelected(new Set());
  }, []);

  const isSelected = useCallback(
    (path: string) => selected.has(path),
    [selected],
  );

  return {
    selected,
    toggle,
    selectMany,
    deselectMany,
    selectAll,
    clearAll,
    isSelected,
    count: selected.size,
  };
}
