import type { ParsedGitHubUrl } from '@/types';
import { Button } from './ui';

interface RepoInfoProps {
  // Accept a spread of ParsedGitHubUrl with branch overridden by the resolved value.
  parsed: ParsedGitHubUrl & { branch: string | null };
  onChangeRepo: () => void;
}

/**
 * Compact repository identity strip shown below the header.
 * Displays owner, repo name, branch, optional directory subpath, and clickable repo URL.
 */
export function RepoInfo({ parsed, onChangeRepo }: RepoInfoProps) {
  const repoUrl = `https://github.com/${parsed.owner}/${parsed.repo}`;

  return (
    <div className="px-3 py-2 flex items-center justify-between gap-2 bg-surface-1 border-b border-border-subtle">
      <div className="min-w-0 flex flex-col gap-0.5">
        <div className="flex items-center gap-1.5 min-w-0">
          <a
            href={repoUrl}
            target="_blank"
            rel="noreferrer"
            className="text-sm font-medium text-ink-primary hover:text-accent truncate leading-snug"
            title={repoUrl}
          >
            {parsed.owner}/<strong className="font-semibold">{parsed.repo}</strong>
          </a>
          {parsed.branch && (
            <span className="text-2xs px-1.5 py-px rounded bg-surface-2 text-ink-secondary font-mono flex-shrink-0">
              {parsed.branch}
            </span>
          )}
        </div>

        <a
          href={repoUrl}
          target="_blank"
          rel="noreferrer"
          className="text-2xs text-ink-muted hover:text-accent truncate leading-tight"
        >
          {repoUrl}
          {parsed.dirPath ? `/${parsed.dirPath}` : ''}
        </a>
      </div>

      <Button variant="ghost" size="sm" onClick={onChangeRepo} className="flex-shrink-0">
        Change
      </Button>
    </div>
  );
}
