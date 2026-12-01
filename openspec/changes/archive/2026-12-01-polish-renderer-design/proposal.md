# Proposal

## Why

The renderer works, but it looks unfinished:
- Every column gets the same width, even empty ones, and the rightmost column is cut off.
- Cards jam the id and the title together and carry a heavy reveal button.
- The roster and the detail drawer sit below the whole board.
- The graph is a field of identical grey boxes.
- Dark mode has a white frame around the page.

People watch agents work through this view for long stretches, so its visual quality matters.

## What Changes

- A visual system for the renderer:
  - neutral light and dark palettes, plus state colours that always come with labels;
  - a raspberry critical-path accent;
  - a system-font type scale with tabular ids.

  The existing public `--boardy-*` tokens and their `--vscode-*` fallbacks are preserved. State colours map to `--vscode-charts-*` when a VS Code theme is present.
- **Agent threads.** Each agent's stable colour appears in three places: as the claimed card's left rail, as the timeline's vertical gutter thread, and as the graph node ring.
- **Board.** A sticky header shows a progress meter and a state legend. Columns are sized to their content, and empty columns collapse to a narrow strip. The column row scrolls inside its own container, so the page never scrolls sideways. Cards get clear hierarchy, and the reveal control is quiet until hover or focus.
- **Layout.** The roster becomes a right-hand rail on wide viewports and stacks on narrow ones. The detail drawer becomes a right-hand sheet.
- **Timeline.** Grouped under sticky day headings, with agent threads.
- **Graph.** Nodes get state rails, faded done nodes, a highlighted critical-path chain, and quieter edges.
- **Host pages.** `boardy view`, the VS Code webview and the JetBrains page get edge-to-edge backgrounds with no white frame.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

None. This is a presentation-only change. All existing requirements are unchanged and must keep passing: accessibility (axe, keyboard), no network access, the strict CSP, theming tokens, the bundle budget, performance, and stable updates.

## Impact

- `packages/renderer` styles and templates.
- Host page CSS in `packages/cli` (view), `packages/vscode` (webview HTML) and `packages/jetbrains` (index.html).
- Test steps that asserted exact old default colours.

## Out of scope

- New behaviour, new views, or bundled fonts (the CSP forbids network fonts).
