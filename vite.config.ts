import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'path';
import { readFileSync, writeFileSync, rmSync } from 'fs';

// Vite preserves the directory structure of HTML entry points relative to
// the project root. Since our HTML lives at src/popup.html, Vite emits
// dist/src/popup.html with "../" relative URLs. We move it to dist/popup.html,
// rewrite "../" -> "./" for the extension root, and remove dist/src/.
function chromeExtensionHtml(): Plugin {
  return {
    name: 'chrome-extension-html',
    writeBundle(options) {
      const outDir = options.dir ?? resolve(__dirname, 'dist');
      const srcHtmlPath = resolve(outDir, 'src/popup.html');
      const destHtmlPath = resolve(outDir, 'popup.html');

      const html = readFileSync(srcHtmlPath, 'utf-8').replace(
        /(src|href)="\.\.\//g,
        '$1="./',
      );
      writeFileSync(destHtmlPath, html, 'utf-8');
      rmSync(resolve(outDir, 'src'), { recursive: true, force: true });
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
