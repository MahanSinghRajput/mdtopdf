import { useState, useId } from 'react';
import { parseGitHubUrl } from '@/core/github/parser';
import type { ParsedGitHubUrl } from '@/types';
import { Button, Input } from './ui';

interface RepoInputProps {
  /** Called when the user successfully submits a valid GitHub repo URL. */
  onRepoDetected: (parsed: ParsedGitHubUrl) => void;
  /** Pre-fills the input, e.g. when the active tab URL was not a full repo URL. */
  initialUrl?: string;
}

/**
 * Shown when no repository is detected from the active tab.
 * Accepts freeform input, validates it inline, and emits a parsed result.
 */
export function RepoInput({ onRepoDetected, initialUrl = '' }: RepoInputProps) {
  const [value, setValue] = useState(initialUrl);
  const [error, setError] = useState<string | null>(null);
  const inputId = useId();

  function handleChange(e: React.ChangeEvent<HTMLInputElement>) {
    setValue(e.target.value);
    // Clear error while the user is editing.
    if (error) setError(null);
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();

    const trimmed = value.trim();
    if (!trimmed) {
      setError('Enter a GitHub repository URL.');
      return;
    }

    const result = parseGitHubUrl(trimmed);

    if (!result.valid) {
      setError(result.reason);
      return;
    }

    if (result.pageType === 'unknown') {
      setError('URL looks like a GitHub page but not a repository. Try github.com/owner/repo.');
      return;
    }

    setError(null);
    onRepoDetected(result);
  }

  return (
    <div className="p-3 flex flex-col gap-3">
      <div>
        <p className="text-sm font-medium text-ink-primary mb-0.5">Open a repository</p>
        <p className="text-xs text-ink-secondary">
          Navigate to a GitHub repository in your browser, or paste a URL below.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="flex flex-col gap-2">
        <Input
          id={inputId}
          type="text"
          inputMode="url"
          placeholder="https://github.com/owner/repo"
          value={value}
          onChange={handleChange}
          error={error ?? undefined}
          autoFocus
          spellCheck={false}
          autoComplete="off"
        />
        <Button type="submit" variant="primary" size="md">
          Open repository
        </Button>
      </form>

      <div className="text-xs text-ink-muted space-y-0.5">
        <p className="font-medium text-ink-secondary">Examples</p>
        <ExampleLink url="https://github.com/sindresorhus/awesome" onSelect={setValue} />
        <ExampleLink url="https://github.com/facebook/react" onSelect={setValue} />
      </div>
    </div>
  );
}

function ExampleLink({ url, onSelect }: { url: string; onSelect: (v: string) => void }) {
  return (
    <button
      type="button"
      onClick={() => onSelect(url)}
      className="block text-accent hover:underline truncate w-full text-left"
    >
      {url}
    </button>
  );
}
