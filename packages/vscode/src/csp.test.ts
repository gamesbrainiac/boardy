import { describe, expect, it } from 'vitest';
import { buildCsp, buildHtml, createNonce } from './csp';

describe('buildCsp', () => {
  const csp = buildCsp('https://x.vscode-cdn.net', 'abc123');
  it('denies by default and has no connect-src', () => {
    expect(csp).toContain("default-src 'none'");
    expect(csp).not.toContain('connect-src');
  });
  it('allows scripts only by nonce', () => {
    expect(csp).toContain("script-src 'nonce-abc123'");
    expect(csp).not.toContain('unsafe-inline');
  });
  it('limits styles, images and fonts to the webview origin', () => {
    expect(csp).toContain('style-src https://x.vscode-cdn.net;');
    expect(csp).toContain('img-src https://x.vscode-cdn.net data:');
    expect(csp).toContain('font-src https://x.vscode-cdn.net');
  });
});

describe('createNonce', () => {
  it('is 32 alphanumeric chars and differs per call', () => {
    const a = createNonce();
    expect(a).toMatch(/^[A-Za-z0-9]{32}$/);
    expect(createNonce()).not.toBe(a);
  });
});

describe('buildHtml', () => {
  it('embeds the CSP and nonce on every script', () => {
    const html = buildHtml({
      cspSource: 'S',
      nonce: 'N',
      bridgeSrc: 'b.js',
      rendererSrc: 'r.js',
      stylesheetSrc: 'r.css',
    });
    expect(html).toContain('http-equiv="Content-Security-Policy"');
    expect(html.match(/<script nonce="N"/g)).toHaveLength(2);
  });
  it('loads the renderer stylesheet and mounts the renderer element without board text', () => {
    const html = buildHtml({
      cspSource: 'S',
      nonce: 'N',
      bridgeSrc: 'b.js',
      rendererSrc: 'r.js',
      stylesheetSrc: 'r.css',
    });
    expect(html).toContain('<link rel="stylesheet" href="r.css">');
    expect(html).toContain('<boardy-board></boardy-board>');
  });
});
