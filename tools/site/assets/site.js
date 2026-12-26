// Enhancements only: without this file every tab panel is visible and the command can be selected.
for (const root of document.querySelectorAll('[data-tabs]')) {
  const tabs = [...root.querySelectorAll('[role="tab"]')];
  const select = (active) => {
    for (const tab of tabs) {
      const on = tab === active;
      tab.setAttribute('aria-selected', String(on));
      tab.tabIndex = on ? 0 : -1;
      document.getElementById(tab.getAttribute('aria-controls')).hidden = !on;
    }
  };
  tabs.forEach((tab, i) => {
    tab.addEventListener('click', () => select(tab));
    tab.addEventListener('keydown', (event) => {
      const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
      if (!step) return;
      const next = tabs[(i + step + tabs.length) % tabs.length];
      select(next);
      next.focus();
    });
  });
  root.querySelector('[role="tablist"]').hidden = false;
  select(tabs[0]);
}

if (navigator.clipboard) {
  for (const button of document.querySelectorAll('[data-copy]')) {
    button.hidden = false;
    button.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(button.dataset.copy);
        button.textContent = 'Copied';
      } catch {
        button.textContent = 'Copy failed';
      }
      setTimeout(() => {
        button.textContent = 'Copy';
      }, 2000);
    });
  }
}

// The recording loops, so it can be stopped. Reduced motion starts on the still image.
for (const root of document.querySelectorAll('[data-replay]')) {
  const image = root.querySelector('img');
  const button = root.querySelector('button');
  const recording = image.getAttribute('src');
  let playing = !matchMedia('(prefers-reduced-motion: reduce)').matches;
  const label = () => {
    button.textContent = playing ? 'Pause' : 'Play';
  };
  button.addEventListener('click', () => {
    playing = !playing;
    root.querySelector('source')?.remove();
    image.src = playing ? recording : image.dataset.still;
    label();
  });
  label();
  button.hidden = false;
}

// The table of contents starts open for wide screens; on narrow ones it would push the page down.
if (matchMedia('(max-width: 1100px)').matches) {
  document.querySelector('.toc')?.removeAttribute('open');
}
