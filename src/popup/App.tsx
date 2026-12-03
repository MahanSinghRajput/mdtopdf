import { useState } from 'react';
import { useActiveTabContext } from './hooks/useActiveTabContext';
import { useSettings } from './hooks/useSettings';
import { useRepoTree } from './hooks/useRepoTree';
import { useSelection } from './hooks/useSelection';
import { Header } from './components/Header';
import { RepoInput } from './components/RepoInput';
import { RepoInfo } from './components/RepoInfo';
import { SettingsPanel } from './components/SettingsPanel';
import { FileExplorer } from './components/FileExplorer';
import { ExportBar } from './components/ExportBar';
import { Banner } from './components/Banner';
import { LoadingState, ErrorState } from './components/States';
import { MarkdownPreview } from './components/MarkdownPreview';
import type { ParsedGitHubUrl, MarkdownFile } from '@/types';

type View = 'main' | 'settings';

export function App() {
  const tabContext = useActiveTabContext();
  const { settings, updateSettings } = useSettings();
  const [view, setView] = useState<View>('main');
  const [manualRepo, setManualRepo] = useState<ParsedGitHubUrl | null>(null);
  const [showRepoInput, setShowRepoInput] = useState(false);

  const detectedRepo = tabContext.state === 'github' ? tabContext.parsed : null;
  const activeRepo = manualRepo ?? detectedRepo;

  // Only fetch if we have a valid repo context.
  const treeEnabled = activeRepo !== null;
  const { state: treeState, reload } = useRepoTree({
    owner: activeRepo?.owner ?? '',
    repo: activeRepo?.repo ?? '',
    branch: activeRepo?.branch ?? null,
  });

  const selection = useSelection();

  // Resolve the branch we're actually on (may be fetched from API).
  const resolvedBranch =
    treeState.status === 'ready'
      ? treeState.resolvedBranch
      : (activeRepo?.branch ?? null);

  // If the user is on a Markdown blob, offer it as a quick-export target.
  const currentFile: MarkdownFile | undefined =
    activeRepo?.pageType === 'blob' &&
    activeRepo.filePath &&
    /\.(md|markdown)$/i.test(activeRepo.filePath)
      ? { path: activeRepo.filePath, sha: '', size: 0 }
      : undefined;

  function handleRepoDetected(parsed: ParsedGitHubUrl) {
    setManualRepo(parsed);
    setShowRepoInput(false);
    selection.clearAll();
  }

  function handleChangeRepo() {
    setManualRepo(null);
    setShowRepoInput(true);
    selection.clearAll();
  }

  // Placeholder until Phase 5 (PDF generation).
  function handleExport(files: MarkdownFile[]) {
    console.log(
      '[Phase 5 stub] Export requested for:',
      files.map((f) => f.path),
    );
    alert(
      `PDF export coming in Phase 5.\n\nFiles queued:\n${files.map((f) => f.path).join('\n')}`,
    );
  }

  if (view === 'settings') {
    return (
      <div className="flex flex-col h-full">
        <Header
          repoContext={activeRepo}
          onSettingsClick={() => setView('main')}
        />
        <SettingsPanel
          settings={settings}
          onChange={updateSettings}
          onClose={() => setView('main')}
        />
      </div>
    );
  }

  // ── Loading active tab ────────────────────────────────────────────────────
  if (tabContext.state === 'loading') {
    return (
      <div className="flex flex-col h-full">
        <Header repoContext={null} onSettingsClick={() => setView('settings')} />
        <LoadingState message="Detecting page…" />
      </div>
    );
  }

  // ── No repo detected / user clicked "Change" / outside GitHub ────────────
  if (!activeRepo || showRepoInput) {
    return (
      <div className="flex flex-col h-full">
        <Header repoContext={null} onSettingsClick={() => setView('settings')} />
        <RepoInput
          onRepoDetected={handleRepoDetected}
          initialUrl={
            tabContext.state === 'outside-github' ? (tabContext.url ?? '') : ''
          }
        />
      </div>
    );
  }

  // ── Repo is known — show explorer ─────────────────────────────────────────
  const selectedFiles =
    treeState.status === 'ready'
      ? treeState.files.filter((f) => selection.selected.has(f.path))
      : [];

  const allFiles = treeState.status === 'ready' ? treeState.files : [];

  return (
    <div className="flex flex-col h-full">
      <Header
        repoContext={activeRepo}
        onSettingsClick={() => setView('settings')}
      />
      <RepoInfo
        parsed={{ ...activeRepo, branch: resolvedBranch }}
        onChangeRepo={handleChangeRepo}
      />

      {/* Truncation warning */}
      {treeState.status === 'ready' && treeState.truncated && (
        <Banner
          type="warning"
          message="Large repository — file list may be incomplete"
          detail="This repo exceeds the GitHub API's tree limit. Some directories may be missing."
        />
      )}

      {/* Loading states */}
      {!treeEnabled && null}
      {treeState.status === 'loading' && (
        <LoadingState
          message={
            treeState.stage === 'repo-info'
              ? 'Fetching repository info…'
              : 'Loading file tree…'
          }
        />
      )}

      {/* Error */}
      {treeState.status === 'error' && (
        <div className="flex-1 overflow-y-auto">
          {treeState.isRateLimit && (
            <Banner
              type="warning"
              message="GitHub API rate limit reached"
              detail="Unauthenticated requests are limited to 60/hour. Wait or add a token in a future version."
            />
          )}
          <ErrorState
            title="Could not load repository"
            detail={treeState.message}
            onRetry={reload}
          />
        </div>
      )}

      {/* File explorer */}
      {treeState.status === 'ready' && (
        <>
          {treeState.files.length === 0 ? (
            <div className="flex-1 flex items-center justify-center">
              <div className="text-center px-4 py-8">
                <p className="text-sm font-medium text-ink-secondary">No Markdown files found</p>
                <p className="text-xs text-ink-muted mt-1">
                  This repository has no .md or .markdown files on{' '}
                  <span className="font-mono">{treeState.resolvedBranch}</span>.
                </p>
              </div>
            </div>
          ) : (
            <div className="flex flex-col flex-1 min-h-0">
              <FileExplorer
                tree={treeState.tree}
                allFiles={treeState.files}
                selected={selection.selected}
                onToggle={selection.toggle}
                onSelectAll={selection.selectAll}
                onClearAll={selection.clearAll}
              />
            </div>
          )}

          <ExportBar
            allFiles={allFiles}
            selectedFiles={selectedFiles}
            onExport={handleExport}
            currentFile={currentFile}
          />

          {/* Markdown preview — only shown when on a specific blob page */}
          {currentFile && activeRepo.branch && (
            <MarkdownPreview
              owner={activeRepo.owner}
              repo={activeRepo.repo}
              branch={treeState.resolvedBranch}
              filePath={currentFile.path}
            />
          )}
        </>
      )}
    </div>
  );
}
