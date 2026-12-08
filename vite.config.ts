import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'path';
import { readdirSync, readFileSync, writeFileSync, rmSync } from 'fs';

// Vite preserves the directory structure of HTML entry points relative to
// the project root. Since our HTML entries live at src/*.html, Vite emits
// dist/src/*.html with "../" relative URLs. We move every emitted HTML file
// to dist/*.html, rewrite "../" -> "./", and remove dist/src/.
function chromeExtensionHtml(): Plugin {
  return {
    name: 'chrome-extension-html',
    writeBundle(options) {
      const outDir = options.dir ?? resolve(__dirname, 'dist');
      const srcOutDir = resolve(outDir, 'src');

      try {
        const entries = readdirSync(srcOutDir);
        for (const entry of entries) {
          if (!entry.endsWith('.html')) continue;
          const html = readFileSync(resolve(srcOutDir, entry), 'utf-8').replace(
            /(src|href)="\.\.\//g,
            '$1="./',
          );
          writeFileSync(resolve(outDir, entry), html, 'utf-8');
        }
      } finally {
        rmSync(srcOutDir, { recursive: true, force: true });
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
        offscreen: resolve(__dirname, 'src/offscreen.html'),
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
