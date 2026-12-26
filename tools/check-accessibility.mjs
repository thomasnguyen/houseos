// Automated accessibility checks (axe: WCAG 2.0 to 2.2, A and AA, and its best practices) for selected local screens. An axe pass is not a WCAG audit:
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
const onlyAt = process.argv.indexOf('--only');
const only = onlyAt < 0 ? '' : (process.argv[onlyAt + 1] ?? '').toLowerCase();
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
    { name: 'share open', path: '/?showroom', open: '#share' },
    { name: 'share replacement confirmation', path: '/?showroom', open: '#share', replace: true },
    { name: 'share edit replacement', path: '/?showroom', open: '#share', editReplace: true },
    { name: 'share edit finishing', path: '/?showroom', open: '#share', editReplace: true, editFinish: true },
    { name: 'what Ask remembers', path: '/?showroom', keeps: ['#orb', '#lmem button'] },
    { name: 'My houses', path: '/?showroom', keeps: ['#which', '#my-houses'] },
    { name: 'measured room doors', path: '/?showroom', measure: true },
  ];
  // The narrowest window WCAG asks a page to work in without scrolling sideways (1.4.10), 320 CSS pixels, is checked too
  const sizes = [['desktop', 1440, 900], ['phone viewport', 390, 844], ['320 px', 320, 640]];
  const jobs = ['reduce', 'no-preference'].flatMap((motion) => sizes.flatMap((size) => screens
    .filter((screen) => !only || screen.name.toLowerCase().includes(only)).map((screen) => [motion, size, screen])));
  const total = jobs.length;
  let passed = 0;
  const check = async ([motion, [size, width, height], screen]) => {
        const context = await browser.newContext({ viewport: { width, height }, reducedMotion: motion });
        try {
          // No shop, AI, speech, analytics or cloud Convex is contacted in this check.
          await context.route('**/*', (route) => {
            const host = new URL(route.request().url()).hostname;
            return ['localhost', '127.0.0.1'].includes(host) ? route.continue() : route.abort();
          });
          const page = await context.newPage();
          if (screen.name !== 'landing') await fakeConvex({ status: { ask: true, telegram: 'houseos_test_bot', memory: true, workos: { clientId: 'client_made_up' } } }).give(page);
          // Test a successful clipboard write without changing the person's actual clipboard.
          if (screen.name.startsWith('share ')) await page.addInitScript(() => {
            Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { write: async () => {}, writeText: async () => {} } });
          });
          await page.goto(base + screen.path, { waitUntil: 'domcontentloaded' });
          if (screen.name === 'landing') await wait(2000);
          else await page.waitForSelector("canvas[data-settled='1']", { timeout: 30000 });
          if (screen.open) {
            const button = page.locator(screen.open);
            await button.waitFor({ state: 'visible', timeout: 10000 });
            await button.focus();
            await page.keyboard.press('Enter');
            await wait(700);
            const inside = await page.evaluate((selector) => {
              const target = document.querySelector(selector).getAttribute('aria-controls');
              return document.getElementById(target)?.contains(document.activeElement);
            }, screen.open);
            if (!inside || await button.getAttribute('aria-expanded') !== 'true') {
              throw new Error(`${screen.name}: keyboard opening did not put focus in the expanded panel`);
            }
            if (screen.replace) {
              await page.locator('[data-link=look]').click();
              await page.locator('#replace-view-start').waitFor({ state: 'visible', timeout: 15000 });
              await page.locator('#replace-view-start').focus(); await page.keyboard.press('Enter');
              if (await page.evaluate(() => document.activeElement?.id) !== 'replace-view-cancel') throw new Error('Replacement confirmation did not move focus to Cancel');
            }
            if (screen.editReplace) {
              await page.locator('#replace-edit-start').waitFor({ state: 'visible', timeout: 15000 });
              await page.locator('#replace-edit-start').focus(); await page.keyboard.press('Enter');
              await page.locator('#replacement-edit-link').waitFor({ state: 'visible', timeout: 15000 });
              if (await page.evaluate(() => document.activeElement?.id) !== 'replacement-edit-link') throw new Error('Replacement link did not receive focus');
              if (screen.editFinish) {
                const link = await page.locator('#replacement-edit-link').inputValue(); await page.goto(link);
                await page.waitForSelector("canvas[data-settled='1']", { timeout: 30000 }); await page.locator('#share').focus(); await page.keyboard.press('Enter');
                await page.locator('#finish-edit-link').waitFor({ state: 'visible', timeout: 15000 });
              }
            }
          }
          if (screen.keeps) {
            for (const button of screen.keeps) { await page.locator(button).waitFor({ state: 'visible' }); await page.locator(button).focus(); await page.keyboard.press('Enter'); }
            await page.locator('#keepcard').waitFor({ state: 'visible' }); await wait(400);
            if (await page.evaluate(() => document.activeElement?.id) !== 'keepcard') throw new Error(`${screen.name}: the card did not receive focus`);
          }
          if (screen.measure) {
            await page.locator('#which').click(); await page.locator('#menu [data-start=mine]').click();
            await page.locator('[data-start=measure]').click(); await page.locator('#room-form summary').click();
            await page.locator('[name=doorWall2]').waitFor({ state: 'visible' });
          }
          await page.addScriptTag({ path: axe });
          const result = await page.evaluate(() => window.axe.run(document, {
            runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'] },
          }));
          const missing = await page.evaluate(() => [...document.querySelectorAll('[aria-controls]')].flatMap((element) =>
            element.getAttribute('aria-controls').trim().split(/\s+/).filter((id) => !document.getElementById(id))
              .map((id) => `${element.id || element.tagName}: ${id}`)));
          const sideways = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
          if (sideways > 0) { console.log(`  ${screen.name}, ${size}: ${sideways}px wider than the window`); failed = true; }
          const label = `${screen.name}, ${size}, ${motion}`;
          console.log(`${label}: ${result.violations.length} violations, ${missing.length} missing aria-controls targets; manual review: ${result.incomplete.map((v) => v.id).join(', ') || 'none flagged'}`);
          for (const violation of result.violations) console.log(`  ${violation.id} (${violation.impact}): ${violation.nodes.map((n) => n.target.join(' ')).join(', ')}`);
          for (const violation of result.violations) for (const node of violation.nodes) for (const check of node.any) if (check.data) console.log(`    ${JSON.stringify(check.data)}`);
          for (const id of missing) console.log(`  Missing target: ${id}`);
          if (result.violations.length || missing.length) failed = true; else passed++;
          if (screen.open) {
            await page.keyboard.press('Escape');
            const returned = await page.evaluate((selector) => document.activeElement === document.querySelector(selector), screen.open);
            if (!returned || await page.locator(screen.open).getAttribute('aria-expanded') !== 'false') {
              throw new Error(`${screen.name}: Escape did not close the panel and restore focus`);
            }
          }
        } finally {
          await context.close();
        }
  };
  await Promise.all(Array.from({ length: 4 }, async () => { while (jobs.length) await check(jobs.shift()); }));
  console.log(`${passed} of ${total} screen states: no violation of the WCAG 2.2 A and AA rules, or of axe's best practices`);
} finally {
  if (browser) await browser.close();
  server.kill('SIGTERM');
}
if (failed) process.exitCode = 1;
