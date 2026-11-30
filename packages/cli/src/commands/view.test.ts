import { mkdtempSync, unlinkSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CliError } from '../errors.js';
import {
  buildCsp,
  defaultAssetsDir,
  sseMessage,
  startViewServer,
  type ViewServer,
} from './view.js';

const dir = mkdtempSync(join(tmpdir(), 'boardy-view-unit-'));
writeFileSync(join(dir, 'boardy-renderer.iife.js'), '/* js */');
writeFileSync(join(dir, 'boardy-renderer.css'), '/* css */');
writeFileSync(join(dir, 'plan.board.md'), '# </script><b>"x"</b> \n');

const open: ViewServer[] = [];
afterEach(async () => {
  await Promise.all(open.splice(0).map((v) => v.close()));
});

const start = async (extra: Partial<Parameters<typeof startViewServer>[0]> = {}) => {
  const v = await startViewServer({
    file: 'plan.board.md',
    port: 0,
    open: false,
    env: {},
    cwd: dir,
    assetsDir: dir,
    ...extra,
  });
  open.push(v);
  return v;
};

describe('startViewServer', () => {
  it('serves page, assets and 404s everything else', async () => {
    const v = await start();
    expect(v.url).toMatch(/^http:\/\/127\.0\.0\.1:\d+\/$/);
    const page = await fetch(v.url);
    const csp = page.headers.get('content-security-policy') ?? '';
    const html = await page.text();
    const nonce = /nonce-([^']+)'/.exec(csp)?.[1] ?? '';
    expect(html).toContain(`nonce="${nonce}"`);
    expect(html).not.toContain('</script><b>');
    expect(await (await fetch(`${v.url}boardy-renderer.iife.js`)).text()).toBe('/* js */');
    expect(await (await fetch(`${v.url}boardy-renderer.css`)).text()).toBe('/* css */');
    expect((await fetch(`${v.url}nope`)).status).toBe(404);
    expect((await fetch(v.url, { method: 'POST' })).status).toBe(404);
  });

  it('opens the browser when asked', async () => {
    const seen: string[] = [];
    const v = await start({ open: true, opener: (u) => seen.push(u) });
    expect(seen).toEqual([v.url]);
  });

  it('rejects a missing file and an in-use explicit port', async () => {
    await expect(start({ file: 'missing.board.md' })).rejects.toBeInstanceOf(CliError);
    const blocker = createServer();
    await new Promise<void>((ok) => blocker.listen(0, '127.0.0.1', ok));
    const port = (blocker.address() as { port: number }).port;
    await expect(start({ port })).rejects.toThrow(/already in use/);
    blocker.close();
  });

  it('falls back to a free port when the default is taken', async () => {
    const blocker = createServer();
    const bound = await new Promise<boolean>((ok) => {
      blocker.once('error', () => ok(false));
      blocker.listen(4387, '127.0.0.1', () => ok(true));
    });
    const v = await start({ port: undefined });
    if (bound) expect(v.url).not.toContain(':4387/');
    blocker.close();
  });
});

describe('live updates', () => {
  it('streams the current state, then changes, deletion and recreation', async () => {
    const liveDir = mkdtempSync(join(tmpdir(), 'boardy-view-live-'));
    writeFileSync(join(liveDir, 'plan.board.md'), 'v1');
    const v = await start({ cwd: liveDir });
    const page = await (await fetch(v.url)).text();
    expect(page).toContain("new EventSource('/events')");
    expect(page).toContain('"v1"');
    const res = await fetch(`${v.url}events`);
    expect(res.headers.get('content-type')).toMatch(/^text\/event-stream/);
    const reader = (res.body as ReadableStream<Uint8Array>).getReader();
    const decoder = new TextDecoder();
    let received = '';
    const pump = (async () => {
      for (;;) {
        const { value, done } = await reader.read();
        if (done) return;
        received += decoder.decode(value);
      }
    })();
    await vi.waitFor(() => expect(received).toContain(sseMessage({ kind: 'content', text: 'v1' })));
    writeFileSync(join(liveDir, 'plan.board.md'), 'v2\nline');
    await vi.waitFor(() => expect(received).toContain('data: {"text":"v2\\nline"}'));
    unlinkSync(join(liveDir, 'plan.board.md'));
    await vi.waitFor(() => expect(received).toContain('event: missing'));
    // The page still loads while the file is gone; its stream reports the missing state.
    expect((await fetch(v.url)).status).toBe(200);
    writeFileSync(join(liveDir, 'plan.board.md'), 'v3');
    await vi.waitFor(() => expect(received).toContain('"text":"v3"'));
    await v.close();
    await pump;
  });

  it('answers HEAD like GET', async () => {
    const v = await start();
    expect((await fetch(`${v.url}boardy-renderer.css`, { method: 'HEAD' })).status).toBe(200);
  });
});

describe('helpers', () => {
  it('relays valid reveals and rejects malformed bodies with 400', async () => {
    const seen: string[] = [];
    const v = await start({ onReveal: (l) => seen.push(l) });
    const post = (body: string, type = 'application/json') =>
      fetch(`${v.url}reveal`, { method: 'POST', headers: { 'Content-Type': type }, body });
    expect((await post('{"taskId":"T-1","line":7}')).status).toBe(204);
    for (const bad of [
      '{',
      '[]',
      'null',
      '{"taskId":1,"line":7}',
      '{"taskId":"T-1","line":0}',
      '{"taskId":"T-1","line":1.5}',
      '{"taskId":"T-1","line":"7"}',
      JSON.stringify({ taskId: 'x'.repeat(5000), line: 1 }),
    ]) {
      expect((await post(bad)).status).toBe(400);
    }
    expect((await post('{"taskId":"T-1","line":7}', 'text/plain')).status).toBe(400);
    expect(seen).toEqual(['plan.board.md:7']);
  });

  it('builds a strict CSP and a default assets dir', () => {
    expect(buildCsp('abc')).toContain("script-src 'self' 'nonce-abc'");
    expect(defaultAssetsDir()).toMatch(/assets\/$/);
  });
});
