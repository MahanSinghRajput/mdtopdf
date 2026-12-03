import type { ParsedGitHubUrl } from '@/types';

interface HeaderProps {
  repoContext: ParsedGitHubUrl | null;
  onSettingsClick: () => void;
}

/**
 * Persistent top bar: logo, name, optional repo context, settings trigger.
 * Kept minimal — this is a tool, not a landing page.
 */
export function Header({ repoContext, onSettingsClick }: HeaderProps) {
  return (
    <header className="flex items-center justify-between px-3 py-2.5 border-b border-border bg-surface-0">
      <div className="flex items-center gap-2 min-w-0">
        {/* Simple monogram mark — no decorative icons. */}
        <div
          className="flex-shrink-0 w-6 h-6 rounded bg-accent flex items-center justify-center"
          aria-hidden
        >
          <span className="text-white font-semibold text-xs leading-none">M</span>
        </div>

        <div className="min-w-0">
          <span className="font-semibold text-sm text-ink-primary leading-tight block">
            GitHub Markdown PDF
          </span>
          {repoContext && (
            <span className="text-xs text-ink-muted truncate block leading-tight mt-px">
              {repoContext.owner}/{repoContext.repo}
              {repoContext.branch ? (
                <> · <span className="font-mono">{repoContext.branch}</span></>
              ) : null}
            </span>
          )}
        </div>
      </div>

      <button
        onClick={onSettingsClick}
        className="flex-shrink-0 w-7 h-7 flex items-center justify-center rounded text-ink-muted hover:text-ink-primary hover:bg-surface-2 transition-colors"
        aria-label="Settings"
      >
        {/* Gear icon — inline SVG so no external asset dependency. */}
        <svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor" aria-hidden>
          <path d="M8 4a4 4 0 1 0 0 8A4 4 0 0 0 8 4Zm-5.657-.343a7 7 0 1 1 11.314 0L14 4l-.343.657a7 7 0 0 1 0 6.686L14 12l.657.343a7 7 0 1 1-11.314 0L3 12l.343-.657a7 7 0 0 1 0-6.686L3 4l-.657-.343Z" />
          <path d="M8 6.5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3Z" />
        </svg>
      </button>
    </header>
  );
}
