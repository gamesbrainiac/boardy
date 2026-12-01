# @boardy/renderer

A read-only live renderer for `.board.md` files. It ships as one Lit web component, `<boardy-board>`, in two builds:

- **ESM** (`dist/index.js`) for applications that bundle their own code.
- **IIFE** (`dist/boardy-renderer.iife.js` plus `dist/boardy-renderer.css`) for hosts such as the VS Code and JetBrains webviews and `boardy view`. It is a single script with no imports.

The renderer never edits a board. It does not make network requests, and it runs under a strict Content Security Policy.

## Embedding with ESM

Import the package once. This defines the `<boardy-board>` element.

```html
<boardy-board id="board"></boardy-board>

<script type="module">
  import '@boardy/renderer';

  const board = document.getElementById('board');
  board.source = `---
boardy: 1
title: Plan
---

### T-1 Write the spec
status: ready
`;
  board.now = '2026-12-01T12:00:00Z'; // optional; omit to use the live clock
</script>
```

Properties:

- `source` (string): board markdown, parsed with the board-format rules.
- `board` (parsed model): takes precedence over `source` when both are set.
- `now` (Date or ISO string): overrides the clock used for derived states such as `stale`. When it is unset, the component recomputes every 30 seconds.
- `uri` (string, optional): document URI echoed in reveal events.

In a Lit template, bind the properties with `.source=${text}` or `.board=${model}`.

## Views

`<boardy-board>` has three tabs: **Board**, **Timeline** and **Graph**. The tabs form a keyboard-accessible tablist: Left and Right arrows move between tabs, and Home and End jump to the first and last.

- **Board** is the column view. It has a **Lanes** control with three modes: None (the default), Group and Agent. Each lane shows every column in order. Lanes are ordered by first appearance in the file, and tasks without the grouping field go in a lane labelled "(none)", which comes last. Within the board, Up and Down move between cards in a column, Left and Right move to the nearest non-empty column, and PageUp and PageDown move between lanes. PageUp and PageDown land on the card in the same column in the nearest non-empty lane. If that column is empty there, they land on the first card of the lane.
- **Timeline** lists every task Log entry from the whole board, newest first, with a separator for each UTC day. Each entry shows the UTC time, a relative time computed from `now` (`30s ago`, `30m ago`, `5h ago`, `3d ago`), the agent, the task id and the message. Malformed log lines are left out. The Agent filter lists every agent on the board. The Group filter appears only when the board has groups. Activating an entry (Enter or Space) opens that task's drawer. The view shows up to 500 entries. A "Show more" button then adds the next 500.
- **Graph** draws tasks as nodes and dependencies as edges. Each arrow runs from a dependency to the task that depends on it. Layers run left to right by longest path from a source, and nodes are coloured by derived state.
  - **Critical path**: the longest chain, counted in tasks, of tasks that are not done, connected by dependencies. It is highlighted only when the chain has at least two tasks, so a board with no dependencies highlights nothing. Done and cancelled tasks break the chain. Ties go to the chain that comes first in the file.
  - **Cycles**: a dependency cycle is still drawn. One edge of each cycle is a back-edge, and it is drawn dashed in the warning colour. Layout ignores back-edges. Edges that point to unknown ids are omitted.
  - **Keyboard**: nodes are focusable in layer order. Arrow keys move focus (Down and Right go forward, Up and Left go back), Enter opens the node's drawer, and Space activates it.

The `view` property or attribute selects the active view: `board`, `timeline` or `graph`. The default is `board`. Any other value falls back to the Board view. The Board tab is then selected, and the attribute is left as the host wrote it.

```html
<boardy-board view="graph"></boardy-board>
```

When the user selects a tab, the component dispatches a bubbling, composed `boardy-view-change` CustomEvent with `detail: { view }`. Setting `view` from the host does not dispatch it. The renderer stores nothing. A host that wants the choice to survive a reload can save it itself:

```html
<boardy-board id="board"></boardy-board>

<script type="module">
  import '@boardy/renderer';

  const board = document.getElementById('board');
  const KEY = 'my-host:boardy-view';

  // Restore the saved view. Storage can throw in private windows, so fall back to Board.
  try {
    board.view = localStorage.getItem(KEY) ?? 'board';
  } catch {
    board.view = 'board';
  }

  // Save each view the user picks.
  board.addEventListener('boardy-view-change', (e) => {
    try {
      localStorage.setItem(KEY, e.detail.view);
    } catch {
      // Not saved; the view still works for this page load.
    }
  });
</script>
```

### Graph replay

