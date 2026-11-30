import { nothing, type TemplateResult } from 'lit';
import { describe, expect, it } from 'vitest';
import {
  type Block,
  type Inline,
  parseInline,
  parseMarkdown,
  renderMarkdown,
  safeHref,
} from './markdown.js';

/**
 * Serialise a Lit template the way Lit would build the DOM: static template strings are
 * markup, every interpolated value is escaped (Lit binds values as text or attribute values,
 * never as markup). If untrusted input ever reached a static string, it would show up here
 * unescaped.
 */
function serialize(value: unknown): string {
  if (value === nothing || value === undefined || value === null || value === false) return '';
  if (Array.isArray(value)) return value.map(serialize).join('');
  if (typeof value === 'object' && value !== null && '_$litType$' in value) {
    const t = value as TemplateResult;
    let out = '';
    t.strings.forEach((s, i) => {
      out += s;
      if (i < t.values.length) out += serialize(t.values[i]);
    });
    return out;
  }
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

const html = (src: string) => serialize(renderMarkdown(src)).replace(/\s+/g, ' ');

/** Every URL in an href attribute of a tag in the serialised output (not in escaped text). */
const hrefs = (src: string) => [...html(src).matchAll(/<a\s[^>]*href="([^"]*)"/g)].map((m) => m[1]);

const text = (t: string): Inline => ({ type: 'text', text: t });

describe('safeHref', () => {
  it.each([
    ['http://example.com', 'http://example.com/'],
    ['https://example.com/a?b=c#d', 'https://example.com/a?b=c#d'],
    ['HTTPS://Example.com', 'https://example.com/'],
    ['mailto:dev@example.com', 'mailto:dev@example.com'],
    ['  https://example.com/x  ', 'https://example.com/x'],
  ])('allows %j', (raw, href) => {
    expect(safeHref(raw)).toBe(href);
  });

  it.each([
    'javascript:alert(1)',
    'JavaScript:alert(1)',
    'JAVASCRIPT:alert(1)',
    ' javascript:alert(1)',
    'java\tscript:alert(1)',
    'java\nscript:alert(1)',
    'java\rscript:alert(1)',
    '\u0000javascript:alert(1)',
    '\u0001javascript:alert(1)',
    'javascript\u0000:alert(1)',
    '&#106;avascript:alert(1)',
    '&#x6A;avascript:alert(1)',
    '&#0000106;avascript:alert(1)',
    'javascript&colon;alert(1)',
    'javascript&#58;alert(1)',
    '%6Aavascript:alert(1)',
    'jav&#x09;ascript:alert(1)',
    'vbscript:msgbox(1)',
    'data:text/html,<script>alert(1)</script>',
    'DATA:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg==',
    'file:///etc/passwd',
    'blob:https://example.com/uuid',
    'ftp://example.com',
    '//evil.example.com',
    '/relative/path',
    'relative',
    '#fragment',
    '<javascript:alert(1)>',
    'https:\\\\evil.example.com',
    'http://exa mple.com',
    'https://example.com/\u0000',
    'mailto:x@example.com\n',
    '',
    '   ',
  ])('rejects %j', (raw) => {
    expect(safeHref(raw)).toBeUndefined();
  });
});

describe('parseInline', () => {
  it('returns plain text unchanged', () => {
    expect(parseInline('hello world')).toEqual([text('hello world')]);
  });

  it('parses strong, em and inline code', () => {
    expect(parseInline('a **b** _c_ *d* __e__ `f*g*`')).toEqual([
      text('a '),
      { type: 'strong', children: [text('b')] },
      text(' '),
      { type: 'em', children: [text('c')] },
      text(' '),
      { type: 'em', children: [text('d')] },
      text(' '),
      { type: 'strong', children: [text('e')] },
      text(' '),
      { type: 'code', text: 'f*g*' },
    ]);
  });

  it('nests emphasis inside strong', () => {
    expect(parseInline('**a *b* c**')).toEqual([
      {
        type: 'strong',
        children: [text('a '), { type: 'em', children: [text('b')] }, text(' c')],
      },
    ]);
  });

  it('supports multi-backtick code spans containing backticks', () => {
    expect(parseInline('``a ` b``')).toEqual([{ type: 'code', text: 'a ` b' }]);
  });

  it('leaves unmatched delimiters as text', () => {
    expect(parseInline('2 * 3 and `open and **bold')).toEqual([text('2 * 3 and `open and **bold')]);
  });

  it('does not treat intra-word underscores as emphasis', () => {
    expect(parseInline('snake_case_name')).toEqual([text('snake_case_name')]);
  });

  it('honours backslash escapes', () => {
    expect(parseInline('\\*not em\\* \\[x\\](https://a.example)')).toEqual([
      text('*not em* [x](https://a.example)'),
    ]);
  });

  it('parses an allowed link with nested inline content and a title', () => {
    expect(parseInline('see [the **docs**](https://example.com/d "Docs") now')).toEqual([
      text('see '),
      {
        type: 'link',
        href: 'https://example.com/d',
        children: [text('the '), { type: 'strong', children: [text('docs')] }],
      },
      text(' now'),
    ]);
  });

  it('keeps balanced brackets in link text and parentheses in the destination', () => {
    expect(parseInline('[a [b] c](https://example.com/x_(y))')).toEqual([
      { type: 'link', href: 'https://example.com/x_(y)', children: [text('a [b] c')] },
    ]);
  });

  it('renders a disallowed link as its literal source text', () => {
    expect(parseInline('[click](javascript:alert(1))')).toEqual([
      text('[click](javascript:alert(1))'),
    ]);
  });

  it('turns images into alt-text placeholders and drops the URL', () => {
    expect(parseInline('![a diagram](https://example.com/x.png)')).toEqual([
      { type: 'image', alt: 'a diagram' },
    ]);
    expect(parseInline('![](javascript:alert(1))')).toEqual([{ type: 'image', alt: '' }]);
  });

  it('never nests a link inside a link', () => {
    const out = parseInline('[[inner](https://in.example)](https://out.example)');
    expect(out).toEqual([
      {
        type: 'link',
        href: 'https://out.example/',
        children: [text('[inner](https://in.example)')],
      },
    ]);
  });

  it('keeps raw HTML as text', () => {
    expect(parseInline('<b onclick="x()">hi</b>')).toEqual([text('<b onclick="x()">hi</b>')]);
  });

  it('caps nesting depth on pathological input without throwing', () => {
    const deep = `${'['.repeat(500)}x${'](https://e.example)'.repeat(500)}`;
    expect(() => parseInline(deep)).not.toThrow();
    const stars = '*a '.repeat(2000);
    expect(() => parseInline(stars)).not.toThrow();
  });
});

describe('parseMarkdown', () => {
  it('splits paragraphs on blank lines and joins soft breaks', () => {
    expect(parseMarkdown('one\ntwo\n\nthree')).toEqual<Block[]>([
      { type: 'paragraph', children: [text('one two')] },
      { type: 'paragraph', children: [text('three')] },
    ]);
  });

  it('parses ATX headings', () => {
    expect(parseMarkdown('# Top\n### Deep *x*\n####### seven')).toEqual<Block[]>([
      { type: 'heading', level: 1, children: [text('Top')] },
      {
        type: 'heading',
        level: 3,
        children: [text('Deep '), { type: 'em', children: [text('x')] }],
      },
      { type: 'paragraph', children: [text('####### seven')] },
    ]);
  });

  it('parses unordered and ordered lists with continuation lines', () => {
    expect(parseMarkdown('- a\n  more\n* b\n\n3. c\n4) d')).toEqual<Block[]>([
      { type: 'list', ordered: false, start: 1, items: [[text('a more')], [text('b')]] },
      { type: 'list', ordered: true, start: 3, items: [[text('c')], [text('d')]] },
    ]);
  });

  it('keeps fenced code verbatim, including markup and markdown', () => {
    expect(parseMarkdown('```html\n<script>alert(1)</script>\n**x**\n```\nafter')).toEqual<Block[]>(
      [
        { type: 'code', lang: 'html', text: '<script>alert(1)</script>\n**x**' },
        { type: 'paragraph', children: [text('after')] },
      ],
    );
  });

  it('closes fences only with a matching or longer run of the same character', () => {
    expect(parseMarkdown('~~~~\n```\n~~~\n~~~~~')).toEqual<Block[]>([
      { type: 'code', lang: '', text: '```\n~~~' },
    ]);
  });

  it('runs an unterminated fence to the end of the input', () => {
    expect(parseMarkdown('```\ncode')).toEqual<Block[]>([{ type: 'code', lang: '', text: 'code' }]);
  });

  it('handles CRLF input', () => {
    expect(parseMarkdown('a\r\nb\r\n\r\n- c')).toEqual<Block[]>([
      { type: 'paragraph', children: [text('a b')] },
      { type: 'list', ordered: false, start: 1, items: [[text('c')]] },
    ]);
  });

  it('returns no blocks for empty or blank input', () => {
    expect(parseMarkdown('')).toEqual([]);
    expect(parseMarkdown('\n  \n')).toEqual([]);
  });
});

describe('renderMarkdown', () => {
  it('renders every supported construct through Lit templates', () => {
    const out = html(
      [
        '# Title',
        '',
        'Para with **bold**, *em*, `code` and [a link](https://example.com).',
        '',
        '- one',
        '- two',
        '',
        '2. second',
        '',
        '```',
        'x < y',
        '```',
        '',
        '![logo](https://example.com/logo.png)',
      ].join('\n'),
    );
    expect(out).toContain('<h4>Title</h4>');
    expect(out).toContain('<strong>bold</strong>');
    expect(out).toContain('<em>em</em>');
    expect(out).toContain('<code>code</code>');
    expect(out).toMatch(
      /<a href="https:\/\/example\.com\/" target="_blank" rel="noopener noreferrer">a link<\/a>/,
    );
    expect(out).toContain('<ul><li>one</li><li>two</li></ul>');
    expect(out).toContain('<ol start="2"><li>second</li></ol>');
    expect(out).toContain('<pre><code>x &lt; y</code></pre>');
    expect(out).toMatch(/<span class="img-placeholder" role="img" aria-label="Image: logo">.*logo/);
    expect(out).not.toContain('logo.png');
  });

  it('maps heading levels into the drawer outline (h3 and below)', () => {
    expect(html('# a\n## b\n### c\n#### d\n##### e\n###### f')).toMatch(
      /<h4>a<\/h4>.*<h5>b<\/h5>.*<h6>c<\/h6>.*<h6>d<\/h6>.*<h6>e<\/h6>.*<h6>f<\/h6>/,
    );
  });

  it('renders an image without alt text as a generic placeholder', () => {
    expect(html('![](https://example.com/x.png)')).toContain('aria-label="Image">');
  });
});

/**
 * XSS corpus. Each payload is rendered and the serialised output must contain no markup
 * that did not come from a static template, no event handler attribute, and no href outside
 * the allowlist.
 */
const XSS_CORPUS = [
  '<script>alert(1)</script>',
  '<SCRIPT SRC=//evil.example/x.js></SCRIPT>',
  '<scr<script>ipt>alert(1)</scr</script>ipt>',
  '<img src=x onerror=alert(1)>',
  '<IMG SRC="javascript:alert(1)">',
  '<svg/onload=alert(1)>',
  '<svg><script>alert(1)</script></svg>',
  '<body onload=alert(1)>',
  '<iframe src="javascript:alert(1)"></iframe>',
  '<a href="javascript:alert(1)">x</a>',
  '<div style="background:url(javascript:alert(1))">',
  '<math><mtext><table><mglyph><style><img src=x onerror=alert(1)>',
  '"><script>alert(1)</script>',
  "'><img src=x onerror=alert(1)>",
  '[click](javascript:alert(1))',
  '[click](JaVaScRiPt:alert(1))',
  '[click]( javascript:alert(1))',
  '[click](java\tscript:alert(1))',
  '[click](&#106;avascript:alert(1))',
  '[click](&#x6A;&#x61;vascript:alert(1))',
  '[click](javascript&colon;alert(1))',
  '[click](%6Aavascript:alert(1))',
  '[click](<javascript:alert(1)>)',
  '[click](vbscript:msgbox(1))',
  '[click](data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg==)',
  '[click](javascript://%0Aalert(1))',
  '[x](https://ok.example "title" onclick="alert(1)")',
  '[a](https://ok.example)[b](javascript:alert(1))',
  '[[x](javascript:alert(1))](https://ok.example)',
  '[x]](javascript:alert(1))',
  '[x][y](javascript:alert(1))',
  '[![img](javascript:alert(1))](javascript:alert(1))',
  '![x](javascript:alert(1))',
  '![x" onerror="alert(1)](https://ok.example/x.png)',
  '[x](https://ok.example/"onmouseover="alert(1))',
  '`<script>alert(1)</script>`',
  '**<img src=x onerror=alert(1)>**',
  '```\n<script>alert(1)</script>\n```',
  '# <script>alert(1)</script>',
  '- <img src=x onerror=alert(1)>',
  '<!-- comment --><script>alert(1)</script>',
  '&lt;script&gt;alert(1)&lt;/script&gt;',
  '\\<script>alert(1)\\</script>',
];

describe('XSS corpus', () => {
  it.each(XSS_CORPUS)('renders %j inertly', (payload) => {
    const out = serialize(renderMarkdown(payload));
    // Only tags from the static templates may appear.
    const tags = [...out.matchAll(/<\/?([a-zA-Z][\w-]*)/g)].map((m) => (m[1] ?? '').toLowerCase());
    for (const tag of tags) {
      expect([
        'p',
        'h4',
        'h5',
        'h6',
        'strong',
        'em',
        'code',
        'pre',
        'ul',
        'ol',
        'li',
        'a',
        'span',
      ]).toContain(tag);
    }
    // No event handler attributes anywhere in markup. Bound values are always quoted and
    // escaped, so blank them out first: only static template text can declare attributes.
    const markup = out.replace(/"[^"]*"/g, '""');
    expect(markup).not.toMatch(/<[^>]*\son[a-z]+=/i);
    // Every href is on the allowlist.
    for (const h of hrefs(payload)) expect(h).toMatch(/^(https?:\/\/|mailto:)/);
    // The URL of an image is never emitted.
    expect(markup).not.toMatch(/<[^>]*\ssrc=/i);
  });

  it('renders raw HTML as visible literal text', () => {
    const out = serialize(renderMarkdown('<script>alert(1)</script>'));
    expect(out).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
  });

  it('keeps the allowed sibling link but not the disallowed one', () => {
    expect(hrefs('[a](https://ok.example)[b](javascript:alert(1))')).toEqual([
      'https://ok.example/',
    ]);
  });

  it('escapes quotes so a destination cannot break out of the attribute', () => {
    const out = serialize(renderMarkdown('[x](https://ok.example/"onmouseover="alert(1))'));
    expect(out).not.toContain('"onmouseover');
  });
});
