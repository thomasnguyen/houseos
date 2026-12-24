// Checks the live page's outgoing error report without sending it to Sentry.
//   node tools/check-live-sentry.mjs          the report is captured and stopped
//   node tools/check-live-sentry.mjs --send   the one made-up error is let through, only if it passes every check first, and Sentry's answer is printed
// Only the HouseOS site and its Convex endpoint may be contacted; Sentry requests are captured and aborted.
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';

const browser = await chromium.launch({ channel: 'chrome', headless: true });
const page = await browser.newPage();
const reports = [], send = process.argv.includes('--send'), answers = [];
// what may never be in it: an address, a request to work one out, or the link of a house
const clean = (r) => r.includes('HouseOS privacy probe example') && !/"infer_ip"\s*:\s*"(?!never)/.test(r) && !/"ip_address"\s*:/.test(r) && !/[?&]house=|\/h\//.test(r);
await page.route('**/*', async (route) => {
  const url = new URL(route.request().url());
  if (/(^|\.)sentry\.io$/i.test(url.hostname)) {
    const report = route.request().postData() || '';
    reports.push(report);
    if (!send || reports.length > 1 || !clean(report)) return route.abort();
    const answer = await route.fetch();
    answers.push(answer.status());
    return route.fulfill({ response: answer });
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
  assert(clean(report), 'the report must not hold a house link');
  if (send) assert.deepEqual(answers, [200], 'Sentry took the report');
  console.log(`Live page: one test report, no IP field, no request to infer an IP, no house link. ${send ? 'Sentry answered 200: it took it.' : 'It was stopped here: Sentry did not receive it.'}`);
} finally {
  await browser.close();
}
