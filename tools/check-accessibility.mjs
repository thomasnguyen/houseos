// Automated accessibility checks for selected local screens. An axe pass is not a WCAG audit:
// contrast on animated or translucent backgrounds and screen-reader behaviour need human review.
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { chromium } from 'playwright-core';
import { fakeConvex } from './convex-stub.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const axe = require.resolve('axe-core/axe.min.js');
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const port = await new Promise((resolvePort) => {
  const server = createServer();
  server.listen(0, '127.0.0.1', () => {
    const port = server.address().port;
    server.close(() => resolvePort(port));
  });
});
const base = `http://127.0.0.1:${port}`;
const env = { ...process.env, PORT: String(port), AI: 'off' };
for (const key of Object.keys(env)) if (/^(ANTHROPIC_API_KEY|AI_PROXY_|CONVEX_)/.test(key)) delete env[key];
const server = spawn('node', ['server.js'], { cwd: ROOT, env, stdio: 'ignore' });
let browser;
let failed = false;
try {
  for (let i = 0; ; i++) {
    if (server.exitCode !== null) throw new Error('Local web server stopped before starting');
    try { await fetch(base); break; } catch (e) { if (i === 99) throw e; await wait(100); }
  }
  browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu'] });
  const screens = [
    { name: 'landing', path: '/landing.html' }, // bare / skips the landing page under browser automation
    { name: 'showroom', path: '/?showroom' },
    { name: 'Ask open', path: '/?showroom', open: '#orb' },
    { name: 'product link open', path: '/?focus=room:Living%20room', open: '#linkbtn' },
  ];
  for (const motion of ['reduce', 'no-preference']) {
    for (const [size, width, height] of [['desktop', 1440, 900], ['phone viewport', 390, 844]]) {
      for (const screen of screens) {
        const context = await browser.newContext({ viewport: { width, height }, reducedMotion: motion });
        try {
          // No shop, AI, speech, analytics or cloud Convex is contacted in this check.
          await context.route('**/*', (route) => {
            const host = new URL(route.request().url()).hostname;
            return ['localhost', '127.0.0.1'].includes(host) ? route.continue() : route.abort();
          });
          const page = await context.newPage();
          if (screen.name !== 'landing') await fakeConvex({ status: { ask: true } }).give(page);
          await page.goto(base + screen.path, { waitUntil: 'domcontentloaded' });
          if (screen.name === 'landing') await wait(2000);
          else await page.waitForSelector("canvas[data-settled='1']", { timeout: 30000 });
          if (screen.open) { await page.locator(screen.open).click({ timeout: 10000 }); await wait(700); }
          await page.addScriptTag({ path: axe });
          const result = await page.evaluate(() => window.axe.run(document, {
            runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] },
          }));
          const missing = await page.evaluate(() => [...document.querySelectorAll('[aria-controls]')].flatMap((element) =>
            element.getAttribute('aria-controls').trim().split(/\s+/).filter((id) => !document.getElementById(id))
              .map((id) => `${element.id || element.tagName}: ${id}`)));
          const label = `${screen.name}, ${size}, ${motion}`;
          console.log(`${label}: ${result.violations.length} violations, ${missing.length} missing aria-controls targets; manual review: ${result.incomplete.map((v) => v.id).join(', ') || 'none flagged'}`);
          for (const violation of result.violations) console.log(`  ${violation.id} (${violation.impact}): ${violation.nodes.map((n) => n.target.join(' ')).join(', ')}`);
          for (const id of missing) console.log(`  Missing target: ${id}`);
          if (result.violations.length || missing.length) failed = true;
        } finally {
          await context.close();
        }
      }
    }
  }
} finally {
  if (browser) await browser.close();
  server.kill('SIGTERM');
}
if (failed) process.exitCode = 1;
