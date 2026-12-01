import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { basename, isAbsolute, relative, resolve } from 'node:path';
import { resolveBoardPath } from '../discovery.js';
import { usageError } from '../errors.js';
import { type FileState, watchFile } from './live-file.js';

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
  /** Receives one `<path>:<line>` string per accepted reveal; defaults to stdout. */
  onReveal?: ((location: string) => void) | undefined;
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

/** Text of the notice shown while the watched file is absent. */
export const MISSING_NOTICE =
  'Board file not found. Showing the last loaded version until it reappears.';

/**
 * The page bootstrap (the only inline script, allowed by the nonce): render the embedded
 * source, then follow `/events` (same origin, so `connect-src 'self'` covers it). `update`
 * events carry the full file text; `missing` shows the notice and keeps the last board.
 * EventSource reconnects on its own and the server resends the current state on connect.
 */
const CLIENT = `const board = document.getElementById('board');
const notice = document.getElementById('boardy-notice');
board.source = window.__BOARDY_SOURCE__;
const events = new EventSource('/events');
events.addEventListener('open', () => { document.body.dataset.live = 'connected'; });
events.addEventListener('error', () => { document.body.dataset.live = 'reconnecting'; });
events.addEventListener('update', (e) => {
  notice.hidden = true;
  window.boardy.update(JSON.parse(e.data).text);
});
events.addEventListener('missing', () => { notice.hidden = false; });
document.addEventListener('boardy-reveal', (e) => {
  const { taskId, line } = e.detail;
  fetch('/reveal', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ taskId, line }),
  }).catch(() => {});
});`;

/** Largest accepted `/reveal` body; real payloads are well under 100 bytes. */
const MAX_REVEAL_BYTES = 1024;

/** Validates a reveal body: a JSON object with a string `taskId` and an integer `line` >= 1. */
export function parseReveal(text: string): { taskId: string; line: number } | undefined {
  let v: unknown;
  try {
    v = JSON.parse(text);
  } catch {
    return undefined;
  }
  if (typeof v !== 'object' || v === null || Array.isArray(v)) return undefined;
  const { taskId, line } = v as Record<string, unknown>;
  if (typeof taskId !== 'string') return undefined;
  if (typeof line !== 'number' || !Number.isInteger(line) || line < 1) return undefined;
  return { taskId, line };
}

/** Reads a request body, or `undefined` once it exceeds `max` bytes. */
function readBody(req: IncomingMessage, max: number): Promise<string | undefined> {
  return new Promise((done) => {
    const chunks: Buffer[] = [];
    let size = 0;
    let over = false;
    req.on('data', (c: Buffer) => {
      size += c.length;
      if (size > max) over = true;
      else chunks.push(c);
    });
    req.on('end', () => done(over ? undefined : Buffer.concat(chunks).toString('utf8')));
    req.on('error', () => done(undefined));
  });
}

