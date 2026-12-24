// Checks the live page's outgoing error report without sending it to Sentry.
// Only the HouseOS site and its Convex endpoint may be contacted; Sentry requests are captured and aborted.
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';

const browser = await chromium.launch({ channel: 'chrome', headless: true });
const page = await browser.newPage();
const reports = [];
await page.route('**/*', async (route) => {
  const url = new URL(route.request().url());
  if (/(^|\.)sentry\.io$/i.test(url.hostname)) {
    reports.push(route.request().postData() || '');
    return route.abort();
  }
  if (['determined-okapi-225.convex.site', 'determined-okapi-225.convex.cloud'].includes(url.hostname)) return route.continue();
  return route.abort();
});
try {
  await page.goto('https://determined-okapi-225.convex.site/?showroom', { waitUntil: 'domcontentloaded', timeout: 30000 });
  await page.waitForTimeout(12000);
  assert.equal(reports.length, 0, 'the page reported an error before the test');
  await page.evaluate(() => { setTimeout(() => { throw new Error('HouseOS privacy probe example'); }, 0); });
  await page.waitForTimeout(6000);
  assert.equal(reports.length, 1, 'one report should be intercepted');
  const report = reports[0];
  assert(report.includes('HouseOS privacy probe example'), 'the intercepted report contains the test error');
  assert(!/"infer_ip"\s*:\s*"(?!never)/.test(report), 'the report must not ask Sentry to infer an IP');
  assert(!/"ip_address"\s*:/.test(report), 'the report must not contain an IP address');
  console.log('Live page: one test report intercepted and blocked; no IP field or request to infer an IP. Sentry did not receive it.');
} finally {
  await browser.close();
}
