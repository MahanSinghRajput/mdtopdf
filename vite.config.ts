import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'path';
import { copyFileSync, mkdirSync } from 'fs';

// Vite preserves the directory structure of HTML entry points relative to
// the project root. Since our HTML lives at src/popup.html, the output is
// dist/src/popup.html — but Chrome extension manifests expect dist/popup.html.
// This hook copies the file to the flat location after the bundle is written.
function chromeExtensionHtml(): Plugin {
  return {
    name: 'chrome-extension-html',
    writeBundle(options) {
      const outDir = options.dir ?? 'dist';
      try {
        // Copy src/popup.html → dist/popup.html
        copyFileSync(
          resolve(__dirname, outDir, 'src/popup.html'),
          resolve(__dirname, outDir, 'popup.html'),
        );
      } catch {
        // If the source doesn't exist the build already failed; ignore here.
      }
    },
  };
}

export default defineConfig({
  plugins: [react(), chromeExtensionHtml()],
  resolve: {
    alias: { '@': resolve(__dirname, 'src') },
  },
  base: './',
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    target: 'chrome120',
    sourcemap: false,
    minify: false,
    rollupOptions: {
      input: {
        popup: resolve(__dirname, 'src/popup.html'),
        background: resolve(__dirname, 'src/background/service-worker.ts'),
      },
      output: {
        manualChunks: undefined,
        entryFileNames: '[name].js',
        chunkFileNames: 'chunks/[name]-[hash].js',
        assetFileNames: 'assets/[name][extname]',
      },
    },
  },
});
