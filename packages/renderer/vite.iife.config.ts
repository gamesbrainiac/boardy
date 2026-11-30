import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

// IIFE bundle: dist/boardy-renderer.iife.js plus dist/boardy-renderer.css.
// Runs after the ESM build, so it must not empty dist/.
export default defineConfig({
  root: fileURLToPath(new URL('.', import.meta.url)),
  build: {
    outDir: 'dist',
    emptyOutDir: false,
    cssCodeSplit: false,
    lib: {
      entry: 'src/iife.ts',
      name: 'BoardyRenderer',
      formats: ['iife'],
      fileName: 'boardy-renderer',
    },
  },
});
