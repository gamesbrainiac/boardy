import { readdirSync, readFileSync } from 'node:fs';
import { join, posix } from 'node:path';
import { Marked } from 'marked';
import { createSlugger } from './slug.ts';

export const REPO_URL = 'https://github.com/gamesbrainiac/boardy';

export interface Doc {
  /** Markdown file name, e.g. `cli.md`. */
  file: string;
  /** Page file name, e.g. `cli.html`. */
  page: string;
  /** Short name used in navigation. */
  label: string;
  summary: string;
  html: string;
  sections: { id: string; html: string }[];
}

/** Order, names and summaries of the known docs. Any other file is appended with its own title. */
const KNOWN: Record<string, { label: string; summary: string }> = {
  'format.md': {
    label: 'Board format',
    summary: 'How a .board.md file is written: tasks, columns, dependencies and leases.',
  },
  'cli.md': {
    label: 'CLI reference',
    summary: 'Every command, its JSON output and its exit codes.',
  },
  'agents.md': {
    label: 'Agent guide',
    summary: 'The loop to brief your agents with, step by step.',
  },
  'diagnostics.md': {
    label: 'Diagnostics',
    summary: 'Every validation code and how to fix it.',
  },
};

interface DocLink {
  from: string;
  href: string;
  file: string;
  hash: string;
}

const pageName = (file: string) => file.replace(/\.md$/, '.html');

/** Render every markdown file in `dir`. Throws when a link between docs points nowhere. */
export function loadDocs(dir: string): Doc[] {
  const order = Object.keys(KNOWN);
  const rank = (f: string) => (order.includes(f) ? order.indexOf(f) : order.length);
  const files = readdirSync(dir)
    .filter((f) => f.endsWith('.md'))
    .sort((a, b) => rank(a) - rank(b) || a.localeCompare(b));

  const ids = new Map<string, Set<string>>();
  const links: DocLink[] = [];
  const docs = files.map((file) => {
    const { doc, anchors, docLinks } = renderDoc(file, readFileSync(join(dir, file), 'utf8'));
    ids.set(file, anchors);
    links.push(...docLinks);
    return doc;
  });

  const broken = links.filter(({ file, hash }) => {
    const anchors = ids.get(file);
    return !anchors || (hash !== '' && !anchors.has(hash));
  });
  if (broken.length > 0) {
    const list = broken.map(({ from, href }) => `  - ${from}: ${href}`).join('\n');
    throw new Error(`${broken.length} broken documentation link(s):\n${list}`);
  }
  return docs;
}

const escapeHtml = (text: string): string =>
  text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');

function renderDoc(file: string, markdown: string) {
  const slug = createSlugger();
  const anchors = new Set<string>();
  const docLinks: DocLink[] = [];
  const sections: Doc['sections'] = [];
  let title = '';

  const resolveHref = (href: string): string => {
    if (/^[a-z][a-z0-9+.-]*:/i.test(href)) return href;
    const [path = '', hash = ''] = href.split('#');
    const target = path === '' ? `docs/${file}` : posix.normalize(`docs/${path}`);
    const name = target.slice('docs/'.length);
    if (!target.startsWith('docs/') || !name.endsWith('.md')) {
      return `${REPO_URL}/blob/main/${target}${hash && `#${hash}`}`;
    }
    docLinks.push({ from: file, href, file: name, hash });
    return (path === '' ? '' : pageName(name)) + (hash && `#${hash}`);
  };

  const marked = new Marked({
    walkTokens(token) {
      if (token.type === 'link') token.href = resolveHref(token.href);
    },
    renderer: {
      heading({ tokens, depth }) {
        const html = this.parser.parseInline(tokens);
        const text = this.parser.parseInline(tokens, this.parser.textRenderer);
        const id = slug(text);
        anchors.add(id);
        if (depth === 1 && title === '') title = escapeHtml(text);
        if (depth === 2) sections.push({ id, html });
        return `<h${depth} id="${id}">${html}</h${depth}>\n`;
      },
    },
  });
  const html = marked
    .parse(markdown, { async: false })
    .replaceAll('<table>', '<div class="table" tabindex="0"><table>')
    .replaceAll('</table>', '</table></div>')
    .replaceAll('<pre>', '<pre tabindex="0">');
  for (const [, id] of html.matchAll(/<a id="([^"]+)"/g)) anchors.add(id ?? '');

  const known = KNOWN[file];
  const label = known?.label ?? (title || file);
  const doc: Doc = {
    file,
    page: pageName(file),
    label,
    summary: known?.summary ?? '',
    html,
    sections,
  };
  return { doc, anchors, docLinks };
}
