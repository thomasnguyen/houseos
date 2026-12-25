// Capture the current interface with one *saved* product reading, clearly labelled in the card.
// The backend is a local stand-in; no shop, model or cloud service is contacted.
//   node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON tools/capture-cover.mjs --out /tmp/houseos-cover.jpg
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { fakeConvex } from './convex-stub.mjs';
import { KEPT, keptFor } from '../convex/utils/examples.ts';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const outAt = process.argv.indexOf('--out');
const out = resolve(outAt < 0 ? join(tmpdir(), 'houseos-cover.jpg') : process.argv[outAt + 1]);
const product = keptFor(KEPT[0].url, null, Date.now());
assert(product, 'The saved example has expired; do not make a cover with an out-of-date reading.');
const port = await new Promise((done) => {
  const server = createServer().listen(0, '127.0.0.1', () => {
    const port = server.address().port;
    server.close(() => done(port));
  });
});
const base = `http://127.0.0.1:${port}`;
const env = { ...process.env, PORT: String(port), AI: 'off' };
for (const key of Object.keys(env)) if (/^(ANTHROPIC_API_KEY|AI_PROXY_|CONVEX_|FIRECRAWL_|ASSEMBLYAI_|SENTRY_)/.test(key)) delete env[key];
const server = spawn('node', ['server.js'], { cwd: root, env, stdio: 'ignore' });
let browser;
try {
  for (let i = 0; ; i++) {
    if (server.exitCode !== null) throw new Error('Local web server stopped before starting');
    try { await fetch(base); break; } catch (e) { if (i === 99) throw e; await new Promise((ok) => setTimeout(ok, 100)); }
  }
  browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu'] });
  const context = await browser.newContext({ viewport: { width: 1600, height: 1000 }, reducedMotion: 'reduce' });
  await context.route('**/*', (route) => ['localhost', '127.0.0.1'].includes(new URL(route.request().url()).hostname) ? route.continue() : route.abort());
  const page = await context.newPage(), fake = fakeConvex({ status: { ask: true } });
  // Return the exact saved reading already in the app, with the saved flag that makes its age visible.
  fake.does['products.read'] = ({ slug, url }) => {
    assert.equal(url, product.url);
    const house = fake.houses.get(slug), id = 'saved-example-1';
    house.products.set(id, { status: 'ready', product: { ...product, sku: 'link-' + id, sizeFrom: 'page', saved: true } });
    setTimeout(fake.push, 10);
    return { ok: true, productId: id };
  };
  await fake.give(page);
  await page.goto(base + '/?focus=room:Living%20room');
  await page.waitForSelector("canvas[data-settled='1']", { timeout: 30000 });
  await page.locator('#linkbtn').click();
  await page.locator('#url').fill(product.url);
  await page.locator('.go-fit').click();
  await page.waitForFunction(() => /Fits/.test(document.querySelector('#linkcard')?.innerText || '') && /saved reading/.test(document.querySelector('#linkcard')?.innerText || ''), null, { timeout: 30000 });
  await page.waitForFunction(() => window.__house?.resting(), null, { timeout: 20000 });
  await page.waitForTimeout(1000);
  const card = await page.locator('#linkcard').innerText();
  assert(card.includes('KIVIK') && card.includes('saved reading') && card.includes('not read just now'));
  await page.screenshot({ path: out, type: 'jpeg', quality: 90 });
  await context.close();
  console.log(`Captured ${out} with the current interface and a labelled saved reading.`);
} finally {
  if (browser) await browser.close();
  server.kill('SIGTERM');
}
