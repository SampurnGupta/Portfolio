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

  function getVisiblePerches() {
    const targets = Array.from(
      document.querySelectorAll('.section-heading, .entry-item')
    );
    const perches = [];
    for (const target of targets) {
      const r = target.getBoundingClientRect();
      if (r.bottom < 20 || r.top > window.innerHeight - 20) continue;
      // On desktop, perch just outside the right edge; on narrow screens, perch on the empty right side of headings
      const hasOuterRight = r.right + 12 < window.innerWidth - SIZE - PAD;
      if (!hasOuterRight && !target.classList.contains('section-heading')) continue;
      const rawX = hasOuterRight ? r.right + 6 : window.innerWidth - SIZE - PAD;
      const rawY = r.top + 2;
      perches.push({
        target,
        offsetX: rawX - r.left,
        offsetY: rawY - r.top,
        ...clampToViewport(rawX, rawY),
      });
    }
    if (perches.length === 0) {
      perches.push({ target: null, x: window.innerWidth - 52, y: 80 });
      perches.push({ target: null, x: PAD + 8, y: 180 });
    }
    return perches;
  }

  const butterflies = [
    { el: createButterflyEl('butterfly-1'), perch: null, x: 40, y: 120, flying: false, raf: 0 },
    { el: createButterflyEl('butterfly-2'), perch: null, x: 200, y: 260, flying: false, raf: 0 },
  ];

  function positionAt(b, x, y, angle = 0) {
    const clamped = clampToViewport(x, y);
    b.x = clamped.x;
    b.y = clamped.y;
    b.el.style.transform = `translate3d(${b.x.toFixed(1)}px, ${b.y.toFixed(1)}px, 0) rotate(${angle.toFixed(1)}deg)`;
  }

  function assignInitialPerches() {
    const perches = getVisiblePerches();
    butterflies.forEach((b, idx) => {
      const p = perches[idx % perches.length];
      b.perch = p;
      positionAt(b, p.x, p.y, idx === 0 ? -8 : 8);
    });
  }

  function followPerches() {
    const perches = getVisiblePerches();
    butterflies.forEach((b, idx) => {
      if (b.flying) return;
      if (b.perch && b.perch.target) {
        const r = b.perch.target.getBoundingClientRect();
        if (r.bottom >= 20 && r.top <= window.innerHeight - 20) {
          positionAt(b, r.left + b.perch.offsetX, r.top + b.perch.offsetY, idx === 0 ? -8 : 8);
          return;
        }
      }
      const fallback = perches[idx % perches.length];
      b.perch = fallback;
      positionAt(b, fallback.x, fallback.y, idx === 0 ? -8 : 8);
    });
  }

  function flyToNewPerch(b, otherB) {
    if (reducedMotion || b.flying) return;
    const perches = getVisiblePerches();
    const candidates = perches.filter(
      (p) => Math.hypot(p.x - b.x, p.y - b.y) > 50 && Math.hypot(p.x - otherB.x, p.y - otherB.y) > 35
    );
    const targetPerch = candidates[Math.floor(Math.random() * candidates.length)] || perches[0];
    b.perch = targetPerch;
    b.flying = true;
    b.el.classList.add('is-flying');

    const startX = b.x;
    const startY = b.y;
    const endX = targetPerch.x;
    const endY = targetPerch.y;
    const ctrlX = (startX + endX) / 2 + (Math.random() - 0.5) * 90;
    const ctrlY = Math.min(startY, endY) - (35 + Math.random() * 45);
    const duration = 680;
    const startTime = performance.now();

    function step(now) {
      const t = Math.min(1, (now - startTime) / duration);
      const ease = 1 - Math.pow(1 - t, 3);
      const inv = 1 - ease;
      const x = inv * inv * startX + 2 * inv * ease * ctrlX + ease * ease * endX;
      const y = inv * inv * startY + 2 * inv * ease * ctrlY + ease * ease * endY;
      const angle = (endX >= startX ? 12 : -12) * Math.sin(t * Math.PI);
      positionAt(b, x, y, angle);
      if (t < 1) {
        b.raf = requestAnimationFrame(step);
      } else {
        b.flying = false;
        b.el.classList.remove('is-flying');
      }
    }
    b.raf = requestAnimationFrame(step);
  }

  function handlePointer(clientX, clientY) {
    if (reducedMotion) return;
    butterflies.forEach((b, idx) => {
      const dist = Math.hypot(clientX - (b.x + SIZE / 2), clientY - (b.y + SIZE / 2));
      if (dist < 85) {
        flyToNewPerch(b, butterflies[1 - idx]);
      }
    });
  }

  window.addEventListener('mousemove', (e) => handlePointer(e.clientX, e.clientY), { passive: true });
  window.addEventListener(
    'touchstart',
    (e) => {
      const t = e.touches[0];
      if (t) handlePointer(t.clientX, t.clientY);
    },
    { passive: true }
  );
  window.addEventListener('scroll', followPerches, { passive: true });
  window.addEventListener('resize', followPerches, { passive: true });

  assignInitialPerches();

  // Playful autonomous hops so visitors notice the butterflies even without hovering
  if (!reducedMotion) {
    let turn = 0;
    setInterval(() => {
      if (document.hidden) return;
      const idx = turn % butterflies.length;
      turn += 1;
      flyToNewPerch(butterflies[idx], butterflies[1 - idx]);
    }, 3200);
  }
})();
