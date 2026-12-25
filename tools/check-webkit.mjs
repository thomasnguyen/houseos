// WebKit on this Mac, not Safari on a real phone. Partners and Convex are local stand-ins.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { webkit } from 'playwright-core';
import { fakeConvex } from './convex-stub.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const port = await new Promise((ok) => { const s = createServer().listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => ok(p)); }); });
const base = `http://127.0.0.1:${port}`, env = { ...process.env, PORT: String(port), AI: 'off' };
for (const k of Object.keys(env)) if (/^(ANTHROPIC_API_KEY|AI_PROXY_|CONVEX_)/.test(k)) delete env[k];
const server = spawn('node', ['server.js'], { cwd: root, env, stdio: 'ignore' });
const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
let browser;
try {
  for (let i = 0; ; i++) { if (server.exitCode !== null) throw new Error('server stopped'); try { await fetch(base); break; } catch (e) { if (i === 100) throw e; await wait(100); } }
  browser = await webkit.launch({ headless: true });
  for (const [name, size] of [['desktop', { width: 1440, height: 900 }], ['phone viewport', { width: 390, height: 844 }]]) {
    const context = await browser.newContext({ viewport: size });
    try {
      await context.route('**/*', (r) => ['127.0.0.1', 'localhost'].includes(new URL(r.request().url()).hostname) ? r.continue() : r.abort());
      const page = await context.newPage(), faults = [];
      page.on('pageerror', (e) => faults.push(e.message));
      const back = fakeConvex({ status: { ask: true } }); await back.give(page);
      await page.addInitScript(() => { Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async () => {} } }); });
      await page.goto(base + '/?focus=room:Living%20room');
      await page.waitForSelector("canvas[data-settled='1']", { timeout: 60000 });
      const chair = await page.evaluate(() => { const room = Core.roomsOf(window.__house.house).find((r) => r.name === 'Living room'), item = room.items.find((i) => i.type === 'armchair'); return { id: item.id, x: item.x, z: item.z, from: window.__house.whereIs(item.id, .3), to: window.__house.whereIs(item.id, .3, -.5, .4) }; });
      await page.mouse.move(...chair.from); await page.mouse.click(...chair.from); await wait(300);
      await page.mouse.move(...chair.from); await page.mouse.down(); await page.mouse.move(...chair.to, { steps: 15 }); await page.mouse.up();
      await page.waitForFunction(({ id, x, z }) => { const i = Core.roomsOf(window.__house.house).find((r) => r.name === 'Living room').items.find((v) => v.id === id); return Math.hypot(i.x - x, i.z - z) > .3; }, chair, { timeout: 15000 });
      await page.waitForFunction(() => window.__house?.resting(), null, { timeout: 30000 });
      await page.locator('#linkbtn').click(); await page.locator('#url').fill('https://www.nice-sofas.example.com/p/fits'); await page.locator('.go-fit').click();
      await page.waitForFunction(() => /^Fits/.test(document.querySelector('#linkcard')?.innerText || ''), null, { timeout: 30000 });
      assert.match(await page.locator('#linkcard').innerText(), /Fits/); await page.locator('[data-link=keep]').click();
      await page.waitForFunction(() => window.__house?.resting(), null, { timeout: 30000 });
      await page.locator('#share').click(); await page.locator('[data-link=look]').click();
      await page.locator('#replace-view-start').waitFor({ state: 'visible', timeout: 20000 }); const old = await page.locator('#sharelink').inputValue();
      await page.locator('#replace-view-start').click(); await page.locator('#replace-view-go').click();
      await page.waitForFunction((before) => { const l = document.querySelector('#sharelink'); return !l.hidden && l.value && l.value !== before; }, old, { timeout: 20000 });
      const next = await page.locator('#sharelink').inputValue(); assert.notEqual(next, old); await page.keyboard.press('Escape');
      const oldSlug = new URL(old).searchParams.get('house'), newSlug = new URL(next).searchParams.get('house');
      assert.equal(back.does['houses.get']({ slug: oldSlug }), null); assert.equal(back.does['houses.get']({ slug: newSlug }).canEdit, false);
      await page.locator('#which').click(); await page.locator('#menu [data-start=mine]').click(); await page.locator('[data-start=measure]').click();
      for (const [field, value] of Object.entries({ width: '4', length: '5', height: '2.5' })) await page.locator(`#room-form [name=${field}]`).fill(value);
      await page.locator('#room-form summary').click(); await page.locator('[name=doorWall]').selectOption('0'); await page.locator('[name=doorWidth]').fill('.8'); await page.locator('[name=doorStart]').fill('1');
      await page.locator('[name=doorWall2]').selectOption('2'); await page.locator('[name=doorWidth2]').fill('.8'); await page.locator('[name=doorStart2]').fill('1'); await page.locator('#room-form [type=submit]').click();
      await page.waitForFunction(() => { const r = Core.roomsOf(window.__house.house)[0]; return r?.source === 'measured-ceiling' && r.openings.length === 2; }, null, { timeout: 30000 });
      assert.deepEqual(faults, []); console.log(`${name}: moved a chair, pasted a stand-in shop link, replaced a view-only link and entered two doors; no page errors`);
    } finally { await context.close(); }
  }
  console.log(`WebKit ${browser.version()}: all checks passed; no real device or partners tested`);
} finally { await browser?.close(); server.kill('SIGTERM'); }
