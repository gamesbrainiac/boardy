/**
 * Theme tokens. Public contract (hosts may set): --boardy-bg, --boardy-fg, --boardy-muted,
 * --boardy-accent, --boardy-border, --boardy-font-family, --boardy-font-size.
 * Each resolves: host-set --boardy-* value, then the --vscode-* mapping, then the
 * light/dark default (light-dark() follows prefers-color-scheme). Everything else is internal (--_*).
 */
import { css } from 'lit';

export const themeStyles = css`
  :host {
    color-scheme: light dark;
    --_bg: var(--boardy-bg, var(--vscode-editor-background, light-dark(#ffffff, #1e1e1e)));
    --_fg: var(--boardy-fg, var(--vscode-editor-foreground, light-dark(#1f2328, #d4d4d4)));
    --_muted: var(--boardy-muted, var(--vscode-descriptionForeground, light-dark(#59636e, #9da5ae)));
    --_border: var(--boardy-border, var(--vscode-panel-border, light-dark(#d1d9e0, #3c3c3c)));
    --_accent: var(--boardy-accent, var(--vscode-textLink-foreground, light-dark(#0969da, #4da3ff)));
    --_font-family: var(--boardy-font-family, var(--vscode-font-family, system-ui, sans-serif));
    --_font-size: var(--boardy-font-size, var(--vscode-font-size, 13px));
    --_warn: light-dark(#9a6700, #e3b341);
    --_card-bg: var(--vscode-sideBar-background, light-dark(#f6f8fa, #252526));
    --_error-bg: light-dark(#fdecea, #3b1d1b);
    --_error-fg: light-dark(#7b1d13, #f5b5ad);
    --_error-border: light-dark(#c0392b, #f0776b);
    --_warning-fg: light-dark(#6b4e00, #e3b341);
    --_chip-fg: light-dark(#ffffff, #111111);
    --_space: 8px;
    --_radius: 6px;
  }
`;
