// Webview-side bridge: the only place that handles host messages. It owns the single
// acquireVsCodeApi() call; @boardy/renderer reuses it through the shim below, so the API is
// acquired exactly once. Renderer reveal events are forwarded by the renderer itself.
(() => {
  const vscode = acquireVsCodeApi();
  // Explicit hand-off: @boardy/renderer reads window.boardyVsCodeApi before ever calling
  // acquireVsCodeApi itself (a second call throws). The re-assignment below is a fallback only.
  window.boardyVsCodeApi = vscode;
  try {
    window.acquireVsCodeApi = () => vscode;
  } catch {
    // non-writable in some webview builds; the hand-off above covers it
  }
  const status = document.getElementById('boardy-status');
  const board = document.querySelector('boardy-board');
  window.addEventListener('message', (event) => {
    const msg = event.data;
    if (!msg || typeof msg.type !== 'string') return;
    if (msg.type === 'update') {
      if (status) status.hidden = true;
      if (board) board.hidden = false;
      window.boardy?.update(msg.text, { uri: msg.uri });
    } else if (msg.type === 'deleted') {
      if (board) board.hidden = true;
      if (status) {
        status.textContent = 'File deleted';
        status.hidden = false;
      }
    } else if (msg.type === 'theme') {
      document.body.dataset.theme = msg.kind;
    }
  });
  vscode.postMessage({ type: 'ready' });
})();
