/** Host protocol for the IIFE bundle: update in, reveal out. */
interface BoardElement extends HTMLElement {
  source: string;
  board: unknown;
  uri: string | undefined;
}
interface VsCodeApi {
  postMessage(message: unknown): void;
}
type Win = Window & { acquireVsCodeApi?: () => VsCodeApi; boardyVsCodeApi?: VsCodeApi };

let vscodeApi: VsCodeApi | null | undefined;

/**
 * VS Code throws on a second acquireVsCodeApi() call, so acquire once and cache. A host bridge
 * that already acquired the API hands it over as `window.boardyVsCodeApi`; prefer that, since
 * re-assigning `window.acquireVsCodeApi` is not guaranteed to be possible in every webview.
 */
export function getVsCodeApi(win: Win): VsCodeApi | null {
  if (vscodeApi === undefined && win.boardyVsCodeApi) vscodeApi = win.boardyVsCodeApi;
  if (vscodeApi === undefined) {
    try {
      vscodeApi = typeof win.acquireVsCodeApi === 'function' ? win.acquireVsCodeApi() : null;
    } catch {
      vscodeApi = null;
    }
  }
  return vscodeApi;
}

function update(text: string, opts?: { uri?: string | undefined }): void {
  const el = document.querySelector<BoardElement>('boardy-board');
  if (!el) return;
  el.board = undefined;
  el.uri = opts?.uri;
  el.source = text;
}

function isUpdateMessage(d: unknown): d is { type: 'boardy/update'; text: string; uri?: string } {
  if (typeof d !== 'object' || d === null) return false;
  const m = d as Record<string, unknown>;
  return (
    m.type === 'boardy/update' &&
    typeof m.text === 'string' &&
    (m.uri === undefined || typeof m.uri === 'string')
  );
}

function forwardReveal(e: Event): void {
  const d = (e as CustomEvent<{ taskId: string; line: number; uri?: string }>).detail;
  const message = { type: 'boardy/reveal', ...d };
  const win = window as Win;
  if (window.parent !== window) window.parent.postMessage(message, '*');
  getVsCodeApi(win)?.postMessage(message);
}

export function installHost(): void {
  const w = window as unknown as { boardy?: { update: typeof update } };
  w.boardy = { ...w.boardy, update };
  window.addEventListener('message', (e: MessageEvent) => {
    if (isUpdateMessage(e.data)) update(e.data.text, { uri: e.data.uri });
  });
  window.addEventListener('boardy-reveal', forwardReveal);
}
