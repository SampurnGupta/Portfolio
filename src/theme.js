(function () {
  const STORAGE_KEY = 'portfolio-season';
  const cfg = window.__SEASON_CONFIG__ || {};
  const order = Array.isArray(cfg.order) ? cfg.order : ['winter', 'spring', 'summer', 'monsoon', 'autumn'];
  const ICONS = {
    winter: '❄️',
    spring: '🌸',
    summer: '☀️',
    monsoon: '🌧️',
    autumn: '🍂',
  };

  const chooser = document.getElementById('season-chooser');
  const thumb = document.getElementById('season-thumb');
  const labelEl = document.getElementById('season-label');

  function getInitialSeason() {
    const params = new URLSearchParams(window.location.search);
    const paramSeason = params.get('season');
    if (paramSeason && order.includes(paramSeason)) return paramSeason;

    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved && order.includes(saved)) return saved;
    } catch {
      // Ignore storage restrictions
    }

    const month = String(new Date().getMonth());
    const mapped = cfg.defaultByMonth?.[month];
    return mapped && order.includes(mapped) ? mapped : 'summer';
  }

  function applySeason(season, { persist = true, pop = false } = {}) {
    if (!order.includes(season)) return;
    const idx = order.indexOf(season);
    document.documentElement.setAttribute('data-season', season);

    if (chooser) chooser.style.setProperty('--season-idx', String(idx));
    if (thumb) {
      thumb.textContent = ICONS[season] || '🌿';
      if (pop) {
        thumb.classList.remove('is-pop');
        void thumb.offsetWidth;
        thumb.classList.add('is-pop');
      }
    }
    if (labelEl) {
      labelEl.textContent = cfg.items?.[season]?.label || season;
    }

    if (persist) {
      try {
        localStorage.setItem(STORAGE_KEY, season);
      } catch {
        // Ignore storage restrictions
      }
    }

    const buttons = document.querySelectorAll('.season-btn[data-season]');
    buttons.forEach((btn) => {
      const isSelected = btn.getAttribute('data-season') === season;
      btn.setAttribute('aria-checked', String(isSelected));
      btn.tabIndex = isSelected ? 0 : -1;
    });

    window.dispatchEvent(new CustomEvent('seasonchange', { detail: { season } }));
  }

  if (chooser) {
    const buttons = Array.from(chooser.querySelectorAll('.season-btn[data-season]'));
    buttons.forEach((btn, idx) => {
      btn.addEventListener('click', () => {
        const s = btn.getAttribute('data-season');
        if (s) applySeason(s, { persist: true, pop: true });
      });

      btn.addEventListener('keydown', (e) => {
        let nextIdx = -1;
        if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
          nextIdx = (idx + 1) % buttons.length;
        } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
          nextIdx = (idx - 1 + buttons.length) % buttons.length;
        } else if (e.key === 'Home') {
          nextIdx = 0;
        } else if (e.key === 'End') {
          nextIdx = buttons.length - 1;
        }
        if (nextIdx !== -1) {
          e.preventDefault();
          const nextBtn = buttons[nextIdx];
          const s = nextBtn.getAttribute('data-season');
          nextBtn.focus();
          if (s) applySeason(s, { persist: true, pop: true });
        }
      });
    });

    let dragging = false;
    const pickFromPointer = (clientX) => {
      const rect = chooser.getBoundingClientRect();
      const rel = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
      const idx = Math.min(order.length - 1, Math.floor(rel * order.length));
      const s = order[idx];
      if (s && s !== document.documentElement.getAttribute('data-season')) {
        applySeason(s, { persist: true, pop: true });
      }
    };
    chooser.addEventListener('pointerdown', (e) => {
      dragging = true;
      chooser.classList.add('is-dragging');
      if (e.pointerType === 'touch') pickFromPointer(e.clientX);
    });
    window.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      pickFromPointer(e.clientX);
    });
    window.addEventListener('pointerup', () => {
      if (!dragging) return;
      dragging = false;
      chooser.classList.remove('is-dragging');
    });
  }

  const initial = document.documentElement.getAttribute('data-season') || getInitialSeason();
  applySeason(initial, { persist: false, pop: false });
})();
