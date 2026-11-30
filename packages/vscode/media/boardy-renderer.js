// Stub renderer bundle exposing the same `window.boardy` contract as @boardy/renderer.
// Replaced by the real IIFE bundle in a later task.
(() => {
  const root = document.getElementById('boardy-root');
  window.boardy = {
    update(text) {
      if (root) root.textContent = `${String(text).split('\n').length} lines`;
    },
  };
})();
