// The main journey with a keyboard and nothing else: reach "Try a sofa", paste a link, hear the answer, keep the piece, undo it, close.
// Every stop on the way must show where the focus is. A local page with the project's Convex stand-in: no shop or partner is asked.
import assert from 'node:assert';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { fakeConvex } from './convex-stub.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const LINK = 'https://www.nice-sofas.example.com/p/fits';
const MOST_STOPS = 60;
const port = await new Promise((done) => {
  const server = createServer().listen(0, '127.0.0.1', () => {
    const { port } = server.address();
    server.close(() => done(port));
  });
});
const base = `http://127.0.0.1:${port}`;
const env = { ...process.env, PORT: String(port), AI: 'off' };
for (const key of Object.keys(env)) if (/^(ANTHROPIC_API_KEY|AI_PROXY_|CONVEX_)/.test(key)) delete env[key];
const server = spawn('node', ['server.js'], { cwd: ROOT, env, stdio: 'ignore' });

// What has the focus, its name, and whether that can be seen: an outline on it, or on the box it stands in
const focus = (page) => page.evaluate(() => {
  const e = document.activeElement;
  const isDrawn = (o) => o && getComputedStyle(o).outlineStyle !== 'none' && parseFloat(getComputedStyle(o).outlineWidth) >= 2;
  const name = e.getAttribute('aria-label') || e.labels?.[0]?.innerText || e.innerText || e.title || '';
  return { id: e.id, does: e.dataset.link || e.dataset.act || '', name: name.trim(), html: e.outerHTML.slice(0, 160), seen: isDrawn(e) || isDrawn(e.closest('.lbox')) };
});

async function tabTo(page, what, isIt) {
  for (let stops = 1; stops <= MOST_STOPS; stops++) {
    await page.keyboard.press('Tab');
    const at = await focus(page);
    assert(at.seen, `the focus can't be seen on "${at.name}" (${at.id || at.does})`);
    assert(at.name, `a stop without a name: ${JSON.stringify(at)}`);
    if (isIt(at)) return stops;
  }
  throw new Error(`${what} can't be reached with Tab in ${MOST_STOPS} stops`);
}

async function journey(browser, [size, width, height]) {
  const context = await browser.newContext({ viewport: { width, height } });
  await context.route('**/*', (route) =>
    ['localhost', '127.0.0.1'].includes(new URL(route.request().url()).hostname) ? route.continue() : route.abort());
  const page = await context.newPage();
  await fakeConvex().give(page);
  await page.goto(`${base}/?focus=room:Living%20room`);
  await page.waitForSelector("canvas[data-settled='1']", { timeout: 30000 });

  const stops = await tabTo(page, 'Try a sofa', (at) => at.id === 'linkbtn');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => document.activeElement?.id === 'url');
  assert((await focus(page)).seen, 'the focus can be seen in the link box');
  await page.keyboard.type(LINK);
  await page.keyboard.press('Enter');

  // A screen reader hears the answer: it lands in a live region
  const card = page.locator('#linkcard');
  assert.equal(await card.getAttribute('aria-live'), 'polite');
  await page.waitForFunction(() => /^Fits/.test(document.querySelector('#linkcard')?.innerText ?? ''), null, { timeout: 20000 });
  const answer = (await card.innerText()).split('\n').slice(0, 2).join(' ');

  await page.waitForFunction(() => document.activeElement?.dataset.link === 'keep', null, { timeout: 5000 }); // the focus goes to the next step by itself
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => /^Kept/.test(document.querySelector('#told')?.textContent ?? ''), null, { timeout: 10000 });
  await tabTo(page, 'Undo', (at) => at.does === 'undo' || at.name === 'Undo');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => !/^Kept/.test(document.querySelector('#told:not([hidden])')?.textContent ?? ''));
  await context.close();
  console.log(`${size}: ${stops} stops to "Try a sofa", "${answer}", kept and undone, with the keyboard alone`);
}

let browser;
try {
  for (let i = 0; ; i++) {
    try { await fetch(base); break; } catch (e) { if (i === 99) throw e; await new Promise((ok) => setTimeout(ok, 100)); }
  }
  browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu'] });
  await Promise.all([['desktop', 1440, 900], ['phone size', 390, 844]].map((size) => journey(browser, size)));
} finally {
  await browser?.close();
  server.kill('SIGTERM');
}
