import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';

const here = (p: string) => fileURLToPath(new URL(p, import.meta.url));
const distDir = here('../dist/');
const corpusDir = here('../../core/corpus/');

// Strict CSP, identical to what the VS Code, JetBrains and `boardy view` hosts apply.
export const STRICT_CSP =
  "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; base-uri 'none'; form-action 'none'";

// Serves the built IIFE + CSS from dist/ and fixture boards from the core corpus.
function harnessServer(): Plugin {
  return {
    name: 'boardy-harness',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        res.setHeader('Content-Security-Policy', STRICT_CSP);
        const path = (req.url ?? '').split('?')[0] ?? '';
        let file: string | undefined;
        let type = 'text/plain';
        if (path === '/boardy-renderer.iife.js') {
          file = `${distDir}boardy-renderer.iife.js`;
          type = 'text/javascript';
        } else if (path === '/boardy-renderer.css') {
          file = `${distDir}boardy-renderer.css`;
          type = 'text/css';
        } else {
          const m = /^\/fixtures\/([a-z0-9-]+)\.board\.md$/.exec(path);
          if (m) file = `${corpusDir}${m[1]}.board.md`;
        }
        if (!file) return next();
        try {
          res.setHeader('Content-Type', `${type}; charset=utf-8`);
          res.end(await readFile(file));
        } catch {
          res.statusCode = 404;
          res.end('not found');
        }
      });
    },
  };
}

export default defineConfig({
  root: here('.'),
  plugins: [harnessServer()],
  server: { port: 4173, strictPort: true, hmr: false },
});
