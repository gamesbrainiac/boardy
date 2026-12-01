// Harness glue, loaded as an external script so the strict CSP (no inline script) holds.
// Tests drive it through window.__harness.
interface BoardyElement extends HTMLElement {
  source?: string;
  now?: string;
  updateComplete: Promise<boolean>;
}

const violations: string[] = [];
document.addEventListener('securitypolicyviolation', (e) => {
  violations.push(`${e.violatedDirective} ${e.blockedURI}`);
});

const harness = {
  violations,
  async mount(source: string, now?: string, attrs?: Record<string, string>): Promise<void> {
    const mount = document.getElementById('mount');
    if (!mount) throw new Error('missing #mount');
    mount.replaceChildren();
    const el = document.createElement('boardy-board') as BoardyElement;
    el.source = source;
    if (now !== undefined) el.now = now;
    for (const [k, v] of Object.entries(attrs ?? {})) el.setAttribute(k, v);
    mount.append(el);
    await el.updateComplete;
  },
  /** Re-sets the mounted board's source and returns ms until the render has completed. */
  async update(source: string): Promise<number> {
    const el = document.querySelector('boardy-board') as BoardyElement | null;
    if (!el) throw new Error('no mounted board');
    const start = performance.now();
    el.source = source;
    await el.updateComplete;
    // Include style, layout and paint of the update, not just the Lit commit.
    await new Promise((r) => requestAnimationFrame(() => r(null)));
    return performance.now() - start;
  },
};

(window as unknown as { __harness: typeof harness }).__harness = harness;
document.documentElement.dataset.harness = 'ready';
