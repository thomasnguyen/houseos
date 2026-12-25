// Check the public frontend with a fresh WebKit browser. Its backend is disabled and every outside host is blocked.
// This uses a mouse at a phone-sized viewport; it is not a physical phone or a Safari test.
import assert from 'node:assert/strict';
import { webkit } from 'playwright-core';
const browser = await webkit.launch({ headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } }), faults = [];
  page.on('pageerror', (error) => faults.push(error.message));
  await page.route('**/*', (route) => {
    const url = new URL(route.request().url());
    if (url.pathname.endsWith('/live.json') || url.pathname === '/api/health') return route.fulfill({ json: {} });
    return url.hostname === 'determined-okapi-225.convex.site' ? route.continue() : route.abort();
  });
  await page.goto('https://determined-okapi-225.convex.site/?focus=room:Living%20room', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector("canvas[data-settled='1']", { timeout: 60000 });
  const chair = await page.evaluate(() => { const room = Core.roomsOf(window.__house.house).find((r) => r.name === 'Living room'), item = room.items.find((i) => i.type === 'armchair'); return { id: item.id, x: item.x, z: item.z, from: window.__house.whereIs(item.id, .3), to: window.__house.whereIs(item.id, .3, -.5, .4) }; });
  await page.mouse.move(...chair.from); await page.mouse.click(...chair.from); await page.waitForTimeout(300);
  await page.mouse.move(...chair.from); await page.mouse.down(); await page.mouse.move(...chair.to, { steps: 15 }); await page.mouse.up();
  await page.waitForFunction(({ id, x, z }) => { const i = Core.roomsOf(window.__house.house).find((r) => r.name === 'Living room').items.find((v) => v.id === id); return Math.hypot(i.x - x, i.z - z) > .3; }, chair, { timeout: 15000 });
  assert.deepEqual(faults, []);
  console.log(`WebKit ${browser.version()}, 390 × 844: public frontend loaded and a chair moved with a mouse; backend disabled, no page errors`);
} finally { await browser.close(); }
