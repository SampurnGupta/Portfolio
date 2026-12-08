(function () {
  const SVG_NS = 'http://www.w3.org/2000/svg';
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function seededRandom(seed) {
    let s = seed % 2147483647;
    if (s <= 0) s += 2147483646;
    return function () {
      s = (s * 16807) % 2147483647;
      return (s - 1) / 2147483646;
    };
  }

  function el(tag, attrs = {}) {
    const node = document.createElementNS(SVG_NS, tag);
    for (const [k, v] of Object.entries(attrs)) {
      node.setAttribute(k, String(v));
    }
    return node;
  }

  function addStem(svg, x1, y1, cx, cy, x2, y2, delayMs, animate) {
    const d = `M ${x1.toFixed(1)} ${y1.toFixed(1)} Q ${cx.toFixed(1)} ${cy.toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}`;
    const path = el('path', {
      d,
      fill: 'none',
      stroke: 'var(--stem)',
      'stroke-width': '1.6',
      'stroke-linecap': 'round',
      class: animate ? 'garden-stem is-animated' : 'garden-stem',
    });
    if (animate) {
      const len = Math.hypot(x2 - x1, y2 - y1) * 1.35 + 10;
      path.style.setProperty('--stem-len', String(Math.ceil(len)));
      path.style.setProperty('--delay', `${delayMs}ms`);
    }
    svg.appendChild(path);
  }

  function addLeaf(svg, x, y, angleDeg, scale, delayMs, animate) {
    const g = el('g', {
      transform: `translate(${x.toFixed(1)}, ${y.toFixed(1)}) rotate(${angleDeg.toFixed(1)}) scale(${scale.toFixed(2)})`,
      class: animate ? 'garden-leaf is-animated' : 'garden-leaf',
    });
    if (animate) g.style.setProperty('--delay', `${delayMs}ms`);
    const leaf = el('path', {
      d: 'M 0 0 C 4 -5, 11 -4, 14 0 C 11 4, 4 5, 0 0 Z',
      fill: 'var(--stem)',
      opacity: '0.85',
    });
    g.appendChild(leaf);
    svg.appendChild(g);
  }

  function addBloom(svg, x, y, radius, useAlt, delayMs, animate) {
    const g = el('g', {
      transform: `translate(${x.toFixed(1)}, ${y.toFixed(1)})`,
      class: animate ? 'garden-bloom is-animated' : 'garden-bloom',
    });
    if (animate) g.style.setProperty('--delay', `${delayMs}ms`);

    const fillColor = useAlt ? 'var(--bloom-2)' : 'var(--bloom-1)';
    const petalCount = 5;
    for (let i = 0; i < petalCount; i++) {
      const angle = (i * 360) / petalCount;
      const rad = (angle * Math.PI) / 180;
      const px = Math.cos(rad) * (radius * 0.48);
      const py = Math.sin(rad) * (radius * 0.48);
      g.appendChild(
        el('circle', {
          cx: px.toFixed(1),
          cy: py.toFixed(1),
          r: (radius * 0.52).toFixed(1),
          fill: fillColor,
          opacity: '0.92',
        })
      );
    }
    g.appendChild(
      el('circle', {
        cx: '0',
        cy: '0',
        r: (radius * 0.34).toFixed(1),
        fill: useAlt ? 'var(--bloom-1)' : 'var(--bloom-2)',
      })
    );
    svg.appendChild(g);
  }

  function measureCharAnchors(headingEl, hostRect) {
    const anchors = [];
    const walker = document.createTreeWalker(headingEl, NodeFilter.SHOW_TEXT);
    const range = document.createRange();
    let node;
    while ((node = walker.nextNode())) {
      const text = node.textContent || '';
      for (let i = 0; i < text.length; i++) {
        if (/\s/.test(text[i])) continue;
        range.setStart(node, i);
        range.setEnd(node, i + 1);
        const rects = range.getClientRects();
        if (rects.length > 0) {
          const r = rects[0];
          anchors.push({
            char: text[i],
            left: r.left - hostRect.left,
            right: r.right - hostRect.left,
            top: r.top - hostRect.top,
            bottom: r.bottom - hostRect.top,
            cx: (r.left + r.right) / 2 - hostRect.left,
            cy: (r.top + r.bottom) / 2 - hostRect.top,
          });
        }
      }
    }
    return anchors;
  }

  function growNameGarden(animate = true) {
    const heading = document.getElementById('garden-name');
    const wrap = heading?.closest('.name-wrap');
    if (!heading || !wrap) return;

    const existing = wrap.querySelector('svg.garden-svg');
    if (existing) existing.remove();

    const wrapRect = wrap.getBoundingClientRect();
    if (wrapRect.width === 0) return;

    const anchors = measureCharAnchors(heading, wrapRect);
    if (anchors.length === 0) return;

    const svg = el('svg', {
      class: 'garden-svg',
      'aria-hidden': 'true',
      width: Math.ceil(wrapRect.width),
      height: Math.ceil(wrapRect.height),
      viewBox: `0 0 ${Math.ceil(wrapRect.width)} ${Math.ceil(wrapRect.height)}`,
    });

    const rand = seededRandom(4219);
    const shouldAnimate = animate && !reducedMotion;

    anchors.forEach((a, idx) => {
      // Sprout from outer top or bottom edge of selected letters
      if (idx % 2 !== 0 && idx !== anchors.length - 1) return;
      const goUp = idx % 3 !== 1;
      const startX = a.cx + (rand() - 0.5) * 4;
      const startY = goUp ? a.top + 2 : a.bottom - 2;
      const dx = (rand() - 0.5) * 26;
      const dy = goUp ? -(12 + rand() * 14) : 5 + rand() * 5;
      const endX = startX + dx;
      const endY = startY + dy;
      const ctrlX = startX + dx * 0.4 + (rand() - 0.5) * 14;
      const ctrlY = startY + dy * 0.65;
      const delay = Math.min(900, idx * 65);

      addStem(svg, startX, startY, ctrlX, ctrlY, endX, endY, delay, shouldAnimate);

      const midX = (startX + endX) / 2;
      const midY = (startY + endY) / 2;
      const leafAngle = (Math.atan2(dy, dx) * 180) / Math.PI + (rand() > 0.5 ? 40 : -40);
      addLeaf(svg, midX, midY, leafAngle, 0.75 + rand() * 0.25, delay + 250, shouldAnimate);

      if (idx % 4 === 0 || idx === anchors.length - 1) {
        addBloom(svg, endX, endY, 4.4 + rand() * 2.2, idx % 3 === 0, delay + 450, shouldAnimate);
      } else if (goUp && idx % 2 === 0) {
        // Delicate curled tendril on non-blooming upward stems
        const tendril = el('path', {
          d: `M ${endX.toFixed(1)} ${endY.toFixed(1)} c 4 -4, 8 0, 5 4 c -2 2, -4 0, -3 -2`,
          fill: 'none',
          stroke: 'var(--stem)',
          'stroke-width': '1.2',
          'stroke-linecap': 'round',
          class: shouldAnimate ? 'garden-leaf is-animated' : 'garden-leaf',
        });
        if (shouldAnimate) tendril.style.setProperty('--delay', `${delay + 400}ms`);
        svg.appendChild(tendril);
      }
    });

    wrap.insertBefore(svg, heading);
  }

  function growBorderGarden(containerEl, animate = true) {
    if (!containerEl) return;
    const existing = containerEl.querySelector('svg.garden-border-svg');
    if (existing) existing.remove();

    const rect = containerEl.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;

    const svg = el('svg', {
      class: 'garden-svg garden-border-svg',
      'aria-hidden': 'true',
      width: Math.ceil(rect.width),
      height: Math.ceil(rect.height),
      viewBox: `0 0 ${Math.ceil(rect.width)} ${Math.ceil(rect.height)}`,
    });

    const rand = seededRandom(9001);
    const shouldAnimate = animate && !reducedMotion;

    // Grow vines from the four corners and mid-edges outward
    const points = [
      { x: 12, y: 0, dx: -14, dy: -16 },
      { x: rect.width * 0.35, y: 0, dx: 10, dy: -15 },
      { x: rect.width - 14, y: 0, dx: 14, dy: -16 },
      { x: rect.width, y: rect.height * 0.5, dx: 18, dy: -10 },
      { x: rect.width - 14, y: rect.height, dx: 12, dy: 16 },
      { x: 14, y: rect.height, dx: -12, dy: 16 },
      { x: 0, y: rect.height * 0.55, dx: -18, dy: -8 },
    ];

    points.forEach((p, idx) => {
      const endX = p.x + p.dx;
      const endY = p.y + p.dy;
      const ctrlX = p.x + p.dx * 0.4 + (rand() - 0.5) * 10;
      const ctrlY = p.y + p.dy * 0.6;
      const delay = idx * 90;
      addStem(svg, p.x, p.y, ctrlX, ctrlY, endX, endY, delay, shouldAnimate);
      addLeaf(svg, (p.x + endX) / 2, (p.y + endY) / 2, idx * 45, 0.8, delay + 200, shouldAnimate);
      addBloom(svg, endX, endY, 4.5, idx % 2 === 0, delay + 350, shouldAnimate);
    });

    containerEl.appendChild(svg);
  }

  window.PortfolioGarden = { growNameGarden, growBorderGarden };

  function init() {
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(() => growNameGarden(true));
    } else {
      growNameGarden(true);
    }
  }

  let resizeTimer = 0;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => growNameGarden(false), 180);
  });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
