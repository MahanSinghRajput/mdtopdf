import type { ParsedGitHubUrl } from '@/types';
import { Button } from './ui';

interface RepoInfoProps {
  // Accept a spread of ParsedGitHubUrl with branch overridden by the resolved value.
  parsed: ParsedGitHubUrl & { branch: string | null };
  onChangeRepo: () => void;
}

/**
 * Compact repository identity strip shown below the header.
 * Branch shown here may be the API-resolved default, not the parsed URL branch.
 */
export function RepoInfo({ parsed, onChangeRepo }: RepoInfoProps) {
  const repoUrl = `https://github.com/${parsed.owner}/${parsed.repo}`;

  return (
    <div className="px-3 py-2 flex items-center justify-between gap-2 bg-surface-1 border-b border-border-subtle">
      <div className="min-w-0 flex flex-col">
        <a
          href={repoUrl}
          target="_blank"
          rel="noreferrer"
          className="text-sm font-medium text-ink-primary hover:text-accent truncate leading-snug"
        >
          {parsed.owner}/<strong className="font-semibold">{parsed.repo}</strong>
        </a>
        {parsed.branch && (
          <span className="text-xs text-ink-muted font-mono leading-tight mt-px">
            {parsed.branch}
          </span>
        )}
      </div>

      <Button variant="ghost" size="sm" onClick={onChangeRepo} className="flex-shrink-0">
        Change
      </Button>
    </div>
  );
}
