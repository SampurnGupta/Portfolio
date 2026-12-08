import { FallingLeaves } from '/vendor/falling-leaves/index.js';
import { FallingSnowflakes } from '/vendor/falling-snowflakes/index.js';

const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
const toggleBtn = document.getElementById('weather-toggle');

let activeInstance = null;
let weatherEnabled = true;

function getParticleCount() {
  return window.innerWidth < 640 ? 18 : 45;
}

function createRainEffect(count) {
  const canvas = document.createElement('canvas');
  canvas.setAttribute('data-weather', 'rain');
  canvas.setAttribute('aria-hidden', 'true');
  Object.assign(canvas.style, {
    position: 'fixed',
    inset: '0',
    width: '100%',
    height: '100%',
    pointerEvents: 'none',
    zIndex: '1',
  });
  document.body.appendChild(canvas);

  const ctx = canvas.getContext('2d');
  let width = 0;
  let height = 0;
  let rafId = 0;

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    if (ctx) ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  resize();
  window.addEventListener('resize', resize);

  const drops = Array.from({ length: count }, () => ({
    x: Math.random() * width,
    y: Math.random() * height,
    len: 10 + Math.random() * 14,
    speed: 5 + Math.random() * 4,
  }));

  function tick() {
    if (!ctx) return;
    ctx.clearRect(0, 0, width, height);
    ctx.strokeStyle = 'rgba(29, 78, 216, 0.28)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    for (const d of drops) {
      ctx.moveTo(d.x, d.y);
      ctx.lineTo(d.x - 1.5, d.y + d.len);
      d.x -= 0.7;
      d.y += d.speed;
      if (d.y > height) {
        d.y = -d.len;
        d.x = Math.random() * (width + 40);
      }
      if (d.x < -10) d.x = width + 10;
    }
    ctx.stroke();
    rafId = requestAnimationFrame(tick);
  }
  rafId = requestAnimationFrame(tick);

  return {
    destroy() {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      canvas.remove();
    },
  };
}

function destroyActive() {
  if (activeInstance && typeof activeInstance.destroy === 'function') {
    activeInstance.destroy();
  }
  activeInstance = null;
}

function startWeather(season) {
  destroyActive();
  if (!weatherEnabled || reducedMotionQuery.matches) return;

  const count = getParticleCount();
  switch (season) {
    case 'winter':
      activeInstance = new FallingSnowflakes({
        count,
        shapes: ['star', 'dot'],
        colors: ['#e0e7ff', '#c4b5fd'],
        zIndex: 1,
        opacity: 0.75,
        respectReducedMotion: true,
      });
      break;
    case 'spring':
      activeInstance = new FallingLeaves({
        count,
        shapes: ['oval'],
        colors: ['#f472b6', '#fbcfe8', '#f9a8d4'],
        size: [8, 14],
        speed: [0.8, 1.8],
        zIndex: 1,
        opacity: 0.75,
        respectReducedMotion: true,
      });
      break;
    case 'summer':
      activeInstance = new FallingSnowflakes({
        count: Math.min(count, 30),
        shapes: ['dot'],
        colors: ['#f59e0b', '#fbbf24', '#fde68a'],
        size: [3, 7],
        speed: [0.25, 0.7],
        sway: [0.2, 0.6],
        zIndex: 1,
        opacity: 0.55,
        respectReducedMotion: true,
      });
      break;
    case 'monsoon':
      activeInstance = createRainEffect(count);
      break;
    case 'autumn':
      activeInstance = new FallingLeaves({
        count,
        shapes: ['maple', 'oak', 'ginkgo'],
        zIndex: 1,
        opacity: 0.8,
        respectReducedMotion: true,
      });
      break;
    default:
      break;
  }
}

function updateToggleUi() {
  if (!toggleBtn) return;
  const off = !weatherEnabled || reducedMotionQuery.matches;
  toggleBtn.setAttribute('aria-pressed', String(!off));
  toggleBtn.textContent = off ? 'Weather: off' : 'Weather: on';
  if (reducedMotionQuery.matches) {
    toggleBtn.disabled = true;
  }
}

if (toggleBtn) {
  toggleBtn.addEventListener('click', () => {
    weatherEnabled = !weatherEnabled;
    updateToggleUi();
    const season = document.documentElement.getAttribute('data-season') || 'summer';
    startWeather(season);
  });
}

window.addEventListener('seasonchange', (e) => {
  const season = e.detail?.season || document.documentElement.getAttribute('data-season') || 'summer';
  startWeather(season);
});

reducedMotionQuery.addEventListener('change', () => {
  updateToggleUi();
  const season = document.documentElement.getAttribute('data-season') || 'summer';
  startWeather(season);
});

updateToggleUi();
const initialSeason = document.documentElement.getAttribute('data-season') || 'summer';
if (document.getElementById('terminal-welcome')) {
  window.addEventListener('welcomeclosed', () => startWeather(initialSeason), { once: true });
} else {
  startWeather(initialSeason);
}
