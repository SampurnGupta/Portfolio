(function () {
  const BEST_KEY = 'portfolio-flappy-best';
  const mount = document.getElementById('flappy-mount');
  if (!mount) return;

  mount.innerHTML = '';

  const hud = document.createElement('div');
  hud.className = 'flappy-hud';
  const scoreEl = document.createElement('span');
  scoreEl.id = 'flappy-score';
  scoreEl.textContent = 'Score: 0';
  const bestEl = document.createElement('span');
  bestEl.id = 'flappy-best';

  let bestScore = 0;
  try {
    bestScore = Math.max(0, parseInt(localStorage.getItem(BEST_KEY) || '0', 10) || 0);
  } catch {
    bestScore = 0;
  }
  bestEl.textContent = `Best: ${bestScore}`;
  hud.append(scoreEl, bestEl);

  const canvas = document.createElement('canvas');
  canvas.id = 'flappy-canvas';
  canvas.className = 'flappy-canvas';
  canvas.width = 560;
  canvas.height = 240;
  canvas.tabIndex = 0;
  canvas.setAttribute('role', 'application');
  canvas.setAttribute('aria-label', 'Flappy Bird game. Click or focus and press Space or Up Arrow to flap.');

  const hint = document.createElement('p');
  hint.className = 'flappy-hint';
  hint.textContent = 'Click or tap canvas to focus & flap (Space / ↑).';

  mount.append(hud, canvas, hint);

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  let state = 'ready'; // 'ready' | 'playing' | 'paused' | 'gameover'
  let score = 0;
  let birdY = canvas.height / 2;
  let birdVy = 0;
  let pipes = [];
  let spawnTimer = 0;
  let lastTime = 0;
  let rafId = 0;

  const GRAVITY = 720;
  const FLAP_VY = -255;
  const PIPE_SPEED = 145;
  const PIPE_GAP = 86;
  const BIRD_X = 90;

  function colors() {
    const cs = getComputedStyle(document.documentElement);
    return {
      text: cs.getPropertyValue('--text').trim() || '#2a1f0e',
      muted: cs.getPropertyValue('--muted').trim() || '#666',
      accent: cs.getPropertyValue('--accent').trim() || '#b45309',
    };
  }

  function resetGame() {
    score = 0;
    birdY = canvas.height / 2;
    birdVy = 0;
    pipes = [];
    spawnTimer = 0;
    scoreEl.textContent = 'Score: 0';
  }

  function flap() {
    if (state === 'ready' || state === 'gameover') {
      resetGame();
      state = 'playing';
      lastTime = performance.now();
    } else if (state === 'paused') {
      state = 'playing';
      lastTime = performance.now();
    }
    birdVy = FLAP_VY;
  }

  function draw() {
    const c = colors();
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Ground line
    ctx.strokeStyle = c.muted;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, canvas.height - 16);
    ctx.lineTo(canvas.width, canvas.height - 16);
    ctx.stroke();

    // Pipes
    ctx.fillStyle = c.muted;
    ctx.font = '16px "JetBrains Mono", monospace';
    ctx.textBaseline = 'top';
    for (const p of pipes) {
      for (let y = 4; y < p.gapTop - 10; y += 16) {
        ctx.fillText('|', p.x, y);
      }
      for (let y = p.gapBottom; y < canvas.height - 26; y += 16) {
        ctx.fillText('|', p.x, y);
      }
    }

    // Bird
    ctx.fillStyle = c.accent;
    ctx.font = 'bold 20px "JetBrains Mono", monospace';
    ctx.textBaseline = 'middle';
    ctx.fillText('>', BIRD_X - 6, birdY);

    // Overlay prompt
    if (state !== 'playing') {
      ctx.fillStyle = c.text;
      ctx.font = '14px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      const msg =
        state === 'gameover'
          ? `Game Over (Score ${score}) — tap or Space to retry`
          : state === 'paused'
            ? 'Paused — tap or Space to resume'
            : 'Click / tap / Space to start';
      ctx.fillText(msg, canvas.width / 2, canvas.height / 2 - 24);
      ctx.textAlign = 'left';
    }
  }

  function update(dt) {
    birdVy += GRAVITY * dt;
    birdY += birdVy * dt;

    spawnTimer += dt;
    if (spawnTimer >= 1.55) {
      spawnTimer = 0;
      const gapTop = 28 + Math.random() * (canvas.height - 44 - PIPE_GAP - 28);
      pipes.push({
        x: canvas.width + 10,
        gapTop,
        gapBottom: gapTop + PIPE_GAP,
        passed: false,
      });
    }

    for (const p of pipes) {
      p.x -= PIPE_SPEED * dt;
      if (!p.passed && p.x < BIRD_X) {
        p.passed = true;
        score += 1;
        scoreEl.textContent = `Score: ${score}`;
        if (score > bestScore) {
          bestScore = score;
          bestEl.textContent = `Best: ${bestScore}`;
          try {
            localStorage.setItem(BEST_KEY, String(bestScore));
          } catch {
            // Ignore storage errors
          }
        }
      }
      if (Math.abs(p.x - BIRD_X) < 10 && (birdY < p.gapTop || birdY > p.gapBottom)) {
        state = 'gameover';
      }
    }

    pipes = pipes.filter((p) => p.x > -20);

    if (birdY < 10 || birdY > canvas.height - 20) {
      state = 'gameover';
    }
  }

  function loop(now) {
    const dt = Math.min(0.05, Math.max(0, (now - lastTime) / 1000));
    lastTime = now;
    if (state === 'playing') {
      update(dt);
    }
    draw();
    rafId = requestAnimationFrame(loop);
  }

  canvas.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    canvas.focus({ preventScroll: true });
    flap();
  });

  canvas.addEventListener('keydown', (e) => {
    if (e.code === 'Space' || e.key === 'ArrowUp') {
      e.preventDefault();
      flap();
    }
  });

  // Pause automatically when scrolled out of view or tab hidden
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver(
      (entries) => {
        if (entries[0] && !entries[0].isIntersecting && state === 'playing') {
          state = 'paused';
        }
      },
      { threshold: 0.1 }
    );
    io.observe(canvas);
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && state === 'playing') {
      state = 'paused';
    }
  });

  lastTime = performance.now();
  rafId = requestAnimationFrame(loop);
})();
