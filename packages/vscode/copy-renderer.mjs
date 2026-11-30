import { copyFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(fileURLToPath(import.meta.url));
const rendererDist = join(root, 'node_modules', '@boardy', 'renderer', 'dist');
const mediaDir = join(root, 'media');

/** Copies the built @boardy/renderer IIFE bundle and stylesheet into media/ (gitignored). */
export function copyRendererAssets() {
  mkdirSync(mediaDir, { recursive: true });
  for (const name of ['boardy-renderer.iife.js', 'boardy-renderer.css']) {
    copyFileSync(join(rendererDist, name), join(mediaDir, name));
  }
}
