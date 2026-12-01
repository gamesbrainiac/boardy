/**
 * Theme tokens. Public contract (hosts may set): --boardy-bg, --boardy-fg, --boardy-muted,
 * --boardy-accent, --boardy-border, --boardy-font-family, --boardy-font-size.
 * Each resolves: host-set --boardy-* value, then the --vscode-* mapping, then the
 * light/dark default (light-dark() follows prefers-color-scheme). Everything else is internal (--_*).
 * State colours map to --vscode-charts-* when a VS Code theme provides them.
 */
import { css } from 'lit';

export const themeStyles = css`
  :host {
    color-scheme: light dark;
    --_bg: var(--boardy-bg, var(--vscode-editor-background, light-dark(#f6f7f9, #14171c)));
    --_fg: var(--boardy-fg, var(--vscode-editor-foreground, light-dark(#1c2230, #e4e7ec)));
    --_muted: var(--boardy-muted, var(--vscode-descriptionForeground, light-dark(#646c7b, #8a92a2)));
    --_border: var(--boardy-border, var(--vscode-panel-border, light-dark(#dce0e6, #2a2f38)));
    --_accent: var(--boardy-accent, var(--vscode-textLink-foreground, light-dark(#4c5fd5, #8b9bff)));
    --_font-family: var(
      --boardy-font-family,
      var(--vscode-font-family, system-ui, -apple-system, 'Segoe UI', sans-serif)
    );
    --_font-size: var(--boardy-font-size, var(--vscode-font-size, 13px));
    --_surface: var(
      --vscode-editorWidget-background,
      light-dark(#ffffff, color-mix(in srgb, var(--_bg), #fff 4%))
    );
    --_ready: var(--vscode-charts-green, light-dark(#0c8a6a, #3cc9a0));
    --_claimed: var(--vscode-charts-blue, light-dark(#4c5fd5, #8b9bff));
    --_review: var(--vscode-charts-purple, light-dark(#7a4fd8, #b197fc));
    --_blocked: var(--vscode-charts-red, light-dark(#d63a3a, #ff7b7b));
    --_stale: var(--vscode-charts-orange, light-dark(#b86e00, #f2b54a));
    --_critical: light-dark(#c2255c, #f06595);
    /* Text-safe variant of a state colour: pulled toward the foreground for AA contrast. */
    --_blocked-text: color-mix(in oklab, var(--_blocked) 72%, var(--_fg));
    --_error-bg: color-mix(in srgb, var(--_blocked) 10%, var(--_surface));
    --_error-fg: var(--_fg);
    --_error-border: var(--_blocked);
    --_warning-fg: color-mix(in oklab, var(--_stale) 55%, var(--_fg));
    --_chip-fg: light-dark(#ffffff, #14171c);
    --_space: 8px;
    --_radius: 6px;
  }
`;
