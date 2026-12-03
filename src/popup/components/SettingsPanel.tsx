import React from 'react';
import type { PdfSettings, PdfPageSize, PdfOrientation, PdfTheme, CodeTheme } from '@/types';
import { Button } from './ui';

interface SettingsPanelProps {
  settings: PdfSettings;
  onChange: (updated: PdfSettings) => void;
  onClose: () => void;
}

/**
 * Inline settings panel — not a modal overlay. Slides into the popup body.
 * Uses native select elements: they are accessible, familiar, and compact.
 */
export function SettingsPanel({ settings, onChange, onClose }: SettingsPanelProps) {
  function set<K extends keyof PdfSettings>(key: K, value: PdfSettings[K]) {
    onChange({ ...settings, [key]: value });
  }

  return (
    <div className="flex flex-col h-full">
      <div className="flex items-center justify-between px-3 py-2 border-b border-border">
        <span className="text-sm font-semibold text-ink-primary">Settings</span>
        <Button variant="ghost" size="sm" onClick={onClose}>
          Done
        </Button>
      </div>

      <div className="flex-1 overflow-y-auto px-3 py-3 space-y-4">
        <Section title="Page">
          <Field label="Size">
            <Select
              value={settings.pageSize}
              onChange={(v) => set('pageSize', v as PdfPageSize)}
              options={[
                { value: 'A4', label: 'A4 (210 × 297 mm)' },
                { value: 'Letter', label: 'Letter (8.5 × 11 in)' },
              ]}
            />
          </Field>
          <Field label="Orientation">
            <Select
              value={settings.orientation}
              onChange={(v) => set('orientation', v as PdfOrientation)}
              options={[
                { value: 'portrait', label: 'Portrait' },
                { value: 'landscape', label: 'Landscape' },
              ]}
            />
          </Field>
        </Section>

        <Section title="Appearance">
          <Field label="Theme">
            <Select
              value={settings.theme}
              onChange={(v) => set('theme', v as PdfTheme)}
              options={[
                { value: 'light', label: 'Light' },
                { value: 'dark', label: 'Dark' },
              ]}
            />
          </Field>
          <Field label="Code style">
            <Select
              value={settings.codeTheme}
              onChange={(v) => set('codeTheme', v as CodeTheme)}
              options={[
                { value: 'github', label: 'GitHub' },
                { value: 'monokai', label: 'Monokai' },
                { value: 'dracula', label: 'Dracula' },
              ]}
            />
          </Field>
        </Section>

        <Section title="Output">
          <Field label="Filename">
            <Select
              value={settings.filenameFormat}
              onChange={(v) => set('filenameFormat', v as PdfSettings['filenameFormat'])}
              options={[
                { value: 'repo-path', label: 'repo_file-path.pdf' },
                { value: 'path-only', label: 'file-path.pdf' },
              ]}
            />
          </Field>
          <Field label="Table of contents">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={settings.includeTableOfContents}
                onChange={(e) => set('includeTableOfContents', e.target.checked)}
                className="rounded border-border accent-accent w-3.5 h-3.5"
              />
              <span className="text-sm text-ink-secondary">Include TOC</span>
            </label>
          </Field>
        </Section>
      </div>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="text-xs font-semibold text-ink-muted uppercase tracking-wide mb-2">
        {title}
      </p>
      <div className="space-y-2.5">{children}</div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-sm text-ink-secondary flex-shrink-0">{label}</span>
      <div className="flex-1 max-w-[160px]">{children}</div>
    </div>
  );
}

function Select({
  value,
  onChange,
  options,
}: {
  value: string;
  onChange: (v: string) => void;
  options: { value: string; label: string }[];
}) {
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="w-full text-sm border border-border rounded bg-white text-ink-primary px-2 py-1 focus:outline-none focus:ring-2 focus:ring-accent/40 focus:border-accent"
    >
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
}
