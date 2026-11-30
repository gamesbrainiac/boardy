import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

// ESM library build: dist/index.js with Lit and @boardy/core kept external.
export default defineConfig({
  root: fileURLToPath(new URL('.', import.meta.url)),
  build: {
    outDir: 'dist',
    lib: {
      entry: 'src/index.ts',
      formats: ['es'],
      fileName: () => 'index.js',
    },
    rollupOptions: {
      external: ['lit', /^lit\//, '@boardy/core'],
    },
  },
});
