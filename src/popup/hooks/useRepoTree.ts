import { useState, useEffect, useCallback, useRef } from 'react';
import { fetchRepoInfo, fetchRepoTree, GitHubApiError } from '@/core/github/api';
import { buildFileTree } from '@/core/github/tree';
import type { MarkdownFile, TreeNode } from '@/types';

type TreeState =
  | { status: 'idle' }
  | { status: 'loading'; stage: 'repo-info' | 'tree' }
  | {
      status: 'ready';
      files: MarkdownFile[];
      tree: TreeNode[];
      resolvedBranch: string;
      truncated: boolean;
    }
  | { status: 'error'; message: string; isRateLimit: boolean };

interface UseRepoTreeOptions {
  owner: string;
  repo: string;
  /** If null, the hook fetches the default branch from the GitHub API. */
  branch: string | null;
}

interface UseRepoTreeResult {
  state: TreeState;
  reload: () => void;
}

/**
 * Fetches the Markdown file tree for a GitHub repository.
 *
 * If `branch` is null, first resolves the default branch via the repo API.
 * Automatically aborts in-flight requests on option changes or unmount.
 */
export function useRepoTree({ owner, repo, branch }: UseRepoTreeOptions): UseRepoTreeResult {
  const [state, setState] = useState<TreeState>({ status: 'idle' });
  // A counter to trigger manual reloads without changing owner/repo/branch.
  const [reloadKey, setReloadKey] = useState(0);

  const reload = useCallback(() => setReloadKey((k) => k + 1), []);

  // Keep a ref to the AbortController so we can cancel in-flight requests.
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    // Cancel any previous in-flight fetch.
    abortRef.current?.abort();

    // Do not call GitHub API when no repository is active.
    if (!owner || !repo) {
      setState({ status: 'idle' });
      return;
    }

    const controller = new AbortController();
    abortRef.current = controller;

    async function load() {
      let resolvedBranch = branch;

      // Phase 1: resolve the default branch if not provided.
      if (!resolvedBranch) {
        setState({ status: 'loading', stage: 'repo-info' });
        try {
          const info = await fetchRepoInfo(owner, repo, controller.signal);
          resolvedBranch = info.default_branch;
        } catch (err) {
          if (controller.signal.aborted) return;
          setState({
            status: 'error',
            message: formatError(err),
            isRateLimit: err instanceof GitHubApiError && err.isRateLimit,
          });
          return;
        }
      }

      // Phase 2: fetch the recursive file tree.
      setState({ status: 'loading', stage: 'tree' });
      try {
        const repoTree = await fetchRepoTree(owner, repo, resolvedBranch, controller.signal);

        if (controller.signal.aborted) return;

        const tree = buildFileTree(repoTree.files);
        setState({
          status: 'ready',
          files: repoTree.files,
          tree,
          resolvedBranch,
          truncated: repoTree.truncated,
        });
      } catch (err) {
        if (controller.signal.aborted) return;
        setState({
          status: 'error',
          message: formatError(err),
          isRateLimit: err instanceof GitHubApiError && err.isRateLimit,
        });
      }
    }

    load();

    return () => {
      controller.abort();
    };
  }, [owner, repo, branch, reloadKey]);

  return { state, reload };
}

function formatError(err: unknown): string {
  if (err instanceof GitHubApiError) return err.message;
  if (err instanceof Error) return err.message;
  return 'An unexpected error occurred.';
}
