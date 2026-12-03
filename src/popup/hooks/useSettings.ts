import { useState, useEffect, useCallback } from 'react';
import { DEFAULT_PDF_SETTINGS } from '@/types';
import type { PdfSettings } from '@/types';

const STORAGE_KEY = 'pdfSettings';

/**
 * Load and persist PDF settings in chrome.storage.sync.
 * Falls back to defaults if no saved settings exist.
 */
export function useSettings() {
  const [settings, setSettings] = useState<PdfSettings>(DEFAULT_PDF_SETTINGS);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    chrome.storage.sync
      .get(STORAGE_KEY)
      .then((result) => {
        if (result[STORAGE_KEY]) {
          // Merge with defaults so new settings added in future versions
          // don't require a migration step.
          setSettings({ ...DEFAULT_PDF_SETTINGS, ...result[STORAGE_KEY] });
        }
      })
      .catch(console.error)
      .finally(() => setLoaded(true));
  }, []);

  const updateSettings = useCallback((updated: PdfSettings) => {
    setSettings(updated);
    chrome.storage.sync.set({ [STORAGE_KEY]: updated }).catch(console.error);
  }, []);

  return { settings, updateSettings, loaded };
}
