import { type Doc, REPO_URL } from './docs.ts';
import { layout } from './layout.ts';

export function docPage(doc: Doc, docs: Doc[]): string {
  const nav = docs
    .map(
      (d) =>
        `<a class="docs-nav-link" href="${d.page}"${d === doc ? ' aria-current="page"' : ''}>${d.label}</a>`,
    )
    .join('');
  const contents = doc.sections
    .map(
      (s) =>
        `<li><a class="toc-link" href="#${s.id}">${s.html.replace(/<\/?a\b[^>]*>/g, '')}</a></li>`,
    )
    .join('');
  const next = docs[docs.indexOf(doc) + 1];
  const body = `<div class="wrap docs-layout">
<nav class="docs-nav" aria-label="Documentation">${nav}</nav>
<main id="content" class="prose">
${doc.html}
<div class="doc-end"><a href="${REPO_URL}/blob/main/docs/${doc.file}">View this page on GitHub</a>${
    next ? `<a href="${next.page}">Next: ${next.label}</a>` : ''
  }</div>
</main>
${contents ? `<details class="toc" open><summary>On this page</summary><ul>${contents}</ul></details>` : ''}
</div>`;
  return layout({
    title: `${doc.label} | Boardy`,
    description: doc.summary || doc.label,
    root: '../',
    body,
    docs,
  });
}
