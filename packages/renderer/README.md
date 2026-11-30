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
