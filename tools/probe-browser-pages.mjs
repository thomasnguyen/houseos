// Retest previously used URLs against a fresh browser's visible text, not Firecrawl. This is not an end-to-end or hold-out accuracy test.
// No cookies or sign-in; page text stays in memory. Stores can block automation or change their price and selected variant.
import fs from 'node:fs';
import { chromium } from 'playwright-core';
import { readAnswer } from '../convex/utils/page.ts';
const only = process.argv.indexOf('--only'), filter = only < 0 ? null : new Set((process.argv[only + 1] || '').split(','));
const expand = process.argv.includes('--expand-ikea-measurements');
const chosen = JSON.parse(fs.readFileSync(new URL('../test/links/fresh.json', import.meta.url), 'utf8')).links.filter((entry) => !filter || filter.has(entry.id));
const truth = JSON.parse(fs.readFileSync(new URL('../test/links/fresh-truth.json', import.meta.url), 'utf8')).links;
const browser = await chromium.launch({ channel: 'chrome', headless: true });
try {
  let next = 0;
  const worker = async () => {
    while (next < chosen.length) {
      const entry = chosen[next++], context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      try {
        const page = await context.newPage(), hostname = new URL(entry.url).hostname.replace(/^www\./, '');
        await page.route('**/*', (r) => { const u = new URL(r.request().url()); return (u.hostname === hostname || u.hostname.endsWith('.' + hostname)) && !['image', 'media', 'font'].includes(r.request().resourceType()) ? r.continue() : r.abort(); });
        const response = await page.goto(entry.url, { waitUntil: 'domcontentloaded', timeout: 25000 }); await page.waitForTimeout(2000);
        if (expand && entry.id === 'fresh-ikea-sofa' && response?.status() === 200) { await page.getByRole('button', { name: /measurements/i }).first().click({ timeout: 5000 }); await page.waitForTimeout(500); }
        const title = await page.title(), heading = (await page.locator('h1').first().innerText({ timeout: 1000 }).catch(() => '')).trim(), text = (await page.locator('body').innerText({ timeout: 5000 })).slice(0, 100000), status = response?.status() || 0;
        if (status !== 200 || /access denied|verify you are human|captcha/i.test(title)) { console.log(JSON.stringify({ id: entry.id, status, outcome: 'unavailable or blocked' })); continue; }
        if (truth[entry.id]?.nameMust && !truth[entry.id].nameMust.every((word) => (title + '\n' + text).toLowerCase().includes(word))) { console.log(JSON.stringify({ id: entry.id, status, outcome: 'product not verified' })); continue; }
        const where = heading ? text.indexOf(heading) : -1, markdown = where < 0 ? text : text.slice(0, where) + '# ' + heading.replace(/\s+/g, ' ') + text.slice(where + heading.length);
        const product = readAnswer({ markdown, json: { is_furniture_product: true, kind: entry.kind }, metadata: { title, statusCode: status } }, entry.url, null);
        console.log(JSON.stringify({ id: entry.id, status, expanded: expand && entry.id === 'fresh-ikea-sofa', outcome: product ? 'parsed' : 'no product', ...(product ? { w: product.w, d: product.d, h: product.h, price: product.price, currency: product.currency } : {}) }));
      } catch (e) { console.log(JSON.stringify({ id: entry.id, outcome: 'unavailable', reason: String(e.message).split('\n')[0].slice(0, 140) })); }
      finally { await context.close(); }
    }
  };
  await Promise.all([worker(), worker()]);
} finally { await browser.close(); }
