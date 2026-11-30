import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { basename, resolve } from 'node:path';
import { resolveBoardPath } from '../discovery.js';
import { usageError } from '../errors.js';

export const DEFAULT_PORT = 4387;
const HOST = '127.0.0.1';

export interface ViewOptions {
  file?: string | undefined;
  port?: number | undefined;
  open: boolean;
  env: Readonly<Record<string, string | undefined>>;
  cwd: string;
  /** Directory holding boardy-renderer.iife.js and boardy-renderer.css. */
  assetsDir: string;
  /** Called with the page URL once listening; defaults to the platform browser opener. */
  opener?: ((url: string) => void) | undefined;
}

export interface ViewServer {
  url: string;
  server: Server;
  close(): Promise<void>;
}

/**
 * Where the renderer bundle lives at runtime. tsup copies `@boardy/renderer/dist` into
 * `dist/assets` next to the bundled CLI, so the CLI never resolves the renderer package
 * path at runtime. Resolved relative to this module, which is the bundled `boardy.js`.
 */
export function defaultAssetsDir(): string {
  return new URL('./assets/', import.meta.url).pathname;
}

/** Strict CSP: only the nonce'd bootstrap script and same-origin bundle may run. */
export function buildCsp(nonce: string): string {
  return [
    "default-src 'none'",
    `script-src 'self' 'nonce-${nonce}'`,
    "style-src 'self'",
    "img-src 'self' data:",
    "connect-src 'self'",
    "base-uri 'none'",
    "form-action 'none'",
  ].join('; ');
}

const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** JSON safe inside a <script> element: no `</script>` or `<!--` breakouts. */
const safeJson = (v: unknown) =>
  JSON.stringify(v)
    .replace(/</g, '\\u003c')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');

function renderPage(nonce: string, title: string, source: string): string {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)} - Boardy</title>
<link rel="stylesheet" href="/boardy-renderer.css">
</head>
<body>
<boardy-board id="board"></boardy-board>
<script src="/boardy-renderer.iife.js"></script>
<script nonce="${nonce}">document.getElementById('board').source = ${safeJson(source)};</script>
</body>
</html>
`;
}

function listen(server: Server, port: number): Promise<void> {
  return new Promise((resolveListen, reject) => {
    const onError = (err: Error) => reject(err);
    server.once('error', onError);
    server.listen(port, HOST, () => {
      server.off('error', onError);
      resolveListen();
    });
  });
}

/** Validates the file and starts the loopback preview server. */
export async function startViewServer(opts: ViewOptions): Promise<ViewServer> {
  const path = resolveBoardPath({ file: opts.file, env: opts.env, cwd: opts.cwd });
  if (!existsSync(path) || !statSync(path).isFile()) {
    throw usageError(`board file not found: ${path}`);
  }
  const js = readFileSync(resolve(opts.assetsDir, 'boardy-renderer.iife.js'));
  const css = readFileSync(resolve(opts.assetsDir, 'boardy-renderer.css'));
  const title = basename(path);

  const server = createServer((req, res) => {
    // Exact-path routing only: nothing is ever resolved from the filesystem by URL.
    const url = req.url ?? '';
    const send = (status: number, type: string, body: string | Buffer, csp?: string) => {
      res.writeHead(status, {
        'Content-Type': `${type}; charset=utf-8`,
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
        ...(csp ? { 'Content-Security-Policy': csp } : {}),
      });
      res.end(body);
    };
    if (req.method !== 'GET' && req.method !== 'HEAD') return send(404, 'text/plain', 'not found');
    if (url === '/') {
      const nonce = randomBytes(16).toString('base64');
      let source = '';
      try {
        source = readFileSync(path, 'utf8');
      } catch {
        // Deleted while serving: render empty; live-update handling arrives with SSE.
      }
      return send(200, 'text/html', renderPage(nonce, title, source), buildCsp(nonce));
    }
    if (url === '/boardy-renderer.iife.js') return send(200, 'text/javascript', js);
    if (url === '/boardy-renderer.css') return send(200, 'text/css', css);
    return send(404, 'text/plain', 'not found');
  });

  try {
    await listen(server, opts.port ?? DEFAULT_PORT);
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== 'EADDRINUSE') throw err;
    if (opts.port !== undefined) throw usageError(`port ${opts.port} is already in use`);
    await listen(server, 0);
  }
  const url = `http://${HOST}:${(server.address() as AddressInfo).port}/`;
  if (opts.open) (opts.opener ?? openBrowser)(url);
  return {
    url,
    server,
    close: () =>
      new Promise((done) => {
        server.close(() => done());
        server.closeAllConnections();
      }),
  };
}

/** Best-effort default-browser launch; failures are ignored (the URL is printed anyway). */
export function openBrowser(url: string): void {
  const [cmd, args] =
    process.platform === 'darwin'
      ? ['open', [url]]
      : process.platform === 'win32'
        ? ['cmd', ['/c', 'start', '', url]]
        : ['xdg-open', [url]];
  try {
    const child = spawn(cmd as string, args as string[], { stdio: 'ignore', detached: true });
    child.on('error', () => {});
    child.unref();
  } catch {
    // ignore
  }
}
