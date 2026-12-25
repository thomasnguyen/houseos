// Creates one anonymous, empty two-door test house on the live deployment. It is not deleted: the app has no delete API.
// No shop, model or speech calls. Requires --live so this never runs as an ordinary local test.
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
if (!process.argv.includes('--live')) throw new Error('Pass --live to create an anonymous test house on the production deployment.');
const base = 'https://determined-okapi-225.convex.site', browser = await chromium.launch({ channel: 'chrome', headless: true });
const contexts = [];
async function visit(path) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } }); contexts.push(ctx);
  await ctx.route('**/*', (route) => { const u = new URL(route.request().url()); return u.hostname === 'determined-okapi-225.convex.site' || u.hostname === 'determined-okapi-225.convex.cloud' ? route.continue() : route.abort(); });
  const page = await ctx.newPage(); await page.addInitScript(() => { Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async () => {} } }); });
  await page.goto(path.startsWith('http') ? path : base + path, { waitUntil: 'domcontentloaded' }); await page.waitForSelector("canvas[data-settled='1']", { timeout: 45000 }); return page;
}
try {
  const a = await visit('/?showroom'); await a.locator('#which').click(); await a.locator('#menu [data-start=mine]').click(); await a.locator('[data-start=measure]').click();
  for (const [field, value] of Object.entries({ width: '4', length: '5', height: '2.5' })) await a.locator(`#room-form [name=${field}]`).fill(value);
  await a.locator('#room-form summary').click(); await a.locator('[name=doorWall]').selectOption('0'); await a.locator('[name=doorWidth]').fill('.8'); await a.locator('[name=doorStart]').fill('1');
  await a.locator('[name=doorWall2]').selectOption('2'); await a.locator('[name=doorWidth2]').fill('.8'); await a.locator('[name=doorStart2]').fill('1'); await a.locator('#room-form [type=submit]').click();
  await a.waitForFunction(() => { const r = Core.roomsOf(window.__house.house)[0]; return r?.source === 'measured-ceiling' && r.openings.length === 2 && window.__house.resting(); }, null, { timeout: 45000 });
  await a.locator('#share').click(); await a.locator('[data-link=look]').waitFor({ state: 'visible', timeout: 30000 }); await a.locator('[data-link=look]').click();
  await a.locator('#replace-view-start').waitFor({ state: 'visible', timeout: 30000 }); const old = await a.locator('#sharelink').inputValue();
  const viewer = await visit(old); await viewer.waitForFunction(() => document.body.classList.contains('look') && Core.roomsOf(window.__house.house)[0]?.openings.length === 2, null, { timeout: 30000 });
  await a.locator('#replace-view-start').click(); await a.locator('#replace-view-go').click();
  await a.waitForFunction((before) => { const l = document.querySelector('#sharelink'); return !l.hidden && l.value && l.value !== before; }, old, { timeout: 30000 }); const fresh = await a.locator('#sharelink').inputValue(); assert.notEqual(old, fresh);
  await viewer.waitForFunction(() => /no longer opens the house/.test(document.querySelector('#told')?.innerText || ''), null, { timeout: 30000 });
  const oldAgain = await visit(old); await oldAgain.waitForFunction(() => /No house was found behind this link/.test(document.querySelector('#told')?.innerText || ''), null, { timeout: 30000 });
  const freshViewer = await visit(fresh); await freshViewer.waitForFunction(() => document.body.classList.contains('look') && Core.roomsOf(window.__house.house)[0]?.openings.length === 2, null, { timeout: 30000 });
  console.log('Live check passed: two doors saved; old view link and subscription revoked; new view link opened. One anonymous test house remains.');
} catch (error) { console.error('Live check failed:', String(error.message).replace(/house=[\w-]+/g, 'house=[redacted]').split('\n')[0].slice(0, 300)); process.exitCode = 1; }
finally { for (const ctx of contexts) await ctx.close(); await browser.close(); }
