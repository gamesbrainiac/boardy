import { type Doc, REPO_URL } from './docs.ts';

const ABOUT_URL = 'https://nafiulis.me/pages/about-me.html';
const NPM_URL = 'https://www.npmjs.com/package/@agentboardy/cli';

const MARK =
  '<svg aria-hidden="true" width="26" height="26" viewBox="0 0 16 16"><rect x="1" y="2" width="4" height="12" rx="1.3" fill="#2fbf8f"/><rect x="6" y="2" width="4" height="8" rx="1.3" fill="#ffc53d"/><rect x="11" y="2" width="4" height="10" rx="1.3" fill="#f2607d"/></svg>';

export interface Page {
  title: string;
  description: string;
  /** Relative path from the page to the site root: `` or `../`. */
  root: string;
  body: string;
  docs: Doc[];
}

/** Every URL is relative because the site is served from a sub-path. */
export function layout({ title, description, root, body, docs }: Page): string {
  const home = root === '' ? '' : `${root}index.html`;
  const docLinks = docs
    .map((d) => `<li><a class="footer-link" href="${root}docs/${d.page}">${d.label}</a></li>`)
    .join('');
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title>
<meta name="description" content="${description}">
<meta property="og:title" content="${title}">
<meta property="og:description" content="${description}">
<meta name="theme-color" content="#14171c">
<link rel="icon" type="image/svg+xml" href="${root}assets/favicon.svg">
<link rel="stylesheet" href="${root}assets/site.css">
<script src="${root}assets/site.js" defer></script>
</head>
<body>
<a class="skip" href="#content">Skip to content</a>
<header class="wrap site-header">
<a class="brand" href="${root}index.html">${MARK}Boardy</a>
<nav aria-label="Main"><a class="nav-link" href="${home}#skill">Skill</a><a class="nav-link" href="${home}#features">Features</a><a class="nav-link" href="${home}#setup">Setup</a><a class="nav-link" href="${home}#docs">Docs</a><a class="nav-link" href="${home}#faq">FAQ</a><a class="nav-link" href="${REPO_URL}">GitHub</a><a class="pill small" href="${home}#setup">Install</a></nav>
</header>
${body}
<footer>
<div class="wrap footer">
<a class="brand" href="${root}index.html">${MARK}Boardy</a>
<div><h2>Product</h2><ul><li><a class="footer-link" href="${home}#skill">Agent skill</a></li><li><a class="footer-link" href="${home}#features">Features</a></li><li><a class="footer-link" href="${home}#setup">Setup</a></li><li><a class="footer-link" href="${NPM_URL}">npm package</a></li></ul></div>
<div><h2>Docs</h2><ul>${docLinks}</ul></div>
<div><h2>Project</h2><ul><li><a class="footer-link" href="${REPO_URL}">GitHub</a></li><li><a class="footer-link" href="${REPO_URL}/blob/main/CONTRIBUTING.md">Contributing</a></li><li><a class="footer-link" href="${REPO_URL}/blob/main/LICENSE">License</a></li><li><a class="footer-link" href="${ABOUT_URL}">About me</a></li></ul></div>
</div>
</footer>
</body>
</html>
`;
}
