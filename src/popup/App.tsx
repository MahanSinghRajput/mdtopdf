import { useState } from 'react';
import { useActiveTabContext } from './hooks/useActiveTabContext';
import { useSettings } from './hooks/useSettings';
import { useRepoTree } from './hooks/useRepoTree';
import { useSelection } from './hooks/useSelection';
import { usePdfExport } from './hooks/usePdfExport';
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

  // Fetch tree only when an active repository is selected and not editing URL.
  const shouldLoadTree = activeRepo !== null && !showRepoInput;
  const { state: treeState, reload } = useRepoTree({
    owner: shouldLoadTree ? activeRepo.owner : '',
    repo: shouldLoadTree ? activeRepo.repo : '',
    branch: shouldLoadTree ? activeRepo.branch : null,
  });

  const selection = useSelection();
  const pdfExport = usePdfExport();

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

  // Auto-expand the folder containing the active file or directory URL.
  const initialExpandedPath =
    activeRepo?.dirPath ??
    (activeRepo?.filePath && activeRepo.filePath.includes('/')
      ? activeRepo.filePath.slice(0, activeRepo.filePath.lastIndexOf('/'))
      : null);

  function handleRepoDetected(parsed: ParsedGitHubUrl) {
    setManualRepo(parsed);
    setShowRepoInput(false);
    selection.clearAll();
    pdfExport.resetFeedback();
  }

  function handleChangeRepo() {
    setManualRepo(null);
    setShowRepoInput(true);
    selection.clearAll();
    pdfExport.resetFeedback();
  }

  async function handleExport(files: MarkdownFile[]) {
    if (!activeRepo || !resolvedBranch || files.length === 0) return;
    await pdfExport.exportFiles(
      activeRepo.owner,
      activeRepo.repo,
      resolvedBranch,
      files,
      settings,
    );
  }

  const headerContext = activeRepo
    ? { ...activeRepo, branch: resolvedBranch }
    : null;

  if (view === 'settings') {
    return (
      <div className="flex flex-col h-full">
        <Header
          repoContext={headerContext}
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
          initialUrl=""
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
        repoContext={headerContext}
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
              detail="Unauthenticated requests are limited to 60/hour. Wait for the window to reset before retrying."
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
                onSelectMany={selection.selectMany}
                onDeselectMany={selection.deselectMany}
                onSelectAll={selection.selectAll}
                onClearAll={selection.clearAll}
                initialExpandedPath={initialExpandedPath}
              />
            </div>
          )}

          {pdfExport.feedback.status === 'exporting' && (
            <Banner
              type="info"
              message={`Generating PDF (${pdfExport.feedback.completed + 1}/${pdfExport.feedback.total})…`}
              detail={pdfExport.feedback.currentFile}
            />
          )}

          {pdfExport.feedback.status === 'done' && (
            <Banner
              type={pdfExport.feedback.failedCount > 0 ? 'warning' : 'success'}
              message={
                pdfExport.feedback.exportedCount === 1
                  ? `Downloaded ${pdfExport.feedback.lastFilename} (${pdfExport.feedback.lastPageCount} page${pdfExport.feedback.lastPageCount === 1 ? '' : 's'})`
                  : `Downloaded ${pdfExport.feedback.exportedCount} PDF${pdfExport.feedback.exportedCount === 1 ? '' : 's'}${pdfExport.feedback.failedCount > 0 ? `, ${pdfExport.feedback.failedCount} failed` : ''}`
              }
              detail={
                pdfExport.feedback.failedCount > 0
                  ? pdfExport.feedback.failedMessages[0]
                  : pdfExport.feedback.imageWarnings.length > 0
                    ? `${pdfExport.feedback.imageWarnings.length} image warning${pdfExport.feedback.imageWarnings.length === 1 ? '' : 's'} (fallback used)`
                    : undefined
              }
              onDismiss={pdfExport.resetFeedback}
            />
          )}

          {pdfExport.feedback.status === 'error' && (
            <Banner
              type="error"
              message="PDF export failed"
              detail={pdfExport.feedback.message}
              onDismiss={pdfExport.resetFeedback}
            />
          )}

          <ExportBar
            allFiles={allFiles}
            selectedFiles={selectedFiles}
            onExport={handleExport}
            exporting={pdfExport.isExporting}
            currentFile={currentFile}
          />

          {/* Markdown preview — only shown when on a specific blob page */}
          {currentFile && activeRepo.branch && (
            <MarkdownPreview
              owner={activeRepo.owner}
              repo={activeRepo.repo}
              branch={treeState.resolvedBranch}
              filePath={currentFile.path}
              settings={settings}
            />
          )}
        </>
      )}
    </div>
  );
}
