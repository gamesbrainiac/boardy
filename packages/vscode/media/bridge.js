// Webview-side bridge: host messages -> window.boardy, renderer events -> host.
(() => {
  const vscode = acquireVsCodeApi();
  window.addEventListener('message', (event) => {
    const msg = event.data;
    if (!msg || typeof msg.type !== 'string') return;
    const root = document.getElementById('boardy-root');
    if (msg.type === 'update') window.boardy?.update(msg.text);
    else if (msg.type === 'deleted' && root) root.textContent = 'file deleted';
    else if (msg.type === 'theme') document.body.dataset.theme = msg.kind;
  });
  window.addEventListener('boardy-reveal', (event) => {
    const d = event.detail ?? {};
    vscode.postMessage({ type: 'boardy/reveal', taskId: d.taskId, line: d.line, uri: d.uri });
  });
  vscode.postMessage({ type: 'ready' });
})();
