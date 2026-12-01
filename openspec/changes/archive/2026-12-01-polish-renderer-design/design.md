# Design

## Context

The renderer runs inside `boardy view`, the VS Code webviews and JCEF in JetBrains. Its constraints:
- No network, so system fonts only.
- A strict CSP, so no inline `style=` attributes. Use CSSOM or classes.
- It must inherit host themes.

Its audience is developers watching several AI agents work through a board. Its primary job is to show, at a glance, who is doing what, what is stuck, and what comes next.

## Principles

1. **One memorable thing: agent threads.** Each agent's stable colour, from the existing FNV hash with luminance clamped for contrast, appears as:
   - the left rail on a claimed card;
   - the gutter thread in the timeline;
   - the node ring in the graph.

   The roster acts as the legend. Everything else stays quiet.
2. Structure comes from spacing and 1px lines. No drop shadows, except on the drawer sheet, which floats above the board.
3. Colour is never the only signal. Every state colour comes with its text label.
4. No templated chrome: no all-caps eyebrows, no middle-dot meta strings, no monospace for small labels (monospace is reserved for code in the drawer), and no gradients.

## Tokens

The public `--boardy-*` tokens (`bg`, `fg`, `muted`, `accent`, `border`, `font-family`, `font-size`) keep their names and their `--vscode-*` fallback chains. Internal tokens are added beneath them.

| Role | Light | Dark |
|---|---|---|
| bg | `#F6F7F9` | `#14171C` |
| surface | `#FFFFFF` | `#1B1F26` |
| line | `#DCE0E6` | `#2A2F38` |
| fg | `#1C2230` | `#E4E7EC` |
| muted | `#646C7B` | `#8A92A2` |

State colours, light / dark:
- ready: `#0C8A6A` / `#3CC9A0`
- active (claimed): `#4C5FD5` / `#8B9BFF`
- review: `#7A4FD8` / `#B197FC`
- blocked: `#D63A3A` / `#FF7B7B`
- stale: `#B86E00` / `#F2B54A`
- done: muted

Critical path: `#C2255C` / `#F06595`.

When `--vscode-charts-*` variables are present, the state colours map to them. Every text-on-background pair must meet WCAG AA, and the axe audit enforces this.

**Type.** The face is `system-ui, -apple-system, "Segoe UI", sans-serif`. The scale is 12 / 13 / 15 / 20 px:
- 20 semibold for the title;
- 13 for card titles at weight 500, clamped to 2 lines;
- 12 muted for metadata.

Ids use semibold and `font-variant-numeric: tabular-nums`. Column names use sentence case. Line height is 1.35 for UI text and 1.55 for the drawer body.

## Layout

```
Title                        progress meter ███████░ 98/107   legend: ● ready 3 ● active 2 …
[Board | Timeline | Graph]                                    Lanes ( None | Group | Agent )
┌ columns (own horizontal scroll) ───────────────────────────┐ ┌ Agents rail (240px) ┐
│ empty cols: 140px strip   non-empty: 260–320px             │ │ ▌ chip name  status │
└─────────────────────────────────────────────────────────────┘ └─────────────────────┘
drawer: right sheet, 440px; overlays the content; Escape and focus behaviour unchanged
```

- **Header.** Sticky within the component.
- **Responsive.** Below 900px, the rail stacks under the board and the drawer goes full width.
- **Motion.** Only the drawer animates, sliding in over 160ms, and the animation is disabled under `prefers-reduced-motion`.
- **Focus.** A visible 2px ring in the accent colour, offset by 2px.

## Views

- **Cards.**
  - Rail colour: the agent colour when the card is claimed, otherwise the state colour at low emphasis.
  - Header row: id and the reveal icon button. The button is shown on hover or focus-within, but it is always present in the accessibility tree.
  - Then the title.
  - Footer: state badge (dot and label), group, agent chip, and acceptance progress when there is any.
  - Blocked cards list their blockers.
- **Timeline.**
  - Sticky UTC day headings.
  - Each entry shows the time in tabular figures, then the relative time, then the id, then the message.
  - A 2px agent-coloured thread runs in the left gutter.
- **Graph.**
  - Node: surface fill, a 3px state rail on the left, and an agent ring when the task is claimed.
  - Done nodes drop to 55% opacity.
  - Edges are muted at 1.25px. Critical-path edges and nodes use the critical colour at 2px.
  - Cycle edges are dashed.
  - The text labels are unchanged.

## Risks / Trade-offs

- [Tests asserted the old default colours] → Update those steps to assert tokens and roles, never weakening what the spec requires. Spec literals such as `#123456` and `#ff8800` must still hold.
- [Contrast on agent colours] → Clamp the agent hash luminance per theme. The axe audit checks the result.