The Graph view has a **Replay** button. It enters replay mode, which steps through the board's transition history, and **Exit replay** returns to the live board. The history comes from the transition messages in each task's Log (see [format.md](../../docs/format.md#13-transition-log-vocabulary-and-history)). Each step applies exactly one event, such as a claim, a move or a done. Stepping back undoes exactly one event.

The replay toolbar has these controls:

- **Step back** (‹) and **Step forward** (›).
- **Play** and **Pause**. Playback stops by itself at the last step.
- A **speed** radio group, 1×, 2× and 4×. These advance one step every 600 ms, 300 ms and 150 ms.
- A **scrubber**, a slider over the steps. Drag it, or focus it and use the keys below. The readout shows the step number, the event's UTC timestamp and a description such as "T-001 claimed by a".

Keys, when the replay toolbar has focus:

- **Space** plays and pauses. On a speed button, Space selects that speed instead.
- **ArrowLeft** and **ArrowRight** step back and forward.

Keys, when the scrubber has focus:

- **ArrowLeft** and **ArrowDown** step back. **ArrowRight** and **ArrowUp** step forward.
- **Home** goes to step 0 and **End** goes to the last step.

The header follows replay. Its counts show the replayed states, and it is labelled "Replaying".

Before a task's first event, it is **not started**: it has a dashed outline and is faded. A task with unknown history (no transition events) is shown as done from the start, with the tag "finished before history began". The critical path is recomputed at every step. Tasks that are not started still count as remaining work.

When the page reports `prefers-reduced-motion: reduce`, state changes do not animate. Playback still advances at the same speed.

Replay is read-only. It never edits the board and writes nothing. If the board file changes while replay is on, the history is recomputed and the current step is clamped; replay stays on.

## Agent roster

The roster lists the board's registered agents. An agent with a recorded `tokens` count shows it under its name in compact form: `950 tokens`, `12.3k tokens` or `1.8M tokens`. Under 1,000 the figure is exact. Above that it is rounded to one decimal place, and a trailing `.0` is dropped. The entry's accessible name carries the exact count, such as `1,834,221 tokens`, so screen readers do not hear the rounded figure. An agent with no recorded count shows no token figure.

## IIFE and host protocol

Load the stylesheet and the script. The script installs `window.boardy` and listens for messages. It updates the first `<boardy-board>` on the page.

```html
<link rel="stylesheet" href="boardy-renderer.css" />
<script src="boardy-renderer.iife.js"></script>
```

Update the board from the host in either of two ways:

```js
// 1. Global function. The optional uri is echoed in reveal events.
window.boardy.update(text, { uri: 'file:///work/plan.board.md' });
```

```js
// 2. postMessage. Any other message shape is ignored.
window.postMessage({ type: 'boardy/update', text, uri: 'file:///work/plan.board.md' }, '*');
```

When the user activates a card's "reveal in source" action, the component:

1. Dispatches a bubbling, composed `boardy-reveal` CustomEvent on `<boardy-board>` with `detail: { taskId, line, uri? }`. `line` is the 1-based line of the task heading.
2. Forwards the same payload to the host as `{ type: 'boardy/reveal', taskId, line, uri? }`. It sends the message to `window.parent` when the page is framed, and to the VS Code API when one is present.

```js
document.querySelector('boardy-board').addEventListener('boardy-reveal', (e) => {
  const { taskId, line, uri } = e.detail;
  console.log('reveal', taskId, line, uri);
});
```

VS Code API caching: `acquireVsCodeApi()` throws if it is called twice. The bundle calls it once, caches the result, and reuses it for every reveal. Your host code must not call it again, or it should store and reuse the object it already has.

## Theming tokens

The public contract is the seven tokens below. Hosts may set them on `:root` or on `boardy-board`. A host-set value overrides both the default and the `--vscode-*` mapping.

| Token                  | Default chain (when not host-set)                                   |
| ---------------------- | ------------------------------------------------------------------- |
| `--boardy-bg`          | `--vscode-editor-background`, then light/dark `#ffffff` / `#1e1e1e` |
| `--boardy-fg`          | `--vscode-editor-foreground`, then `#1f2328` / `#d4d4d4`            |
| `--boardy-muted`       | `--vscode-descriptionForeground`, then `#59636e` / `#9da5ae`        |
| `--boardy-accent`      | `--vscode-textLink-foreground`, then `#0969da` / `#4da3ff`          |
| `--boardy-border`      | `--vscode-panel-border`, then `#d1d9e0` / `#3c3c3c`                 |
| `--boardy-font-family` | `--vscode-font-family`, then `system-ui, sans-serif`                |
| `--boardy-font-size`   | `--vscode-font-size`, then `13px`                                   |

Light and dark defaults follow `prefers-color-scheme` through `light-dark()`. The fallback chain is therefore: host `--boardy-*`, then `--vscode-*`, then the built-in default.

```css
:root {
  --boardy-accent: #ff8800; /* overrides the VS Code link color and the default */
}
```

## Content Security Policy

The bundle is written for this policy:

```
default-src 'none';
script-src 'nonce-<n>';
style-src 'nonce-<n>' 'unsafe-inline';
```

- **No inline style attributes.** A `style="..."` attribute is blocked by a nonce-based `style-src`. Set styles through the CSSOM instead, for example `el.style.setProperty('--chip-color', ...)`. Custom properties and style writes made from script are allowed.
- **Scripts carry a nonce.** Load `boardy-renderer.iife.js` with `<script nonce="<n>" src="...">`. Inline `<script>` blocks and inline event handlers (`onclick="..."`) are not allowed, and neither are `eval` and `new Function`.
- **`connect-src` is needed only for SSE.** The bundle itself makes no requests, so the policy does not need `connect-src` for the renderer. Add `connect-src 'self'` (or the matching origin) only when the host streams updates over `EventSource`, as `boardy view` does for live updates. The renderer's own test harness uses `default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'`, which satisfies the same rules.
- **No network access.** Images in task bodies render as alt-text placeholders and are never loaded. Links are rendered only for `http`, `https` and `mailto`.
