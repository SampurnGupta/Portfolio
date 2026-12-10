(function () {
  const SESSION_KEY = 'portfolio-welcome-seen';
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const lines = Array.isArray(window.__TERMINAL_LINES__) ? window.__TERMINAL_LINES__ : [];

  if (reducedMotion || lines.length === 0) {
    document.documentElement.classList.remove('has-welcome-pending');
    return;
  }
  try {
    if (sessionStorage.getItem(SESSION_KEY) === '1') {
      document.documentElement.classList.remove('has-welcome-pending');
      return;
    }
  } catch {
    // Continue if sessionStorage is unavailable
  }

  const overlay = document.createElement('div');
  overlay.id = 'terminal-welcome';
  overlay.className = 'terminal-welcome';
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');
  overlay.setAttribute('aria-label', 'Terminal welcome');

  const box = document.createElement('div');
  box.className = 'terminal-box';

  const body = document.createElement('div');
  body.className = 'terminal-body';
  box.appendChild(body);

  const skipBtn = document.createElement('button');
  skipBtn.type = 'button';
  skipBtn.id = 'terminal-skip';
  skipBtn.className = 'terminal-skip';
  skipBtn.textContent = 'skip →';
  box.appendChild(skipBtn);

  overlay.appendChild(box);
  document.body.appendChild(overlay);

  let closed = false;
  const timers = [];

  function closeWelcome() {
    if (closed) return;
    closed = true;
    timers.forEach(clearTimeout);
    window.removeEventListener('keydown', onKeySkip);
    try {
      sessionStorage.setItem(SESSION_KEY, '1');
    } catch {
      // Ignore storage errors
    }
    overlay.classList.add('is-closing');
    document.documentElement.classList.remove('has-welcome-pending');
    setTimeout(() => {
      overlay.remove();
      window.dispatchEvent(new CustomEvent('welcomeclosed'));
    }, 240);
  }

  function onKeySkip() {
    closeWelcome();
  }

  skipBtn.addEventListener('click', closeWelcome);
  overlay.addEventListener('click', closeWelcome);
  window.addEventListener('keydown', onKeySkip, { once: true });

  // Grow layered Type Garden waves from terminal border to fill the screen
  requestAnimationFrame(() => {
    if (window.PortfolioGarden && typeof window.PortfolioGarden.initTerminalGarden === 'function') {
      window.PortfolioGarden.initTerminalGarden(box, overlay);
    }
  });

  // Total sequence runs ~2.9s typing + ~2.5s reading pause = ~5.4s
  let elapsed = 80;
  lines.forEach((pair) => {
    const cmdLine = document.createElement('div');
    cmdLine.className = 'terminal-cmd';
    body.appendChild(cmdLine);

    const cmdText = String(pair.cmd || '');
    for (let i = 0; i < cmdText.length; i++) {
      const ch = cmdText[i];
      timers.push(
        setTimeout(() => {
          if (!closed) cmdLine.textContent += ch;
        }, elapsed)
      );
      elapsed += 22;
    }

    elapsed += 120;
    const outLine = document.createElement('div');
    outLine.className = 'terminal-out';
    body.appendChild(outLine);
    const outText = String(pair.out || '');
    for (let j = 0; j < outText.length; j++) {
      const ch = outText[j];
      timers.push(
        setTimeout(() => {
          if (!closed) outLine.textContent += ch;
        }, elapsed)
      );
      elapsed += 12;
    }
    elapsed += 240;
  });

  // Wait for user click/tap/keypress to enter (no auto-redirect)
  timers.push(
    setTimeout(() => {
      if (!closed) {
        skipBtn.textContent = 'click or press any key to enter →';
      }
    }, elapsed + 150)
  );
})();
