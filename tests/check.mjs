import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { processPhoto } from '../build.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const CHECKS_DIR = path.join(ROOT, '.checks');
const DIST_DIR = path.join(ROOT, 'dist');

const STEP = Number(process.env.CHECK_STEP ?? (fs.existsSync(DIST_DIR) ? 11 : 0));
const VIEWPORTS = [
  { name: '320', width: 320, height: 800 },
  { name: '360', width: 360, height: 800 },
  { name: '768', width: 768, height: 1024 },
  { name: '1440', width: 1440, height: 900 },
  { name: '1920', width: 1920, height: 1080 },
];

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.pdf': 'application/pdf',
};

function startStaticServer(rootDir, port = 4173) {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
      let filePath = path.join(rootDir, urlPath === '/' ? 'index.html' : urlPath);
      if (!filePath.startsWith(rootDir)) {
        res.writeHead(403);
        res.end('Forbidden');
        return;
      }
      if (fs.existsSync(filePath) && fs.statSync(filePath).isDirectory()) {
        filePath = path.join(filePath, 'index.html');
      }
      if (!fs.existsSync(filePath)) {
        const notFound = path.join(rootDir, '404.html');
        if (fs.existsSync(notFound)) {
          res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' });
          fs.createReadStream(notFound).pipe(res);
          return;
        }
        res.writeHead(404);
        res.end('Not found');
        return;
      }
      const ext = path.extname(filePath).toLowerCase();
      res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
      fs.createReadStream(filePath).pipe(res);
    });
    server.on('error', reject);
    server.listen(port, '127.0.0.1', () => {
      resolve({
        url: `http://127.0.0.1:${port}`,
        close: () => new Promise((r) => server.close(r)),
      });
    });
  });
}

function startLegacyServer(port = 4173) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [path.join(ROOT, 'server.js')], {
      env: { ...process.env, PORT: String(port) },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let settled = false;
    const timeout = setTimeout(() => {
      if (!settled) {
        settled = true;
        child.kill();
        reject(new Error('Legacy server startup timeout'));
      }
    }, 10000);

    child.stdout.on('data', (chunk) => {
      if (!settled && chunk.toString().includes('Portfolio server running')) {
        settled = true;
        clearTimeout(timeout);
        resolve({
          url: `http://127.0.0.1:${port}`,
          close: () =>
            new Promise((r) => {
              child.once('exit', r);
              child.kill();
            }),
        });
      }
    });
    child.stderr.on('data', (chunk) => {
      if (!settled) {
        console.error('[server stderr]', chunk.toString());
      }
    });
    child.on('exit', (code) => {
      if (!settled) {
        settled = true;
        clearTimeout(timeout);
        reject(new Error(`Legacy server exited early with code ${code}`));
      }
    });
  });
}

