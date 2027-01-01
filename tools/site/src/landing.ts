import { type Doc, REPO_URL } from './docs.ts';
import { layout } from './layout.ts';
import { type Mood, mascot } from './mascot.ts';

const INSTALL = 'npm install --global @agentboardy/cli';

const SKILL_INSTALL = 'npx skills add gamesbrainiac/boardy --skill boardy';

const copyBox = (command: string) =>
  `<div class="copy"><code>${command}</code><button type="button" class="copy-button" data-copy="${command}" hidden>Copy</button></div>`;

interface Tab {
  id: string;
  label: string;
  html: string;
}

/** Panels are all visible until site.js turns the list into tabs. */
function tabs(name: string, items: Tab[]): string {
  const buttons = items
    .map(
      (t, i) =>
        `<button type="button" role="tab" id="tab-${t.id}" aria-controls="panel-${t.id}" aria-selected="${i === 0}">${t.label}</button>`,
    )
    .join('');
  const panels = items
    .map(
      (t) =>
        `<div role="tabpanel" id="panel-${t.id}" aria-labelledby="tab-${t.id}">${t.html}</div>`,
    )
    .join('\n');
  return `<div data-tabs><div class="tablist" role="tablist" aria-label="${name}" hidden>${buttons}</div>\n${panels}</div>`;
}

const shot = (id: string, label: string, height: number, alt: string, lazy = true): Tab => ({
  id: `view-${id}`,
  label,
  html: `<img class="shot" src="assets/images/${id}.png" width="1440" height="${height}" alt="${alt}"${lazy ? ' loading="lazy"' : ''}>`,
});

const views = [
  shot('board', 'Board', 356, 'Board view with task cards and the agent roster', false),
  shot('graph', 'Graph', 330, 'Dependency graph with the critical path highlighted'),
  shot('task', 'Task details', 600, 'A task open beside the board, with its checklist and log'),
  shot('timeline', 'Timeline', 600, 'Timeline of log entries, newest first'),
];

const extensionSetup = (host: string, build: string, note: string) =>
  `<pre tabindex="0"><code>git clone https://github.com/gamesbrainiac/boardy
cd boardy
pnpm install &amp;&amp; pnpm build
${build}</code></pre><p>${host} is not on the Marketplace yet, so you build it yourself. ${note}</p>`;

const setup: Tab[] = [
  {
    id: 'setup-cli',
    label: 'Command line',
    html: `<pre tabindex="0"><code>${INSTALL}
boardy init plan.board.md --title Plan
boardy add "Draft the plan" --agent me
boardy view plan.board.md</code></pre><p>You need Node 22 or later. The last command opens a live preview in your browser.</p>`,
  },
  {
    id: 'setup-vscode',
    label: 'VS Code',
    html: extensionSetup(
      'The extension',
      'pnpm --filter boardy-vscode package',
      'This creates a <code>.vsix</code> file in <code>packages/vscode</code>. Install it with “Extensions: Install from VSIX…”.',
    ),
  },
  {
    id: 'setup-jetbrains',
    label: 'JetBrains IDEs',
    html: extensionSetup(
      'The plugin',
      'pnpm --filter boardy-jetbrains build',
      'This creates an archive in <code>packages/jetbrains/build/distributions</code>. Install it with “Install Plugin from Disk…”.',
    ),
  },
];

const LOOP = [
  ['green', 'Claim', 'Take the best ready task. No two agents get the same one.', 'next --claim'],
  [
    'blue',
    'Keep it',
    'Extend the lease while you work, so others know you are there.',
    'heartbeat T-1',
  ],
  [
    'yellow',
    'Report',
    'Log progress as you go. It shows up on the board straight away.',
    'log T-1 "…"',
  ],
  ['red', 'Finish', 'Mark it done and unblock whatever was waiting on it.', 'done T-1'],
] as const;

const MOODS: [Mood, string, string][] = [
  ['ready', 'Ready', 'Nothing is in the way. Any agent can take it.'],
  ['claimed', 'Claimed', 'An agent holds it and keeps its lease alive.'],
  ['blocked', 'Blocked', 'It is waiting for another task to finish.'],
  ['stale', 'Stale', 'The lease ran out. The agent has gone quiet.'],
  ['done', 'Done', 'Finished, and logged in the file.'],
];

const FAQ = [
  [
    'Which agents work with Boardy?',
    'Any agent that can run a shell command. Agents talk to the board through the <code>boardy</code> CLI, and every command can return JSON. Agents that support skills can learn it from the <a href="#skill">Boardy skill</a>.',
  ],
  [
    'What happens if an agent stops halfway?',
    'Its lease runs out, 30 minutes after the last heartbeat by default. The task turns stale and another agent can claim it.',
  ],
  [
    'Can I edit the board in the preview?',
    'No. The preview only reads the file. Change the board with the CLI or in your editor.',
  ],
  [
    'Where does my board live?',
    'In your repository, as one markdown file. The browser preview listens on 127.0.0.1 only.',
  ],
  ['Is Boardy free?', 'Yes. It is open source under the MIT license.'],
] as const;

const REPLAY = `<div data-replay><picture><source media="(prefers-reduced-motion: reduce)" srcset="assets/images/replay.png"><img class="shot" src="assets/images/replay.gif" data-still="assets/images/replay.png" width="1100" height="322" alt="Graph replay stepping through a project of seven tasks, from the first task added to the launch" loading="lazy"></picture><button type="button" class="replay-button" hidden>Pause</button></div>`;

