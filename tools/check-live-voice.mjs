// Exercises synthetic speech through the deployed browser, AssemblyAI, Ask, and Convex.
// --prepare checks the browser and audio without paid calls. --live --spend reserves one
// speech session and one Ask before pressing the microphone. No Firecrawl calls are made.
// A new anonymous sample house is created and remains because there is no delete API.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright-core';
import { ConvexHttpClient } from 'convex/browser';
import { anyApi as api } from 'convex/server';

const prepare = process.argv.includes('--prepare'), live = process.argv.includes('--live'), spend = process.argv.includes('--spend');
if (prepare === live || (live && !spend)) throw new Error('Use --prepare, or --live --spend to reserve one paid voice session and one Ask.');
const base = 'https://determined-okapi-225.convex.site', dir = mkdtempSync(join(tmpdir(), 'houseos-voice-check-')), raw = join(dir, 'speech.wav'), wav = join(dir, 'input.wav');
execFileSync('say', ['-o', raw, '--data-format=LEI16@16000', '--', 'Make the walls green.']);
execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-i', raw, '-af', 'adelay=1500:all=1,apad=pad_dur=3', '-ar', '48000', '-ac', '1', '-c:a', 'pcm_s16le', wav]);

// Follow the existing five-per-partner daily probe cap; reserve at most one minute
// of speech and one Ask (up to five model calls), before any paid operation.
function reserve() {
  const day = new Date().toISOString().slice(0, 10), capFile = join(tmpdir(), 'houseos-probes.json'), spendFile = '/tmp/bb-night/spend.json';
  let caps; try { caps = JSON.parse(readFileSync(capFile, 'utf8')); } catch (e) { if (e.code !== 'ENOENT') throw e; caps = {}; }
  const keys = [`${day} assemblyai`, `${day} ask`];
  for (const key of keys) if ((caps[key] ?? 0) >= 5) throw new Error(`The daily probe limit has been reached for ${key}.`);
  const ledger = JSON.parse(readFileSync(spendFile, 'utf8'));
  if (!ledger.firecrawl || !ledger.assemblyai || !Array.isArray(ledger.assemblyai.log)) throw new Error('The project spend ledger is incomplete.');
  for (const key of keys) caps[key] = (caps[key] ?? 0) + 1;
  const at = new Date().toISOString(); ledger.assemblyai.seconds += 60; ledger.assemblyai.log.push({ at, amount: 60, what: 'reserved for one synthetic speech session through the live browser' });
  ledger.ask ??= { questions: 0, log: [] }; ledger.ask.questions += 1; ledger.ask.log.push({ at, amount: 1, maxModelCalls: 5, what: 'reserved for the live browser synthetic voice check' });
  writeFileSync(capFile, JSON.stringify(caps)); writeFileSync(spendFile, JSON.stringify(ledger, null, 2));
}

const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', `--use-file-for-fake-audio-capture=${wav}`] });
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, permissions: ['microphone'] });
const page = await context.newPage(), errors = [], observed = { voiceToken: 0, askStart: 0, productRead: 0, assemblySocket: false, answerReady: false };
page.on('pageerror', (e) => errors.push(e.name));
page.on('websocket', (ws) => {
  try { if (new URL(ws.url()).hostname.endsWith('.assemblyai.com')) observed.assemblySocket = true; } catch {}
  const walk = (x, f) => { if (!x || typeof x !== 'object') return; f(x); Object.values(x).forEach((v) => walk(v, f)); };
  ws.on('framesent', ({ payload }) => { try { walk(JSON.parse(String(payload)), (x) => { if (x.udfPath === 'voice:token') observed.voiceToken++; if (x.udfPath === 'asks:start') observed.askStart++; if (x.udfPath === 'products:read') observed.productRead++; }); } catch {} });
  ws.on('framereceived', ({ payload }) => { try { walk(JSON.parse(String(payload)), (x) => { if (x.status === 'ready' && Array.isArray(x.answer?.changes) && x.answer.changes.some((c) => c.kind === 'wall')) observed.answerReady = true; }); } catch {} });
});
try {
  await page.goto(base + '/?focus=room:Living%20room', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector("canvas[data-settled='1']", { timeout: 45000 });
  await page.locator('#orb').click(); await page.locator('#mic').waitFor({ state: 'visible' });
  const before = await page.evaluate(() => window.Core.roomsOf(window.__house.house).find((r) => r.name === 'Living room').wall);
  assert.match(before, /^#[0-9a-f]{6}$/i);
  if (prepare) console.log('Preparation passed: generated synthetic speech and opened the deployed microphone control; no provider was called.');
  else {
    reserve();
    await page.evaluate(() => { window.__voiceCheckSeen = []; setInterval(() => { const v = document.querySelector('#say')?.value || ''; if (v && !window.__voiceCheckSeen.includes(v)) window.__voiceCheckSeen.push(v); }, 50); });
    await page.locator('#mic').click();
    await page.waitForFunction(() => window.__voiceCheckSeen.some((s) => /green/i.test(s) && /wall/i.test(s)), null, { timeout: 30000 });
    const transcript = await page.evaluate(() => window.__voiceCheckSeen.find((s) => /green/i.test(s) && /wall/i.test(s)));
    await page.waitForFunction((old) => window.Core.roomsOf(window.__house.house).find((r) => r.name === 'Living room').wall !== old, before, { timeout: 90000 });
    const after = await page.evaluate(() => window.Core.roomsOf(window.__house.house).find((r) => r.name === 'Living room').wall);
    const [r, g, b] = [1, 3, 5].map((at) => parseInt(after.slice(at, at + 2), 16));
    assert(g > r && g > b, `The wall changed to ${after}, but its green channel is not dominant.`);
    assert(observed.voiceToken && observed.assemblySocket && observed.askStart && observed.answerReady, 'The live speech token, AssemblyAI connection, Ask request and wall-changing answer must all be observed.');
    assert.equal(observed.productRead, 0, 'The browser must not request a shop reading.');
    const slug = new URL(page.url()).searchParams.get('house'), client = new ConvexHttpClient('https://determined-okapi-225.convex.cloud');
    assert(slug, 'The app must have saved an anonymous house.');
    let saved = false; for (let n = 0; n < 100 && !saved; n++) { const h = await client.query(api.houses.get, { slug }); saved = h?.house.floors.flatMap((f) => f.rooms).some((room) => room.name === 'Living room' && room.wall === after); if (!saved) await new Promise((ok) => setTimeout(ok, 200)); }
    assert(saved, 'The changed wall must reach the production backend.');
    assert.deepEqual(errors, []);
    console.log(JSON.stringify({ outcome: 'passed', transcript, wallBefore: before, wallAfter: after, device: 'headless Chrome, phone-sized viewport, synthetic speech', observed, saved, firecrawl: 'not called', testHouse: 'one anonymous house remains' }));
  }
} catch (e) {
  console.error(JSON.stringify({ outcome: 'failed', message: String(e.message).split('\n')[0].slice(0, 220), transcript: live ? await page.evaluate(() => window.__voiceCheckSeen || []).catch(() => []) : [], note: live ? 'A reserved voice session or Ask may have been spent; an anonymous house may remain.' : 'No paid action was attempted.' }));
  process.exitCode = 1;
} finally { await context.close(); await browser.close(); }
