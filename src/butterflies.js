(function () {
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const SIZE = 24;
  const PAD = 16;

  function createButterflyEl(id) {
    const el = document.createElement('div');
    el.className = 'butterfly';
    el.id = id;
    el.setAttribute('aria-hidden', 'true');
    el.innerHTML = `<svg viewBox="0 0 28 24" width="24" height="20" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path class="wing-left" d="M13 12C9 4 2 3 2 9c0 3 4 5 7 5-3 2-5 5-2 7 3 2 6-2 6-9z" fill="var(--butterfly-tint)" fill-opacity="0.82"/>
      <path class="wing-right" d="M15 12c4-8 11-9 11-3 0 3-4 5-7 5 3 2 5 5 2 7-3 2-6-2-6-9z" fill="var(--butterfly-tint)" fill-opacity="0.82"/>
      <line x1="14" y1="6" x2="14" y2="19" stroke="var(--text)" stroke-width="1.3" stroke-linecap="round"/>
    </svg>`;
    document.body.appendChild(el);
    return el;
  }

  function clampToViewport(x, y) {
    return {
      x: Math.max(PAD, Math.min(window.innerWidth - SIZE - PAD, x)),
      y: Math.max(PAD, Math.min(window.innerHeight - SIZE - PAD, y)),
    };
  }

  const butterflies = [
    {
      el: createButterflyEl('butterfly-1'),
      x: Math.max(PAD, window.innerWidth * 0.72),
      y: 150,
      vx: 0,
      vy: 0,
      offsetX: -28,
      offsetY: -22,
      seed: 1.7,
      speed: 0.022,
    },
    {
      el: createButterflyEl('butterfly-2'),
      x: Math.max(PAD, window.innerWidth * 0.25),
      y: 260,
      vx: 0,
      vy: 0,
      offsetX: 26,
      offsetY: 22,
      seed: 4.9,
      speed: 0.017,
    },
  ];

  let pointerX = null;
  let pointerY = null;

  function renderButterfly(b, angle) {
    const clamped = clampToViewport(b.x, b.y);
    b.x = clamped.x;
    b.y = clamped.y;
    b.el.style.transform = `translate3d(${b.x.toFixed(1)}px, ${b.y.toFixed(1)}px, 0) rotate(${angle.toFixed(1)}deg)`;
  }

  butterflies.forEach((b, idx) => renderButterfly(b, idx === 0 ? -8 : 8));

  window.addEventListener(
    'mousemove',
    (e) => {
      pointerX = e.clientX;
      pointerY = e.clientY;
    },
    { passive: true }
  );
  window.addEventListener(
    'touchstart',
    (e) => {
      const t = e.touches[0];
      if (t) {
        pointerX = t.clientX;
        pointerY = t.clientY;
      }
    },
    { passive: true }
  );
  window.addEventListener(
    'resize',
    () => {
      butterflies.forEach((b) => renderButterfly(b, 0));
    },
    { passive: true }
  );

  if (!reducedMotion) {
    let last = performance.now();
    function tick(now) {
      const dt = Math.min(48, Math.max(8, now - last));
      last = now;
      const t = now / 1000;

      butterflies.forEach((b, idx) => {
        if (document.hidden) return;
        const factor = dt / 16.67;

        // If cursor is known, gently drift toward cursor + organic wander; otherwise wander calmly
        const targetX =
          pointerX !== null
            ? pointerX + b.offsetX + Math.sin(t * 1.4 + b.seed) * 34
            : window.innerWidth * (idx === 0 ? 0.65 : 0.35) + Math.sin(t * 0.55 + b.seed) * 90;
        const targetY =
          pointerY !== null
            ? pointerY + b.offsetY + Math.cos(t * 1.8 + b.seed) * 28
            : window.innerHeight * (idx === 0 ? 0.32 : 0.58) + Math.cos(t * 0.7 + b.seed) * 70;

        const dx = targetX - (b.x + SIZE / 2);
        const dy = targetY - (b.y + SIZE / 2);

        b.vx = b.vx * 0.92 + dx * b.speed * 0.08 * factor;
        b.vy = b.vy * 0.92 + dy * b.speed * 0.08 * factor;

        // Subtle random flutter wobble
        b.x += b.vx + Math.sin(t * 3.1 + b.seed) * 0.45 * factor;
        b.y += b.vy + Math.cos(t * 2.6 + b.seed) * 0.4 * factor;

        const angle = Math.max(-18, Math.min(18, b.vx * 3.2));
        renderButterfly(b, angle);
      });

      requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  }
})();