const WIRES = `<svg class="wires" aria-hidden="true" viewBox="0 0 480 440"><g fill="none" stroke-width="3" stroke="#5b6474"><path d="M96 84C190 84 150 210 240 210"/><path d="M96 354C180 354 160 230 240 230"/><path d="M240 220C340 220 300 96 390 96" stroke="#ff6f87"/><path d="M240 220C340 220 310 350 390 350"/></g><g fill="#1e222a" stroke-width="3"><rect x="4" y="56" width="104" height="56" rx="10" stroke="#38cfa0"/><rect x="4" y="326" width="104" height="56" rx="10" stroke="#ffc53d"/><rect x="372" y="68" width="104" height="56" rx="10" stroke="#ff6f87"/><rect x="372" y="322" width="104" height="56" rx="10" stroke="#8c9aff"/></g><path d="M22 76H72M22 93H54M22 346H80M22 363H60M390 88H446M390 105H424M390 342H440M390 359H420" stroke="#6d7686" stroke-width="7" stroke-linecap="round"/></svg>`;

const SKILL = `<div class="skill"><div class="skill-copy"><h2>Teach your agent Boardy with one skill</h2>
<p class="skill-text">Run this in your project. Your agent loads the skill when it meets a board, so you don’t have to explain Boardy in every prompt.</p>
${copyBox(SKILL_INSTALL)}
<a class="skill-link" href="${REPO_URL}/blob/main/skills/boardy/SKILL.md">Read the skill</a></div>
<ul class="skill-chat" aria-label="Things to ask your agent"><li>“Take the next task on the board.”</li><li>“Plan this feature as a board and split it between three agents.”</li><li>“Show me the board. What’s blocked?”</li></ul></div>`;

const EXAMPLE = `<pre tabindex="0"><code><b>### FT-002</b> Filter chips UI
<b>status:</b> in-progress
<b>agent:</b> frontend-1
<b>lease:</b> 2026-11-30T18:00:00Z
<b>depends:</b> FT-001

Acceptance:
- [x] Chips render from the API schema
- [ ] Keyboard navigation
- [ ] Empty state copy reviewed</code></pre>`;

export function landingPage(docs: Doc[]): string {
  const format = docs.find((d) => d.file === 'format.md');
  const body = `<main id="content">
<div class="wrap hero">
<div class="hero-copy"><h1>Know what’s blocked.<br>Know who’s on it.</h1>
<p>Boardy is a kanban board for AI agents, kept in one markdown file. It knows what is ready, what is blocked, and which agent has gone quiet.</p>
<div class="actions"><a class="pill" href="#setup">Set up Boardy</a>${copyBox(INSTALL)}</div>
<div class="hero-skill"><a href="#skill">Add the Boardy skill</a> and your coding agent knows how to use it.</div></div>
<div class="hero-art">${WIRES}${mascot('claimed', 'Boardy, a small blue board with three coloured columns for hair, carrying a task card')}</div>
</div>
<section id="skill" class="wrap">${SKILL}</section>
<div class="wrap views">${tabs('Views', views)}</div>
<section id="features" class="wrap"><h2>The loop every agent follows</h2>
<p class="lead">Four commands. Each one locks the file, writes it safely and leaves a log entry or a longer lease behind.</p>
<ol class="loop">${LOOP.map(([color, name, text, cmd]) => `<li class="${color}"><h3>${name}</h3><p>${text}</p><code>boardy ${cmd}</code></li>`).join('')}</ol></section>
<section class="wrap"><h2>Know how each task is doing</h2>
<ul class="moods">${MOODS.map(([mood, name, text]) => `<li>${mascot(mood)}<div><h3>${name}</h3><p>${text}</p></div></li>`).join('')}</ul></section>
<section id="replay" class="wrap"><h2>Replay how the work got done</h2>
<p class="lead">The log remembers every claim, handover and finish. In Boardy’s graph view you can play it all back, or jump to any moment to see who was doing what.</p>${REPLAY}</section>
<section class="wrap"><div class="file">${EXAMPLE}<div><h2>The board is just a file</h2><p>Plain markdown in your repository. It diffs cleanly, goes through review, and reads fine without Boardy.</p>${format ? `<p><a href="docs/${format.page}">Read the format</a></p>` : ''}</div></div></section>
<section id="setup" class="wrap"><h2>Set up in a minute</h2>${tabs('Setup', setup)}</section>
<section id="docs" class="wrap"><h2>Documentation</h2>
<div class="doc-cards">${docs.map((d) => `<a class="doc-card" href="docs/${d.page}"><strong>${d.label}</strong><span>${d.summary}</span></a>`).join('')}</div></section>
<section id="faq" class="wrap"><h2>Questions</h2>${FAQ.map(([q, a]) => `<details class="faq"><summary>${q}</summary><p>${a}</p></details>`).join('')}</section>
<section class="wrap closing">${mascot('done')}<div><h2>Give your agents a board</h2>${copyBox(INSTALL)}</div></section>
</main>`;
  return layout({
    title: 'Boardy: a kanban board for AI agents',
    description:
      'A kanban board for AI agents, kept in one markdown file. Agents claim and finish tasks through a safe CLI while you watch the board live.',
    root: '',
    body,
    docs,
  });
}
