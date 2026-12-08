(function () {
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const FONT = '"Newsreader", Georgia, serif';

  function getPalette() {
    const cs = getComputedStyle(document.documentElement);
    return {
      red: cs.getPropertyValue('--bloom-1').trim() || '#FF1400',
      blue: cs.getPropertyValue('--stem').trim() || '#3257FF',
      line: cs.getPropertyValue('--bloom-2').trim() || '#FFB4A8',
      text: cs.getPropertyValue('--text').trim() || '#FFFFFF',
      vein: cs.getPropertyValue('--bg').trim() || '#000000',
    };
  }

  function h(n) { const x = Math.sin(n) * 43758.5453; return x - Math.floor(x); }
  function spr(t, k = 7, w = 16) { if (t <= 0) return 0; return 1 - Math.exp(-t * k) * Math.cos(t * w); }
  function eo(t) { if (t <= 0) return 0; if (t >= 1) return 1; return 1 - Math.pow(1 - t, 3); }
  function rng(seed) {
    let s = seed | 0;
    return () => {
      s = (s + 0x6D2B79F5) | 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function bez(a, b, c, d, n) {
    const P = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n, u = 1 - t;
      P.push([
        u * u * u * a[0] + 3 * u * u * t * b[0] + 3 * u * t * t * c[0] + t * t * t * d[0],
        u * u * u * a[1] + 3 * u * u * t * b[1] + 3 * u * t * t * c[1] + t * t * t * d[1],
      ]);
    }
    return P;
  }
  function at(P, u) {
    const n = P.length;
    const i = Math.min(n - 2, Math.max(1, Math.round(u * (n - 1))));
    return [P[i], Math.atan2(P[i + 1][1] - P[i - 1][1], P[i + 1][0] - P[i - 1][0])];
  }
  function jit(id, f, amp) {
    if (!amp) return [0, 0, 0];
    return [(h(id * 1.37 + f * 7.13) * 2 - 1) * amp, (h(id * 2.71 + f * 3.11) * 2 - 1) * amp, (h(id * 5.3 + f * 1.7) * 2 - 1) * 0.035];
  }
  function drawPath(c, p, closed) {
    const n = p.length; if (n < 2) return;
    const m = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    if (closed) {
      const s = m(p[n - 1], p[0]); c.moveTo(s[0], s[1]);
      for (let i = 0; i < n; i++) { const q = m(p[i], p[(i + 1) % n]); c.quadraticCurveTo(p[i][0], p[i][1], q[0], q[1]); }
      c.closePath();
    } else {
      c.moveTo(p[0][0], p[0][1]);
      for (let i = 1; i < n - 1; i++) { const q = m(p[i], p[i + 1]); c.quadraticCurveTo(p[i][0], p[i][1], q[0], q[1]); }
      c.lineTo(p[n - 1][0], p[n - 1][1]);
    }
  }
  function makeBackend(g) {
    return {
      fill: (p, col) => { g.beginPath(); drawPath(g, p, true); g.fillStyle = col; g.fill(); },
      stroke: (p, col, w) => { g.beginPath(); drawPath(g, p, false); g.strokeStyle = col; g.lineWidth = w; g.lineCap = 'round'; g.lineJoin = 'round'; g.stroke(); },
      text: (ch, x, y, S, col) => { g.font = `700 ${S}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.fillStyle = col; g.fillText(ch, x, y); },
    };
  }
  function vine(base, dir, len, amp, waves, ph, bend, n = 40) {
    const P = [[base[0], base[1]]], step = len / n;
    let x = base[0], y = base[1];
    for (let i = 1; i <= n; i++) {
      const u = i / n, a = dir + bend * u + amp * Math.sin(u * Math.PI * waves + ph) * Math.min(1, u * 3);
      x += Math.cos(a) * step; y += Math.sin(a) * step; P.push([x, y]);
    }
    return P;
  }
  function curl(P, sign, rad) {
    const n = P.length, e = P[n - 1], a = Math.atan2(e[1] - P[n - 2][1], e[0] - P[n - 2][0]);
    const c = [e[0] - Math.sin(a) * sign * rad, e[1] + Math.cos(a) * sign * rad];
    const a0 = Math.atan2(e[1] - c[1], e[0] - c[0]);
    for (let i = 1; i <= 14; i++) {
      const u = i / 14, t = a0 + sign * u * Math.PI * 1.6, rr = rad * (1 - 0.5 * u);
      P.push([c[0] + Math.cos(t) * rr, c[1] + Math.sin(t) * rr]);
    }
    return P;
  }
  function weave(r, startLayer) {
    const cuts = [], nc = 1 + Math.floor(r() * 3);
    for (let i = 0; i < nc; i++) cuts.push(0.15 + r() * 0.7);
    cuts.sort((a, b) => a - b);
    const segs = []; let u0 = 0, layer = startLayer;
    for (const c of cuts) {
      if (c <= u0) continue;
      segs.push({ u0, u1: c, layer });
      if (r() < 0.3) { const g = 0.02 + r() * 0.03; u0 = Math.min(0.98, c + g); } else u0 = c;
      layer = 1 - layer;
    }
    segs.push({ u0, u1: 1, layer });
    return segs;
  }
  function layerAt(segs, u) {
    for (const s of segs) if (u >= s.u0 && u <= s.u1) return s.layer;
    return segs[segs.length - 1].layer;
  }

  function strokeRange(B, P, a, b, col, w) {
    const n = P.length - 1, ia = a * n, ib = b * n;
    const lerp = t => { const i = Math.min(n - 1, Math.floor(t)), f = t - i; return [P[i][0] + (P[i + 1][0] - P[i][0]) * f, P[i][1] + (P[i + 1][1] - P[i][1]) * f]; };
    const pts = [lerp(ia)];
    for (let i = Math.floor(ia) + 1; i < ib; i++) pts.push(P[i]);
    pts.push(lerp(ib));
    if (pts.length >= 2) B.stroke(pts, col, w);
  }
  function thorn(B, P, u, s, S, C) {
    const [p, a] = at(P, u), d = a + s * 2.3, L = S * 0.045;
    B.stroke([p, [p[0] + Math.cos(d) * L, p[1] + Math.sin(d) * L]], C.blue, S * 0.022);
  }
  function leaf(B, bx, by, a, L, bend, C) {
    if (L < 0.5) return;
    const ca = Math.cos(a), sa = Math.sin(a), px = -sa, py = ca;
    const ax = u => { const b = Math.sin(Math.PI * u) * bend * 0.15 * L; return [bx + ca * u * L + px * b, by + sa * u * L + py * b]; };
    const hw = u => L * 0.18 * Math.sin(Math.PI * Math.pow(u, 0.8));
    const N = 12, s1 = [], s2 = [];
    for (let i = 0; i <= N; i++) { const u = i / N, c = ax(u), w = hw(u); s1.push([c[0] + px * w, c[1] + py * w]); s2.push([c[0] - px * w, c[1] - py * w]); }
    const tip = ax(1), base = ax(0);
    B.fill([base, ...s1.slice(1, N), tip, tip, ...s2.slice(1, N).reverse(), base], C.blue);
    if (L > 6) { const v = []; for (let i = 0; i <= 8; i++) v.push(ax(0.08 + 0.72 * i / 8)); B.stroke(v, C.vein, Math.max(0.8, L * 0.03)); }
  }
  function rose(B, cx, cy, R, rot, e, a, C) {
    const cr = Math.cos(rot), sr = Math.sin(rot);
    const T = (x, y) => [cx + x * cr - y * sr, cy + x * sr + y * cr];
    const P = [
      [0, -0.36, 0.56, 0.54, 0, 0],
      [-0.5, -0.06, 0.6, 0.6, -0.35, 0],
      [0.52, -0.06, 0.6, 0.6, 0.35, 0],
      [-0.42, 0.3, 0.62, 0.48, 0.2, 1],
      [0.47, 0.3, 0.62, 0.48, -0.2, 1],
      [0.05, 0.42, 0.56, 0.38, 0, 0],
    ];
    const ax0 = 0, ay0 = 0.5, lw = Math.max(0.8, R * 0.045), st = 85;
    P.forEach((q, i) => {
      const s = spr((a - i * st) / 1000, 8, 14); if (s <= 0.001) return;
      const open = (1 - Math.min(1, s)) * (q[0] < 0 ? 0.5 : -0.5), ang = q[4] + open, ca = Math.cos(ang), sa = Math.sin(ang);
      const pt = th => {
        const rr = 1 + 0.08 * Math.sin(3 * th + e.ph1 + i) + 0.04 * Math.sin(5 * th + e.ph2);
        const lx = Math.cos(th) * q[2] * rr, ly = Math.sin(th) * q[3] * rr;
        const px = q[0] + lx * ca - ly * sa, py = q[1] + lx * sa + ly * ca;
        return T((ax0 + (px - ax0) * s) * R, (ay0 + (py - ay0) * s) * R);
      };
      const pts = []; for (let k = 0; k < 26; k++) pts.push(pt(k / 26 * Math.PI * 2));
      B.fill(pts, C.red);
      if (q[5] && R >= 12 && s > 0.4) {
        const arc = []; for (let k = 0; k <= 14; k++) arc.push(pt(Math.PI * (1.18 + 0.64 * k / 14)));
        strokeRange(B, arc, 0, Math.min(1, (s - 0.4) / 0.5), C.line, lw * 0.8);
      }
    });
    const fr = eo((a - P.length * st - 80) / 520);
    if (fr > 0 && R > 3) {
      const sp = [], scl = [];
      const turns = R < 20 ? Math.min(e.turns, 1.3) : R < 32 ? e.turns * 0.8 : e.turns;
      for (let i = 0; i <= 70; i++) {
        const u = i / 70, th = e.ph1 + u * turns * Math.PI * 2, rr = R * (0.08 + 0.57 * u);
        sp.push(T(Math.cos(th) * rr * 1.05, Math.sin(th) * rr * 0.72 - 0.12 * R));
      }
      strokeRange(B, sp, 0, fr, C.line, lw);
      if (R >= 14) {
        for (let i = 0; i <= 36; i++) { const u = i / 36; scl.push(T((-0.72 + 1.5 * u) * R, 0.36 * R + 0.16 * R * Math.abs(Math.sin(u * Math.PI * 3)))); }
        strokeRange(B, scl, 0, fr, C.line, lw);
      }
    }
  }
  function butterfly(B, x, y, s, ang, o, C) {
    const ca = Math.cos(ang), sa = Math.sin(ang), T = (px, py) => [x + (px * ca - py * sa) * s, y + (px * sa + py * ca) * s];
    const wing = (cx, cy, rx, ry, a, side) => {
      const pts = [], c = Math.cos(a), sn = Math.sin(a);
      for (let k = 0; k < 22; k++) {
        const th = k / 22 * Math.PI * 2, r = 1 + 0.08 * Math.sin(th * 3), lx = Math.cos(th) * rx * r, ly = Math.sin(th) * ry * r;
        pts.push(T(side * (cx + lx * c - ly * sn) * (0.12 + 0.88 * o), cy + lx * sn + ly * c));
      }
      return pts;
    };
    for (const sd of [-1, 1]) {
      B.fill(wing(0.46, 0.28, 0.36, 0.3, 0.5, sd), C.text);
      B.fill(wing(0.55, -0.32, 0.55, 0.36, -0.55, sd), C.text);
      if (o > 0.35) B.fill(wing(0.66, -0.4, 0.13, 0.11, 0, sd), C.red);
    }
    const body = []; for (let k = 0; k < 18; k++) { const th = k / 18 * Math.PI * 2; body.push(T(Math.cos(th) * 0.08, Math.sin(th) * 0.48)); }
    B.fill(body, C.blue);
    const lw = Math.max(0.8, s * 0.05);
    B.stroke([T(0, -0.42), T(-0.14, -0.72), T(-0.24, -0.86)], C.blue, lw);
    B.stroke([T(0, -0.42), T(0.14, -0.72), T(0.24, -0.86)], C.blue, lw);
  }

  function growElement(r, E, nid, p, o) {
    const tip = o.tip || (r() < p.roseP ? 'rose' : r() < 0.45 ? 'fan' : r() < 0.6 ? 'leaf' : 'curl');
    let P = o.pts || vine(o.base, o.dir, o.len, (0.35 + r() * 0.45) * p.curvy, 1 + r() * 1.6, r() * 6.28, (r() - 0.5) * 1.2, 36);
    if (tip === 'curl') P = curl(P, r() < 0.5 ? -1 : 1, 0.05 + r() * 0.05);
    const segs = weave(r, o.layer0 != null ? o.layer0 : (r() < 0.5 ? 0 : 1));
    const dur = Math.max(320, (o.len || 0.8) * 620);
    const thorns = [], nt = Math.floor(r() * 2.2);
    for (let i = 0; i < nt; i++) thorns.push({ u: 0.15 + r() * 0.65, s: r() < 0.5 ? -1 : 1 });
    E.push({ t: 'stem', id: nid(), pts: P, segs, d0: o.d0, dur, w: o.depth ? 0.82 : 1, thorns });
    const nl = Math.floor(r() * 2.5 * p.leafy);
    let sd = r() < 0.5 ? -1 : 1;
    for (let i = 0; i < nl; i++) {
      const u = 0.25 + r() * 0.6, [q, a] = at(P, u); sd = -sd;
      E.push({ t: 'leaf', id: nid(), x: q[0], y: q[1], a: a + sd * (0.55 + r() * 0.5), L: (0.13 + r() * 0.17) * (o.depth ? 0.8 : 1), bend: (r() - 0.5) * 1.2, layer: layerAt(segs, u), d0: o.d0 + dur * u });
    }
    const [tp, ta] = at(P, 1), td = o.d0 + dur * 0.8, tl = layerAt(segs, 1);
    if (tip === 'rose') {
      const R = (0.14 + r() * 0.13) * p.big * (o.depth ? 0.75 : 1);
      const over = tp[1] > -0.78 && tp[1] < 0.05 && Math.abs(tp[0]) < p.w * 0.5;
      const layer = over ? (r() < 0.22 ? 1 : 0) : (r() < 0.6 ? 1 : tl);
      E.push({ t: 'rose', id: nid(), x: tp[0], y: tp[1], R, rot: (r() - 0.5) * 1.0, ph1: r() * 6.28, ph2: r() * 6.28, turns: 1.8 + r() * 1, layer, d0: td });
    } else if (tip === 'fan') {
      const spread = 0.6 + r() * 0.3;
      for (let j = 0; j < 2; j++) E.push({ t: 'leaf', id: nid(), x: tp[0], y: tp[1], a: ta + (j - 0.5) * spread, L: 0.18 + r() * 0.18, bend: (j - 0.5) * 0.8, layer: tl, d0: td + j * 60 });
    } else if (tip === 'leaf') {
      E.push({ t: 'leaf', id: nid(), x: tp[0], y: tp[1], a: ta + (r() - 0.5) * 0.3, L: 0.15 + r() * 0.14, bend: (r() - 0.5), layer: tl, d0: td });
    }
    if (!o.depth && r() < 0.28) {
      const u = 0.35 + r() * 0.35, [q, a] = at(P, u);
      growElement(r, E, nid, p, { base: q, dir: a + (r() < 0.5 ? -1 : 1) * (0.7 + r() * 0.4), len: (o.len || 0.8) * (0.35 + r() * 0.2), d0: o.d0 + dur * u, depth: 1, layer0: layerAt(segs, u) });
    }
  }

  function visitorButterfly(B, tt, perches, S, W, C) {
    if (!perches.length) return;
    const sorted = perches.slice().sort((a, b) => a.x - b.x);
    const p1 = sorted[Math.floor(sorted.length * 0.25)];
    const p2 = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.75))];
    const A = [-40, Math.max(20, p1.y - 30)];
    const s1 = [p1.x, p1.y - p1.R * 0.55];
    const s2 = [p2.x, p2.y - p2.R * 0.55];
    const E = [W + 40, Math.max(20, p2.y - 24)];
    const sz = Math.max(9, S * 0.14);
    if (reducedMotion) {
      butterfly(B, s1[0], s1[1], sz, 0, 0.65, C);
      return;
    }
    const T = 7000;
    const t = ((tt % T) + T) % T / 1000;
    const eoC = v => eo(Math.max(0, Math.min(1, v)));
    const leg = (a, b, u, lift) => { const e = eoC(u); return [a[0] + (b[0] - a[0]) * e, a[1] + (b[1] - a[1]) * e - Math.sin(e * Math.PI) * lift]; };
    let p, flying = true, vx = 0;
    if (t < 1.8) { p = leg(A, s1, t / 1.8, 36); vx = 1; }
    else if (t < 3.4) { p = s1; flying = false; }
    else if (t < 4.6) { p = leg(s1, s2, (t - 3.4) / 1.2, 34); vx = s2[0] > s1[0] ? 1 : -1; }
    else if (t < 5.8) { p = s2; flying = false; }
    else { p = leg(s2, E, (t - 5.8) / 1.2, 26); vx = 1; }
    let o, ang;
    if (flying) { o = Math.abs(Math.cos(t * 17)); p = [p[0] + Math.sin(t * 7) * 3, p[1] + Math.sin(t * 13) * 2]; ang = vx * 0.25; }
    else { const burst = (t > 2.4 && t < 2.8) || (t > 5 && t < 5.3); o = burst ? 0.2 + 0.8 * Math.abs(Math.cos(t * 9)) : 0.3 + 0.1 * Math.sin(t * 3); ang = 0; }
    butterfly(B, p[0], p[1], sz, ang, o, C);
  }

  // ---------- 1. Name Type Garden + Visitor butterfly ----------
  function initNameGarden() {
    const heading = document.getElementById('garden-name');
    const canvas = document.getElementById('garden-name-canvas');
    if (!heading || !canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const text = (heading.textContent || 'Sampurn Gupta').trim();
    let letters = [];
    let W = 0, H = 0, S = 44, dpr = 1;
    let rafId = 0;
    const t0 = performance.now();

    function buildName() {
      const wrap = canvas.parentElement;
      const rect = wrap.getBoundingClientRect();
      const hStyle = getComputedStyle(heading);
      S = parseFloat(hStyle.fontSize) || 44;
      const canvasW = Math.max(260, Math.ceil(rect.width) + 48);
      const canvasH = Math.ceil(S * 2.4 + 34);
      canvas.style.height = `${canvasH}px`;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = canvasW;
      H = canvasH;
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);

      ctx.font = `700 ${S}px ${FONT}`;
      const widths = Array.from(text).map((ch) => {
        let w = ctx.measureText(ch).width / S;
        if (ch === ' ') w *= 1.1;
        return w;
      });
      // Left-aligned at x = 24 (matching .name-wrap left edge)
      const baselineY = 12 + parseFloat(getComputedStyle(wrap).paddingTop || '40') + S * 0.88;
      let cursorX = 24;
      let uid = 1;
      let prev = null;
      const r = rng(7919);

      letters = Array.from(text).map((ch, idx) => {
        const w = widths[idx] * S;
        const cx = cursorX + w / 2;
        cursorX += w;
        if (ch === ' ') {
          const sp = { ch: ' ', id: uid++, x: cx, y: baselineY, tw: w, els: [] };
          prev = sp;
          return sp;
        }
        const same = prev && prev.ch !== ' ';
        const l = { ch, id: uid++, x: cx, y: baselineY, tw: w, ws: same ? prev.ws : 4021 + idx * 17, wi: same ? prev.wi + 1 : 0, prev: same ? prev : null };
        const E = []; let k0 = 0; const nid = () => l.id * 100 + (k0++);
        const p = { roseP: 0.44, leafy: 0.82, dens: 0.86, lean: (r() - 0.5) * 0.4, big: 0.94, curvy: 0.94, bridgeP: 0.48, w: widths[idx] };
        const inX = () => (r() - 0.5) * widths[idx] * 0.7;
        growElement(r, E, nid, p, { base: [inX(), -0.16 - r() * 0.28], dir: -Math.PI / 2 + (r() - 0.5) * 0.62, len: 0.52 + r() * 0.42, d0: idx * 55, tip: idx === 0 ? 'rose' : null });
        if (r() < 0.28) growElement(r, E, nid, p, { base: [inX(), -0.05], dir: Math.PI / 2 + (r() - 0.5) * 0.55, len: 0.26 + r() * 0.18, d0: idx * 55 + 120, depth: 1 });
        if (l.prev && r() < p.bridgeP) {
          const px = -((widths[idx - 1] + widths[idx]) / 2);
          const a = [inX(), -0.11 - r() * 0.42], b = [px + (r() - 0.5) * 0.2, -0.11 - r() * 0.42];
          const bulge = -0.34 - r() * 0.32, dx = b[0] - a[0];
          const P = bez(a, [a[0] + dx * 0.15, a[1] + bulge], [b[0] - dx * 0.15, b[1] + bulge * 0.9], b, 32);
          growElement(r, E, nid, p, { pts: P, len: Math.abs(dx) + Math.abs(bulge), d0: idx * 55 + 80, tip: r() < 0.5 ? 'curl' : 'rose' });
        }
        l.els = E;
        prev = l;
        return l;
      });
    }

    function drawFrame(now) {
      const C = getPalette();
      const B = makeBackend(ctx);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);

      const age = reducedMotion ? 1e5 : now - t0;
      const f = reducedMotion ? 0 : Math.floor(now / 120);
      const amp = reducedMotion ? 0 : Math.max(0.6, S * 0.008);
      const perches = [];

      const renderLayer = (layer) => {
        for (const l of letters) {
          if (l.ch === ' ' || !l.els) continue;
          for (const e of l.els) {
            if (e.t === 'stem') {
              const fr = eo((age - e.d0) / e.dur); if (fr <= 0) continue;
              const j = jit(e.id, f, amp);
              const P = e.pts.map(pt => [l.x + pt[0] * S + j[0], l.y + pt[1] * S + j[1]]);
              for (const sg of e.segs) {
                if (sg.layer !== layer) continue;
                const b = Math.min(sg.u1, fr); if (b <= sg.u0) continue;
                strokeRange(B, P, sg.u0, b, C.blue, S * 0.022 * (e.w || 1));
              }
              for (const th of e.thorns) if (fr > th.u && layerAt(e.segs, th.u) === layer) thorn(B, P, th.u, th.s, S, C);
            } else if (e.layer === layer) {
              const j = jit(e.id, f, amp);
              const px = l.x + e.x * S + j[0], py = l.y + e.y * S + j[1];
              if (e.t === 'leaf') {
                const sc = spr((age - e.d0) / 1000, 7, 15);
                if (sc > 0) leaf(B, px, py, e.a + j[2], e.L * S * sc, e.bend, C);
              } else if (e.t === 'rose') {
                const a = age - e.d0; if (a < 0) continue;
                const R = e.R * S;
                if (a > 700) perches.push({ id: e.id, x: px, y: py, R });
                rose(B, px, py, R, e.rot + j[2], e, a, C);
              }
            }
          }
        }
      };

      renderLayer(0);
      for (const l of letters) if (l.ch !== ' ') B.text(l.ch, l.x, l.y, S, C.text);
      renderLayer(1);
      visitorButterfly(B, now - t0, perches, S, W, C);

      if (!reducedMotion) {
        rafId = requestAnimationFrame(drawFrame);
      }
    }

    function start() {
      cancelAnimationFrame(rafId);
      buildName();
      drawFrame(performance.now());
    }

    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(start);
    } else {
      start();
    }

    let resizeTimer = 0;
    window.addEventListener('resize', () => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(start, 180);
    });
    window.addEventListener('seasonchange', () => {
      if (reducedMotion) drawFrame(performance.now());
    });
  }

  // ---------- 2. Terminal Full-Screen Layered Garden + Visitor butterfly ----------
  function initTerminalGarden(boxEl, overlayEl) {
    const host = overlayEl || boxEl;
    if (!boxEl || !host) return;
    const existing = host.querySelector('canvas.garden-terminal-canvas');
    if (existing) existing.remove();

    const boxRect = boxEl.getBoundingClientRect();
    const W = window.innerWidth;
    const H = window.innerHeight;
    if (!boxRect.width || !W || !H) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const canvas = document.createElement('canvas');
    canvas.className = 'garden-terminal-canvas';
    canvas.setAttribute('aria-hidden', 'true');
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    host.insertBefore(canvas, boxEl);

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const S = 52;
    const r = rng(9001);
    const cxBox = boxRect.left + boxRect.width / 2;
    const cyBox = boxRect.top + boxRect.height / 2;

    // Wave 0: anchors around the terminal box border
    const wave0 = [
      { x: boxRect.left + 14, y: boxRect.top, dir: -Math.PI * 0.68 },
      { x: boxRect.left + boxRect.width * 0.25, y: boxRect.top, dir: -Math.PI * 0.56 },
      { x: boxRect.left + boxRect.width * 0.5, y: boxRect.top, dir: -Math.PI * 0.48 },
      { x: boxRect.left + boxRect.width * 0.75, y: boxRect.top, dir: -Math.PI * 0.42 },
      { x: boxRect.right - 14, y: boxRect.top, dir: -Math.PI * 0.28 },
      { x: boxRect.right, y: boxRect.top + boxRect.height * 0.3, dir: -0.25 },
      { x: boxRect.right, y: boxRect.top + boxRect.height * 0.7, dir: 0.22 },
      { x: boxRect.right - 16, y: boxRect.bottom, dir: Math.PI * 0.32 },
      { x: boxRect.left + boxRect.width * 0.66, y: boxRect.bottom, dir: Math.PI * 0.45 },
      { x: boxRect.left + boxRect.width * 0.34, y: boxRect.bottom, dir: Math.PI * 0.56 },
      { x: boxRect.left + 16, y: boxRect.bottom, dir: Math.PI * 0.68 },
      { x: boxRect.left, y: boxRect.top + boxRect.height * 0.72, dir: Math.PI - 0.2 },
      { x: boxRect.left, y: boxRect.top + boxRect.height * 0.3, dir: Math.PI + 0.2 },
    ];

    const p = { roseP: 0.78, leafy: 1.0, dens: 1.0, lean: 0, big: 1.15, curvy: 0.9, bridgeP: 0, w: 1 };
    const elems = [];
    let k0 = 1;
    const nid = () => k0++;

    function spawnWave(origins, waveIdx) {
      const nextOrigins = [];
      const waveDelay = waveIdx * 950; // ~1s per wave layer
      origins.forEach((o, idx) => {
        const branches = waveIdx === 0 ? 1 : (r() < 0.75 ? 2 : 1);
        for (let b = 0; b < branches; b++) {
          const spread = waveIdx === 0 ? 0 : (b === 0 ? -0.42 : 0.42) + (r() - 0.5) * 0.3;
          const dir = o.dir + spread;
          const len = (waveIdx === 0 ? 0.72 : 0.95 + r() * 0.55);
          const E = [];
          growElement(r, E, nid, p, {
            base: [0, 0],
            dir,
            len,
            d0: waveDelay + idx * 35 + b * 70,
            tip: 'rose',
          });
          elems.push({ ox: o.x, oy: o.y, els: E });

          const tipEl = E.find((e) => e.t === 'rose');
          if (tipEl) {
            const nx = o.x + tipEl.x * S;
            const ny = o.y + tipEl.y * S;
            if (nx > -30 && nx < W + 30 && ny > -30 && ny < H + 30) {
              const outDir = Math.atan2(ny - cyBox, nx - cxBox);
              nextOrigins.push({ x: nx, y: ny, dir: outDir });
            }
          }
        }
      });
      return nextOrigins;
    }

    let current = spawnWave(wave0, 0);
    for (let w = 1; w <= 5 && current.length > 0; w++) {
      // Cap per-wave origins for smooth 60fps rendering while filling the viewport
      if (current.length > 28) {
        current = current.filter((_, i) => i % 2 === 0);
      }
      current = spawnWave(current, w);
    }

    const t0 = performance.now();
    let rafId = 0;

    function drawFrame(now) {
      if (!document.body.contains(canvas)) return;
      const C = getPalette();
      const B = makeBackend(ctx);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);

      const age = reducedMotion ? 1e5 : now - t0;
      const f = reducedMotion ? 0 : Math.floor(now / 120);
      const amp = reducedMotion ? 0 : 0.5;
      const perches = [];

      for (const group of elems) {
        for (const e of group.els) {
          if (e.t === 'stem') {
            const fr = eo((age - e.d0) / e.dur); if (fr <= 0) continue;
            const j = jit(e.id, f, amp);
            const P = e.pts.map(pt => [group.ox + pt[0] * S + j[0], group.oy + pt[1] * S + j[1]]);
            strokeRange(B, P, 0, fr, C.blue, S * 0.024);
            for (const th of e.thorns) if (fr > th.u) thorn(B, P, th.u, th.s, S, C);
          } else if (e.t === 'leaf') {
            const j = jit(e.id, f, amp);
            const sc = spr((age - e.d0) / 1000, 7, 15);
            if (sc > 0) leaf(B, group.ox + e.x * S + j[0], group.oy + e.y * S + j[1], e.a + j[2], e.L * S * sc, e.bend, C);
          } else if (e.t === 'rose') {
            const a = age - e.d0; if (a < 0) continue;
            const px = group.ox + e.x * S, py = group.oy + e.y * S, R = e.R * S;
            if (a > 600) perches.push({ id: e.id, x: px, y: py, R });
            rose(B, px, py, R, e.rot, e, a, C);
          }
        }
      }

      visitorButterfly(B, now - t0, perches, S, W, C);

      if (!reducedMotion) {
        rafId = requestAnimationFrame(drawFrame);
      }
    }

    drawFrame(performance.now());
    return () => cancelAnimationFrame(rafId);
  }

  window.PortfolioGarden = { initNameGarden, initTerminalGarden };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initNameGarden);
  } else {
    initNameGarden();
  }
})();
