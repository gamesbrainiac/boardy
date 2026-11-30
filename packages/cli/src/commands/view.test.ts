import { mkdtempSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { CliError } from '../errors.js';
import { buildCsp, defaultAssetsDir, startViewServer, type ViewServer } from './view.js';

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

describe('helpers', () => {
  it('builds a strict CSP and a default assets dir', () => {
    expect(buildCsp('abc')).toContain("script-src 'self' 'nonce-abc'");
    expect(defaultAssetsDir()).toMatch(/assets\/$/);
  });
});
