// Creates one anonymous measured test house on production; there is no delete API.
// No shop, model or speech calls. Requires --live so this never runs by accident.
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { ConvexHttpClient } from 'convex/browser';
import { anyApi as api } from 'convex/server';

if (!process.argv.includes('--live')) throw new Error('Pass --live to create an anonymous test house on the production deployment.');
const base = 'https://determined-okapi-225.convex.site', client = new ConvexHttpClient('https://determined-okapi-225.convex.cloud');
const browser = await chromium.launch({ channel: 'chrome', headless: true }), contexts = [];
async function visit(path) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } }); contexts.push(ctx);
  await ctx.route('**/*', (route) => { const host = new URL(route.request().url()).hostname; return ['determined-okapi-225.convex.site', 'determined-okapi-225.convex.cloud'].includes(host) ? route.continue() : route.abort(); });
  const page = await ctx.newPage(); await page.addInitScript(() => { Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async () => {} } }); });
  await page.goto(path.startsWith('http') ? path : base + path, { waitUntil: 'domcontentloaded' }); await page.waitForSelector("canvas[data-settled='1']", { timeout: 45000 }); return page;
}
try {
  const old = await visit('/?showroom'); await old.locator('#which').click(); await old.locator('#menu [data-start=mine]').click(); await old.locator('[data-start=measure]').click();
  for (const [field, value] of Object.entries({ width: '4', length: '5', height: '2.5' })) await old.locator(`#room-form [name=${field}]`).fill(value);
  await old.locator('#room-form [type=submit]').click(); await old.waitForFunction(() => Core.roomsOf(window.__house.house)[0]?.source === 'measured-ceiling' && window.__house.resting(), null, { timeout: 45000 });
  await old.locator('#share').click(); await old.locator('[data-link=look]').waitFor({ state: 'visible', timeout: 30000 }); const edit = await old.locator('#sharelink').inputValue();
  await old.locator('[data-link=look]').click(); await old.locator('#replace-view-start').waitFor({ state: 'visible', timeout: 30000 }); const view = await old.locator('#sharelink').inputValue(); const viewer = await visit(view);
  await old.locator('[data-link=edit]').click(); await old.locator('#replace-edit-start').click(); await old.locator('#replacement-edit-link').waitFor({ state: 'visible', timeout: 30000 }); const next = await old.locator('#replacement-edit-link').inputValue();
  const beforeSlug = new URL(edit).searchParams.get('house'), nextSlug = new URL(next).searchParams.get('house'), viewSlug = new URL(view).searchParams.get('house');
  assert.notEqual(beforeSlug, nextSlug); assert((await client.query(api.houses.get, { slug: beforeSlug })).canEdit); assert((await client.query(api.houses.get, { slug: nextSlug })).pendingEdit);
  const replacement = await visit(next); await replacement.locator('#share').click(); await replacement.locator('#finish-edit-link').waitFor({ state: 'visible', timeout: 30000 }); await replacement.locator('#finish-edit-link').click();
  await replacement.waitForFunction(() => /Edit link replaced/.test(document.querySelector('#share-said')?.innerText || ''), null, { timeout: 30000 });
  await old.waitForFunction(() => /edit link no longer opens/.test(document.querySelector('#told')?.innerText || ''), null, { timeout: 30000 });
  assert.equal(await client.query(api.houses.get, { slug: beforeSlug }), null); const house = await client.query(api.houses.get, { slug: nextSlug }); assert(house.canEdit && !house.pendingEdit); assert.equal((await client.query(api.houses.get, { slug: viewSlug })).canEdit, false);
  const room = house.house.floors[0].rooms[0], visitor = await replacement.evaluate(() => localStorage.getItem('house-visitor'));
  const saved = await client.mutation(api.rooms.save, { slug: nextSlug, roomId: room.id, items: room.items, fittings: room.fittings, wall: '#526b54', baseVersion: house.versions[room.id], visitor }); assert(saved.ok);
  await viewer.waitForFunction(() => Core.roomsOf(window.__house.house)[0]?.wall === '#526b54', null, { timeout: 30000 });
  console.log('Live edit-link check passed: old editor revoked, replacement saved a change, view-only link received it. One anonymous test house remains.');
} catch (error) { console.error(`Live edit-link check failed (${error?.name || 'Error'}). A test house may remain.`); process.exitCode = 1; }
finally { for (const ctx of contexts) await ctx.close(); await browser.close(); }