function renderPage(nonce: string, title: string, source: string): string {
  const client = CLIENT.replace('window.__BOARDY_SOURCE__', () => safeJson(source));
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light dark">
<title>${escapeHtml(title)} - Boardy</title>
<link rel="stylesheet" href="/boardy-renderer.css">
</head>
<body data-live="connecting">
<p id="boardy-notice" class="boardy-host-notice" role="status" aria-live="polite" hidden>${escapeHtml(title)}: ${escapeHtml(MISSING_NOTICE)}</p>
<boardy-board id="board"></boardy-board>
<script src="/boardy-renderer.iife.js"></script>
<script nonce="${nonce}">
${client}
</script>
</body>
</html>
`;
}

/** One Server-Sent Events message for a file state. */
export function sseMessage(state: FileState): string {
  return state.kind === 'content'
    ? `event: update\ndata: ${JSON.stringify({ text: state.text })}\n\n`
    : 'event: missing\ndata: {}\n\n';
}

type Handler = (req: IncomingMessage, res: ServerResponse) => void | Promise<void>;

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
  const live = watchFile(path);
  const clients = new Set<ServerResponse>();
  const unsubscribe = live.subscribe((state) => {
    const msg = sseMessage(state);
    for (const res of clients) res.write(msg);
  });

  const emitReveal = opts.onReveal ?? ((location: string) => process.stdout.write(`${location}\n`));

  const send = (
    res: ServerResponse,
    status: number,
    type: string,
    body: string | Buffer,
    csp?: string,
  ) => {
    res.writeHead(status, {
      'Content-Type': `${type}; charset=utf-8`,
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      ...(csp ? { 'Content-Security-Policy': csp } : {}),
    });
    res.end(body);
  };

  /**
   * Exact `METHOD path` routes only: nothing is ever resolved from the filesystem by URL.
   * HEAD is answered by the GET handler. New endpoints are added as entries here.
   */
  const routes = new Map<string, Handler>([
    [
      'GET /',
      (_req, res) => {
        const nonce = randomBytes(16).toString('base64');
        const state = live.current();
        const source = state.kind === 'content' ? state.text : '';
        send(res, 200, 'text/html', renderPage(nonce, title, source), buildCsp(nonce));
      },
    ],
    ['GET /boardy-renderer.iife.js', (_req, res) => send(res, 200, 'text/javascript', js)],
    ['GET /boardy-renderer.css', (_req, res) => send(res, 200, 'text/css', css)],
    [
      'POST /reveal',
      async (req, res) => {
        // Requiring JSON forces a CORS preflight for cross-origin pages, which is never granted.
        const json = /^application\/json\s*(;|$)/i.test(req.headers['content-type'] ?? '');
        const body = json ? await readBody(req, MAX_REVEAL_BYTES) : undefined;
        const reveal = body === undefined ? undefined : parseReveal(body);
        if (!reveal) {
          send(res, 400, 'text/plain', 'bad request');
          return;
        }
        const rel = relative(opts.cwd, path);
        const shown = rel === '' || rel.startsWith('..') || isAbsolute(rel) ? path : rel;
        emitReveal(`${shown}:${reveal.line}`);
        res.writeHead(204, { 'Cache-Control': 'no-store' });
        res.end();
      },
    ],
    [
      'GET /events',
      (req, res) => {
        res.writeHead(200, {
          'Content-Type': 'text/event-stream; charset=utf-8',
          'Cache-Control': 'no-store',
          'X-Content-Type-Options': 'nosniff',
          Connection: 'keep-alive',
        });
        // Fast reconnect, then the current state so a (re)connecting page is never stale.
        res.write(`retry: 1000\n\n${sseMessage(live.current())}`);
        clients.add(res);
        req.on('close', () => clients.delete(res));
      },
    ],
  ]);

  const server = createServer((req, res) => {
    const method = req.method === 'HEAD' ? 'GET' : req.method;
    const handler = routes.get(`${method} ${req.url ?? ''}`);
    if (handler) {
      Promise.resolve(handler(req, res)).catch(() => {
        if (!res.headersSent) send(res, 500, 'text/plain', 'internal error');
        else res.end();
      });
    } else send(res, 404, 'text/plain', 'not found');
  });
  const stopWatching = () => {
    unsubscribe();
    live.close();
    for (const res of clients) res.end();
    clients.clear();
  };
  server.on('close', stopWatching);

  try {
    try {
      await listen(server, opts.port ?? DEFAULT_PORT);
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== 'EADDRINUSE') throw err;
      if (opts.port !== undefined) throw usageError(`port ${opts.port} is already in use`);
      await listen(server, 0);
    }
  } catch (err) {
    stopWatching();
    throw err;
  }
  const url = `http://${HOST}:${(server.address() as AddressInfo).port}/`;
  if (opts.open) (opts.opener ?? openBrowser)(url);
  return {
    url,
    server,
    close: () =>
      new Promise((done) => {
        stopWatching();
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
