import { useState, useEffect } from 'react';
import { parseGitHubUrl, isGitHubUrl } from '@/core/github/parser';
import type { ParsedGitHubUrl, GetActiveTabUrlResponse } from '@/types';

type TabContext =
  | { state: 'loading' }
  | { state: 'github'; parsed: ParsedGitHubUrl }
  | { state: 'outside-github'; url: string | null };

/**
 * Asks the service worker for the active tab URL, then parses it.
 * Returns a discriminated union describing whether we're on a GitHub page.
 */
export function useActiveTabContext(): TabContext {
  const [context, setContext] = useState<TabContext>({ state: 'loading' });

  useEffect(() => {
    chrome.runtime
      .sendMessage({ type: 'GET_ACTIVE_TAB_URL' })
      .then((response: GetActiveTabUrlResponse) => {
        const url = response?.url ?? null;

        if (!url || !isGitHubUrl(url)) {
          setContext({ state: 'outside-github', url });
          return;
        }

        const parsed = parseGitHubUrl(url);
        if (parsed.valid) {
          setContext({ state: 'github', parsed });
        } else {
          // On github.com but not a recognizable repo URL (e.g., github.com/login).
          setContext({ state: 'outside-github', url });
        }
      })
      .catch(() => {
        setContext({ state: 'outside-github', url: null });
      });
  }, []);

  return context;
}
