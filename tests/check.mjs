import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const CHECKS_DIR = path.join(ROOT, '.checks');
const DIST_DIR = path.join(ROOT, 'dist');

const STEP = Number(process.env.CHECK_STEP ?? (fs.existsSync(DIST_DIR) ? 3 : 0));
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
      const urlPath = (req.url || '/').split('?')[0];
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
      await page.waitForTimeout(500);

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
        'sew.ai',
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
      const page = await ctx.newPage();
      await page.goto(srv.url, { waitUntil: 'networkidle' });

      // Resume button hidden when TODO
      const resumeLinkCount = await page.locator('a', { hasText: 'Résumé' }).count();
      if (resumeLinkCount !== 0) {
        failures.push('[step3] Résumé link should be hidden while resumeUrl is TODO');
      }

      // Email not in initial HTML, assembled on click
      const initialHtml = await page.content();
      if (initialHtml.includes('sampurngupta.work@gmail.com')) {
        failures.push('[step3] Email should not appear as plain text in initial HTML');
      }
      await page.click('#email-btn');
      const emailText = await page.textContent('#email-btn');
      if (emailText?.trim() !== 'sampurngupta.work@gmail.com') {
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

      // Skill lookup: interactive skill shows matches, unmatched skill is plain span
      const cppTag = await page.locator('.skill-plain', { hasText: 'c++' }).count();
      if (cppTag === 0) {
        failures.push('[step3] Unmatched skill "c++" should be plain text');
      }
      await page.click('.skill-interactive[data-skill="fastapi"]');
      const matchText = await page.textContent('#skill-matches');
      if (!matchText?.includes('Tangent')) {
        failures.push(`[step3] Skill lookup for fastapi should mention Tangent, got "${matchText}"`);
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