async function run() {
  fs.mkdirSync(CHECKS_DIR, { recursive: true });
  const srv = STEP === 0 ? await startLegacyServer(4173) : await startStaticServer(DIST_DIR, 4173);
  const browser = await chromium.launch();
  const failures = [];

  try {
    for (const vp of VIEWPORTS) {
      const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height } });
      if (STEP >= 7) {
        await context.addInitScript(() => sessionStorage.setItem('portfolio-welcome-seen', '1'));
      }
      const page = await context.newPage();
      const consoleErrors = [];
      const failedRequests = [];

      page.on('console', (msg) => {
        if (msg.type() === 'error') consoleErrors.push(msg.text());
      });
      page.on('pageerror', (err) => {
        consoleErrors.push(err.message);
      });
      page.on('requestfailed', (req) => {
        // Ignore aborted SSE stream if page navigated/closed
        if (req.failure()?.errorText === 'net::ERR_ABORTED') return;
        failedRequests.push(`${req.url()} (${req.failure()?.errorText})`);
      });
      page.on('response', (res) => {
        if (res.status() >= 400) {
          failedRequests.push(`${res.url()} -> ${res.status()}`);
        }
      });

      await page.goto(srv.url, { waitUntil: 'networkidle' });
      await page.waitForTimeout(1600);

      const hasHorizontalScroll = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth
      );

      const screenshotPath = path.join(CHECKS_DIR, `step${STEP}-${vp.name}.png`);
      await page.screenshot({ path: screenshotPath, fullPage: false });

      if (consoleErrors.length > 0) {
        if (STEP === 0) {
          console.log(`[${vp.name}] Baseline console errors recorded (${consoleErrors.length})`);
        } else {
          failures.push(`[${vp.name}] Console errors: ${consoleErrors.join('; ')}`);
        }
      }
      if (failedRequests.length > 0) {
        failures.push(`[${vp.name}] Failed requests: ${failedRequests.join('; ')}`);
      }
      if (hasHorizontalScroll) {
        failures.push(`[${vp.name}] Horizontal scroll detected`);
      }

      await context.close();
    }

    if (STEP >= 1) {
      const noJsContext = await browser.newContext({
        viewport: { width: 1440, height: 900 },
        javaScriptEnabled: false,
      });
      const page = await noJsContext.newPage();
      await page.goto(srv.url, { waitUntil: 'load' });
      const bodyText = await page.textContent('body');
      const expectedEntries = [
        'Sampurn Gupta',
        'SEW.ai',
        'Technical Operations Lead',
        'Application Developer Intern',
        'Tangent',
        'DevPrompt',
        'MultiModal RAG Chatbot',
        'Eightfold AI Hackathon',
        'B.Tech Computer Science & Engineering',
      ];
      for (const entry of expectedEntries) {
        if (!bodyText?.includes(entry)) {
          failures.push(`[no-js] Missing expected entry: ${entry}`);
        }
      }
      await noJsContext.close();
    }

    if (STEP >= 3) {
      const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      await ctx.addInitScript(() => sessionStorage.setItem('portfolio-welcome-seen', '1'));
      const page = await ctx.newPage();
      await page.goto(srv.url, { waitUntil: 'networkidle' });

      // Resume button present and linked (resumeUrl is set)
      const resumeHref = await page.locator('#resume-pill').getAttribute('href');
      if (!resumeHref || !resumeHref.includes('drive.google.com')) {
        failures.push(`[step3] Expected #resume-pill href to Google Drive, got "${resumeHref}"`);
      }

      // Email not in initial HTML, assembled on click
      const initialHtml = await page.content();
      if (initialHtml.includes('sampurngupta325@gmail.com')) {
        failures.push('[step3] Email should not appear as plain text in initial HTML');
      }
      await page.click('#email-btn');
      const emailText = await page.textContent('#email-btn');
      if (emailText?.trim() !== 'sampurngupta325@gmail.com') {
        failures.push(`[step3] Expected assembled email on click, got "${emailText}"`);
      }

      // Expandable row: collapsed initially, expands on click and keyboard
      const firstToggle = page.locator('.entry-toggle').first();
      if ((await firstToggle.getAttribute('aria-expanded')) !== 'false') {
        failures.push('[step3] First toggle should start with aria-expanded="false"');
      }
      await firstToggle.click();
      if ((await firstToggle.getAttribute('aria-expanded')) !== 'true') {
        failures.push('[step3] First toggle should expand on click');
      }
      await firstToggle.press('Space');
      if ((await firstToggle.getAttribute('aria-expanded')) !== 'false') {
        failures.push('[step3] First toggle should collapse on Space');
      }

      // Skill lookup: every skill is interactive and shows "<skill> (Used in): ..."
      const plainCount = await page.locator('.skill-plain').count();
      if (plainCount !== 0) {
        failures.push(`[step3] Expected 0 unmatched plain skills, got ${plainCount}`);
      }
      await page.click('.skill-interactive[data-skill="fastapi"]');
      const matchText = await page.textContent('#skill-matches');
      if (!matchText?.includes('fastapi (Used in):') || !matchText?.includes('Tangent')) {
        failures.push(`[step3] Skill lookup for fastapi invalid: "${matchText}"`);
      }

      // Top-left Resume pill present
      const resumePillCount = await page.locator('#resume-pill').count();
      if (resumePillCount !== 1) {
        failures.push('[step3] Top-left #resume-pill should be present');
      }

      await ctx.close();
    }

    if (STEP >= 4) {
      const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      await ctx.addInitScript(() => sessionStorage.setItem('portfolio-welcome-seen', '1'));
      const page = await ctx.newPage();

      // Test ?season=winter query param
      await page.goto(`${srv.url}/?season=winter`, { waitUntil: 'networkidle' });
      const winterAttr = await page.getAttribute('html', 'data-season');
      if (winterAttr !== 'winter') {
        failures.push(`[step4] Expected ?season=winter to set data-season="winter", got "${winterAttr}"`);
      }

      // Check 4.5:1 contrast across all 5 seasons
      const seasons = ['winter', 'spring', 'summer', 'monsoon', 'autumn'];
      for (const s of seasons) {
        await page.click(`.season-btn[data-season="${s}"]`);
        await page.waitForTimeout(450);
        const contrast = await page.evaluate(() => {
          function parseRgb(str) {
            const m = str.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
            return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : [0, 0, 0];
          }
          function lum([r, g, b]) {
            const [rs, gs, bs] = [r, g, b].map((c) => {
              const v = c / 255;
              return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
            });
            return 0.2126 * rs + 0.7152 * gs + 0.0722 * bs;
          }
          function ratio(c1, c2) {
            const l1 = lum(c1);
            const l2 = lum(c2);
            return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
          }
          const bodyStyle = getComputedStyle(document.body);
          const mutedEl = document.querySelector('.site-role');
          const mutedStyle = mutedEl ? getComputedStyle(mutedEl) : bodyStyle;
          const bg = parseRgb(bodyStyle.backgroundColor);
          const text = parseRgb(bodyStyle.color);
          const muted = parseRgb(mutedStyle.color);
          return { textRatio: ratio(text, bg), mutedRatio: ratio(muted, bg) };
        });
        if (contrast.textRatio < 4.5 || contrast.mutedRatio < 4.5) {
          failures.push(
            `[step4] Contrast failed for ${s}: text=${contrast.textRatio.toFixed(2)}, muted=${contrast.mutedRatio.toFixed(2)}`
          );
        }
      }

      // Reload persistence check (remove query param so localStorage is tested)
      await page.click('.season-btn[data-season="spring"]');
      await page.goto(srv.url, { waitUntil: 'networkidle' });
      const persisted = await page.getAttribute('html', 'data-season');
      if (persisted !== 'spring') {
        failures.push(`[step4] Expected persisted season "spring" after reload, got "${persisted}"`);
      }

      // Keyboard arrow navigation
      await page.focus('.season-btn[data-season="spring"]');
      await page.keyboard.press('ArrowRight');
      const afterArrow = await page.getAttribute('html', 'data-season');
      if (afterArrow !== 'summer') {
        failures.push(`[step4] Expected ArrowRight from spring to select summer, got "${afterArrow}"`);
      }

      await ctx.close();
    }

    if (STEP >= 5) {
      const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      await ctx.addInitScript(() => sessionStorage.setItem('portfolio-welcome-seen', '1'));
      const page = await ctx.newPage();
      await page.goto(`${srv.url}/?season=winter`, { waitUntil: 'networkidle' });

      const seasons = ['winter', 'spring', 'summer', 'monsoon', 'autumn'];
      for (const s of seasons) {
        await page.click(`.season-btn[data-season="${s}"]`);
        await page.waitForTimeout(200);
        const canvasCount = await page.locator('body > canvas').count();
        if (canvasCount !== 1) {
          failures.push(`[step5] Expected exactly 1 weather canvas for ${s}, got ${canvasCount}`);
        }
      }

      // Off button removes weather canvas
      await page.click('#weather-toggle');
      await page.waitForTimeout(100);
      if ((await page.locator('body > canvas').count()) !== 0) {
        failures.push('[step5] Weather toggle off should remove weather canvas');
      }
      await page.click('#weather-toggle');
      await page.waitForTimeout(100);
      if ((await page.locator('body > canvas').count()) !== 1) {
        failures.push('[step5] Weather toggle on should restore weather canvas');
      }
      await ctx.close();

      // Reduced motion: 0 weather canvases
      const rmCtx = await browser.newContext({
        viewport: { width: 1440, height: 900 },
        reducedMotion: 'reduce',
      });
      const rmPage = await rmCtx.newPage();
      await rmPage.goto(`${srv.url}/?season=autumn`, { waitUntil: 'networkidle' });
      await rmPage.waitForTimeout(200);
      if ((await rmPage.locator('body > canvas').count()) !== 0) {
        failures.push('[step5] Reduced motion should render 0 weather canvases');
      }
      await rmCtx.close();
    }

    if (STEP >= 6) {
      const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      await ctx.addInitScript(() => sessionStorage.setItem('portfolio-welcome-seen', '1'));
      const page = await ctx.newPage();
      await page.goto(srv.url, { waitUntil: 'networkidle' });
      await page.waitForTimeout(1600);

      const gardenInfo = await page.evaluate(() => {
        const heading = document.getElementById('garden-name');
        const canvas = document.getElementById('garden-name-canvas');
        const scripts = document.getElementById('name-scripts');
        const timeEl = document.getElementById('india-time');
        if (!heading || !canvas) return null;
        const hStyle = getComputedStyle(heading);
        const cStyle = getComputedStyle(canvas);
        const range = document.createRange();
        range.selectNodeContents(heading);
        const sel = window.getSelection();
        sel.removeAllRanges();
        sel.addRange(range);
        const selectedText = sel.toString().trim();
        sel.removeAllRanges();
        return {
          text: selectedText,
          canvasW: canvas.width,
          canvasH: canvas.height,
          canvasPointerEvents: cStyle.pointerEvents,
          hasScripts: Boolean(scripts && scripts.textContent.trim().length > 0),
          hasTime: Boolean(timeEl),
          headingFont: hStyle.fontFamily,
        };
      });

      if (!gardenInfo || gardenInfo.text !== 'Sampurn Gupta') {
        failures.push(`[step6] Name should be selectable HTML text, got "${gardenInfo?.text}"`);
      }
      if (!gardenInfo || gardenInfo.canvasW === 0 || gardenInfo.canvasH === 0) {
        failures.push('[step6] Type Garden name canvas should be rendered');
      }
      if (!gardenInfo || gardenInfo.canvasPointerEvents !== 'none') {
        failures.push('[step6] Type Garden name canvas must have pointer-events: none');
      }
      if (!gardenInfo || !gardenInfo.hasScripts) {
        failures.push('[step6] Multilingual name script element should be populated');
      }
      if (gardenInfo?.hasTime) {
        failures.push('[step6] India time element should be removed');
      }

      await ctx.close();
    }

    if (STEP >= 7) {
      const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      const page = await ctx.newPage();
      await page.goto(srv.url, { waitUntil: 'networkidle' });
      await page.waitForTimeout(700);

      // Terminal welcome is visible with Type Garden canvas border
      const termVisible = await page.locator('#terminal-welcome').isVisible();
      const borderCanvas = await page.locator('#terminal-welcome .garden-terminal-canvas').count();
      if (!termVisible || borderCanvas !== 1) {
        failures.push('[step7] Terminal welcome and its Type Garden border canvas should be visible on first load');
      }
      // Wait 4.2s to verify terminal welcome stays open until user clicks/presses a key
      await page.waitForTimeout(4200);
      if (!(await page.locator('#terminal-welcome').isVisible())) {
        failures.push('[step7] Terminal welcome should stay open until user clicks or presses a key');
      }
      await page.screenshot({ path: path.join(CHECKS_DIR, 'step7-terminal.png') });

      // Skip works
      await page.click('#terminal-skip');
      await page.waitForTimeout(350);
      if ((await page.locator('#terminal-welcome').count()) !== 0) {
        failures.push('[step7] Terminal welcome should dismiss on skip');
      }

      // Absent on second load in same session
      await page.reload({ waitUntil: 'networkidle' });
      await page.waitForTimeout(200);
      if ((await page.locator('#terminal-welcome').count()) !== 0) {
        failures.push('[step7] Terminal welcome should be absent on second load in same session');
      }
      await ctx.close();
    }

    if (STEP >= 8) {
      const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      await ctx.addInitScript(() => sessionStorage.setItem('portfolio-welcome-seen', '1'));
      const page = await ctx.newPage();
      await page.goto(srv.url, { waitUntil: 'networkidle' });

      async function checkButterfliesOnScreen(label) {
        const res = await page.evaluate(() => {
          const els = Array.from(document.querySelectorAll('.butterfly'));
          return els.map((el) => {
            const r = el.getBoundingClientRect();
            return {
              pointerEvents: getComputedStyle(el).pointerEvents,
              inBounds:
                r.left >= 0 &&
                r.top >= 0 &&
                r.right <= window.innerWidth &&
                r.bottom <= window.innerHeight,
            };
          });
        });
        if (res.length !== 2) {
          failures.push(`[step8 ${label}] Expected 2 butterflies, got ${res.length}`);
        }
        for (const b of res) {
          if (b.pointerEvents !== 'none') {
            failures.push(`[step8 ${label}] Butterfly must have pointer-events: none`);
          }
          if (!b.inBounds) {
            failures.push(`[step8 ${label}] Butterfly went off-screen`);
          }
        }
      }

      await checkButterfliesOnScreen('initial');
      await page.evaluate(() => window.scrollTo(0, 400));
      await page.waitForTimeout(100);
      await checkButterfliesOnScreen('after-scroll');
      await page.setViewportSize({ width: 360, height: 800 });
      await page.waitForTimeout(100);
      await checkButterfliesOnScreen('after-resize');

      // Links stay clickable
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.click('#email-btn');
      const emailText = await page.textContent('#email-btn');
      if (emailText?.trim() !== 'sampurngupta325@gmail.com') {
        failures.push('[step8] Links/buttons should remain clickable with butterflies present');
      }
      await ctx.close();
    }

    if (STEP >= 9) {
      const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      await ctx.addInitScript(() => sessionStorage.setItem('portfolio-welcome-seen', '1'));
      const page = await ctx.newPage();
      const apiCalls = [];
      page.on('request', (req) => {
        if (req.url().includes('/score')) apiCalls.push(req.url());
      });

      await page.goto(srv.url, { waitUntil: 'networkidle' });

      // Space scrolls page when game is unfocused
      const scrollBefore = await page.evaluate(() => window.scrollY);
      await page.keyboard.press('Space');
      await page.waitForTimeout(150);
      const scrollAfter = await page.evaluate(() => window.scrollY);
      if (scrollAfter <= scrollBefore) {
        failures.push('[step9] Pressing Space when unfocused should scroll the page');
      }

      // Scroll to game to lazy-load flappy.js
      await page.locator('#section-game').scrollIntoViewIfNeeded();
      await page.waitForSelector('#flappy-canvas', { timeout: 3000 });
      await page.waitForTimeout(200);

      // Tap / click canvas to focus & flap, then press Space without scrolling
      const box = await page.locator('#flappy-canvas').boundingBox();
      if (!box) {
        failures.push('[step9] Flappy canvas bounding box missing');
      } else {
        await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
        const yFocused = await page.evaluate(() => window.scrollY);
        await page.keyboard.press('Space');
        await page.waitForTimeout(100);
        const yAfterFlap = await page.evaluate(() => window.scrollY);
        if (Math.abs(yAfterFlap - yFocused) > 2) {
          failures.push('[step9] Pressing Space when canvas is focused should flap, not scroll');
        }
      }

      if (apiCalls.length > 0) {
        failures.push(`[step9] Expected no /score(s) network calls, got: ${apiCalls.join(', ')}`);
      }
      await page.screenshot({ path: path.join(CHECKS_DIR, 'step9-flappy.png') });
      await ctx.close();
    }

    if (STEP >= 10) {
      // 1. Verify all 6 photos rendered as WebP images
      const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      await ctx.addInitScript(() => sessionStorage.setItem('portfolio-welcome-seen', '1'));
      const page = await ctx.newPage();
      await page.goto(srv.url, { waitUntil: 'networkidle' });
      const imgCount = await page.locator('.photo-img').count();
      if (imgCount !== 6) {
        failures.push(`[step10] Expected 6 .photo-img elements, got ${imgCount}`);
      }
      await ctx.close();

      // 2. Test image processing: resize >960px JPEG with EXIF -> WebP <=960px with no EXIF
      const testIn = path.join(CHECKS_DIR, 'test-exif.jpg');
      const testOut = path.join(CHECKS_DIR, 'test-out.webp');
      await sharp({
        create: { width: 1600, height: 1200, channels: 3, background: { r: 80, g: 120, b: 90 } },
      })
        .jpeg()
        .withMetadata({ exif: { IFD0: { Make: 'TestCamera', Model: 'GPS-Test' } } })
        .toFile(testIn);

      await processPhoto(testIn, testOut);
      const outMeta = await sharp(testOut).metadata();
      if (outMeta.format !== 'webp' || (outMeta.width ?? 0) > 960 || outMeta.exif) {
        failures.push(
          `[step10] Processed photo invalid: format=${outMeta.format}, width=${outMeta.width}, hasExif=${Boolean(outMeta.exif)}`
        );
      }
    }

    if (STEP >= 11) {
      const requiredFiles = ['404.html', 'robots.txt', 'sitemap.xml', 'og-image-v2.png', 'favicon.svg', 'llms.txt', 'llms-full.txt'];
      for (const f of requiredFiles) {
        if (!fs.existsSync(path.join(DIST_DIR, f))) {
          failures.push(`[step11] Missing static asset in dist/: ${f}`);
        }
      }
      const llmsContent = fs.readFileSync(path.join(DIST_DIR, 'llms.txt'), 'utf8');
      if (!llmsContent.includes('Sampurn Gupta') || !llmsContent.includes('https://sampurn.tech/') || !llmsContent.includes('/projects/tangent.html')) {
        failures.push('[step11] llms.txt missing expected identity, canonical URL, or case-study links');
      }
      const ogMeta = await sharp(path.join(DIST_DIR, 'og-image-v2.png')).metadata();
      if (!ogMeta.width || !ogMeta.height || ogMeta.width < 200 || ogMeta.height < 200) {
        failures.push(`[step11] og-image-v2.png should be at least 200x200, got ${ogMeta.width}x${ogMeta.height}`);
      }
      const ctx = await browser.newContext({ viewport: { width: 360, height: 800 } });
      const page = await ctx.newPage();
      await page.goto(srv.url, { waitUntil: 'networkidle' });
      const hasSeo = await page.evaluate(() => {
        const ld = document.querySelector('script[type="application/ld+json"]')?.textContent;
        let ldOk = false;
        try {
          const parsed = ld ? JSON.parse(ld) : null;
          ldOk = Boolean(parsed && Array.isArray(parsed['@graph']) && parsed['@graph'].length >= 3);
        } catch {}
        return Boolean(
          ldOk &&
            document.querySelector('link[rel="canonical"]') &&
            document.querySelector('link[rel="alternate"][title="LLMs.txt"]') &&
            document.querySelector('meta[property="og:title"]') &&
            document.querySelector('meta[name="twitter:card"]') &&
            document.querySelectorAll('.case-study-btn').length === 3
        );
      });
      if (!hasSeo) {
        failures.push('[step11] Missing canonical/OpenGraph/Twitter/JSON-LD meta tags or .case-study-btn');
      }

      // Verify generated case-study pages & their JSON-LD/OG metadata
      for (const slug of ['tangent', 'vaani', 'multimodal-rag']) {
        const csRes = await page.goto(`${srv.url}/projects/${slug}.html`, { waitUntil: 'networkidle' });
        if (!csRes || csRes.status() !== 200) {
          failures.push(`[step11] Case study /projects/${slug}.html failed to load`);
        }
        const csCheck = await page.evaluate(() => {
          const ld = document.querySelector('script[type="application/ld+json"]')?.textContent;
          let ldOk = false;
          try {
            const p = ld ? JSON.parse(ld) : null;
            ldOk = Boolean(p && Array.isArray(p['@graph']) && p['@graph'].length === 3);
          } catch {}
          return {
            overflow: document.documentElement.scrollWidth > window.innerWidth,
            ldOk,
            hasOg: Boolean(document.querySelector('meta[property="og:title"]')),
          };
        });
        if (csCheck.overflow || !csCheck.ldOk || !csCheck.hasOg) {
          failures.push(`[step11] Case study /projects/${slug}.html failed SEO/overflow check`);
        }
      }
      await ctx.close();
    }
  } finally {
    await browser.close();
    await srv.close();
  }

  if (failures.length > 0) {
    console.error('Checks failed:\n' + failures.map((f) => ' - ' + f).join('\n'));
    process.exit(1);
  }
  console.log(`Step ${STEP} checks passed across all viewports.`);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
