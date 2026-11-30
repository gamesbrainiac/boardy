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
  async mount(source: string, now?: string): Promise<void> {
    const mount = document.getElementById('mount');
    if (!mount) throw new Error('missing #mount');
    mount.replaceChildren();
    const el = document.createElement('boardy-board') as BoardyElement;
    el.source = source;
    if (now !== undefined) el.now = now;
    mount.append(el);
    await el.updateComplete;
  },
};

(window as unknown as { __harness: typeof harness }).__harness = harness;
document.documentElement.dataset.harness = 'ready';
