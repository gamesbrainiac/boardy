import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { Given, Then, When } from '@cucumber/cucumber';
import type { BoardyWorld } from '../../support/world.ts';

const repoRoot = resolve(import.meta.dirname, '../../..');
const cli = resolve(repoRoot, 'tools/site/src/cli.ts');

interface SiteWorld extends BoardyWorld {
  docsDir?: string;
  outDir?: string;
}

const CLI_DOC = '# CLI\n\n## Installation\n\nInstall it.\n';

async function writeDocs(world: SiteWorld, name: string, body: string): Promise<void> {
  const dir = await world.createTmpDir();
  await world.writeFile('docs/cli.md', CLI_DOC);
  await world.writeFile(`docs/${name}`, body);
  world.docsDir = join(dir, 'docs');
}

function output(world: SiteWorld, file: string): string {
  assert.equal(world.result?.exitCode, 0, world.result?.stderr);
  return readFileSync(join(world.outDir ?? '', file), 'utf8');
}

function htmlFiles(world: SiteWorld): string[] {
  output(world, 'index.html');
  const files = readdirSync(world.outDir ?? '', { recursive: true, encoding: 'utf8' });
  const pages = files.filter((f) => f.endsWith('.html'));
  assert.ok(pages.length >= 5, `expected at least 5 pages, got ${pages.join(', ')}`);
  return pages;
}

Given("the repository's own {string} directory", function (this: SiteWorld, dir: string) {
  this.docsDir = resolve(repoRoot, dir);
});

Given(
  'a documentation file {string} with the heading {string}',
  async function (this: SiteWorld, name: string, heading: string) {
    await writeDocs(this, name, `# Guide\n\n## ${heading}\n\nText.\n`);
  },
);

Given(
  'a documentation file {string} that links to {string}',
  async function (this: SiteWorld, name: string, target: string) {
    await writeDocs(this, name, `# Guide\n\nSee [this](${target}).\n`);
  },
);

When('the site is built', async function (this: SiteWorld) {
  this.outDir = join(await this.createTmpDir(), 'site');
  await this.runCommand(
    process.execPath,
    ['--import', 'tsx', cli, '--docs', this.docsDir ?? '', '--out', this.outDir],
    repoRoot,
  );
});

Then(
  '{string} has a section with id {string} that contains {string}',
  function (this: SiteWorld, file: string, id: string, text: string) {
    const section = output(this, file).split(`<section id="${id}"`)[1]?.split('</section>')[0];
    assert.ok(section?.includes(text), `section #${id} does not contain ${text}`);
  },
);

Then(
  'the section {string} is the first section in {string}',
  function (this: SiteWorld, id: string, file: string) {
    assert.equal(output(this, file).match(/<section\b[^>]*?\bid="([^"]+)"|<section\b/)?.[1], id);
  },
);

Then(
  'the hero of {string} links to {string}',
  function (this: SiteWorld, file: string, href: string) {
    const hero = output(this, file).split('<div class="wrap hero">')[1]?.split('<section')[0] ?? '';
    assert.ok(hero.includes(`href="${href}"`), `the hero has no link to ${href}`);
  },
);

Then(
  'the header of every page links {string} to the section {string}',
  function (this: SiteWorld, label: string, id: string) {
    for (const page of htmlFiles(this)) {
      const header = output(this, page).split('</header>')[0] ?? '';
      const href = page === 'index.html' ? `#${id}` : `../index.html#${id}`;
      assert.ok(header.includes(`href="${href}">${label}</a>`), `${page} header lacks ${label}`);
    }
  },
);

Then(
  '{string} offers {string} to visitors who prefer reduced motion',
  function (this: SiteWorld, file: string, src: string) {
    const source = `<source media="(prefers-reduced-motion: reduce)" srcset="${src}">`;
    assert.ok(output(this, file).includes(source), `${file} has no reduced motion ${src}`);
  },
);

Then('{string} links to {string}', function (this: SiteWorld, file: string, href: string) {
  assert.ok(output(this, file).includes(`href="${href}"`), `${file} has no link to ${href}`);
});

Then(
  '{string} has a heading with id {string}',
  function (this: SiteWorld, file: string, id: string) {
    assert.match(output(this, file), new RegExp(`<h[1-6] id="${id}"`));
  },
);

Then('the site build exits non-zero', function (this: SiteWorld) {
  assert.notEqual(this.result?.exitCode, 0);
});

Then(
  'the site build error names {string} and {string}',
  function (this: SiteWorld, file: string, link: string) {
    const err = this.result?.stderr ?? '';
    assert.ok(err.includes(file) && err.includes(link), err);
  },
);

Then(
  'the footer of every page links {string} to {string}',
  function (this: SiteWorld, label: string, href: string) {
    for (const page of htmlFiles(this)) {
      const footer = output(this, page).split('<footer')[1] ?? '';
      assert.ok(footer.includes(`href="${href}">${label}</a>`), `${page} footer lacks ${label}`);
    }
  },
);

Then(
  'every stylesheet, script, font and image is a relative URL to a file in the build output',
  function (this: SiteWorld) {
    const check = (from: string, url: string) => {
      assert.doesNotMatch(url, /^([a-z]+:|\/)/i, `${from} loads ${url}`);
      const target = join(this.outDir ?? '', dirname(from), url);
      assert.ok(existsSync(target), `${from} loads missing file ${url}`);
    };
    for (const page of htmlFiles(this)) {
      const html = output(this, page);
      const urls = [
        ...html.matchAll(/<(?:link|script|img|source)\b[^>]*?\b(?:href|src|srcset)="([^"]+)"/g),
      ];
      assert.ok(urls.length > 0, `${page} loads no assets`);
      for (const [, url] of urls) check(page, url ?? '');
    }
    const css = output(this, 'assets/site.css');
    const fonts = [...css.matchAll(/url\(["']?([^"')]+)["']?\)/g)];
    assert.ok(fonts.length > 0, 'site.css loads no fonts');
    for (const [, url] of fonts) check('assets/site.css', url ?? '');
  },
);
