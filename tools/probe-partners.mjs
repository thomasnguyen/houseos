// One small, real question to one partner, through the app's own code: proof that the wiring works once a key is set.
// THIS SPENDS MONEY (cents). It says what it will do and waits for you to type "spend". Without a key it asks nobody anything.
//   node tools/probe-partners.mjs firecrawl [--link <a shop's product page>]     1 page read
//   node tools/probe-partners.mjs ask                                            1 question to Ask: 1 to 5 model calls
//   node tools/probe-partners.mjs assemblyai [--say "make the walls green"]      1 token and 1 session of a few seconds. The Mac's own voice speaks
//   node tools/probe-partners.mjs sentry [--page http://localhost:8787]          1 made-up error, from a real page (npm start must be running)
// --convex <address>: which deployment (otherwise CONVEX_URL, then http://127.0.0.1:3210). --spend: the same as typing it, for a script.
// The cap: at most 5 probes per partner a day, written down before the call in a file in the temporary folder (--ledger <file> for another).
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createInterface } from 'node:readline/promises';
import { ConvexHttpClient } from 'convex/browser';
import { anyApi as api } from 'convex/server';

const CAP = 5, CALLS = { firecrawl: 'reads 1 shop page with Firecrawl', ask: 'asks the AI behind Ask 1 question (1 to 5 model calls)', assemblyai: 'opens 1 AssemblyAI session of a few seconds', sentry: 'sends 1 made-up error to Sentry' };
const LINK = 'https://www.ikea.com/us/en/p/ekholma-sofa-hakebo-beige-s29537411/'; // in neither set of the links test, so that test stays clean
const [partner, ...rest] = process.argv.slice(2), opt = (name, other) => { const i = rest.indexOf('--' + name); return i < 0 ? other : rest[i + 1]; }, has = (name) => rest.includes('--' + name);
const wait = (ms) => new Promise((ok) => setTimeout(ok, ms)), stop = (s) => { throw new Error(s); };
const need = createRequire(import.meta.url), json = (f) => need('../web/' + f), C = need('../web/core.js');
const url = opt('convex', process.env.CONVEX_URL || 'http://127.0.0.1:3210'), client = new ConvexHttpClient(url, { logger: false }), visitor = 'probe-' + crypto.randomUUID();

async function agree() {
  const file = opt('ledger', path.join(tmpdir(), 'houseos-probes.json')), day = new Date().toISOString().slice(0, 10); let all = {}; try { all = JSON.parse(readFileSync(file, 'utf8')); } catch (e) { if (e.code !== 'ENOENT') stop(`The count of earlier probes can't be read, so nothing is spent: ${file}`); }
  const key = `${day} ${partner}`, n = all[key] ?? 0; if (!(n < CAP)) stop(`${CAP} probes of ${partner} today already. That is the cap.`);
  console.log(`THIS SPENDS MONEY: it ${CALLS[partner]}, on the key set in ${url}. Probe ${n + 1} of at most ${CAP} today.`);
  if (!has('spend')) {
    if (!process.stdin.isTTY) stop('Nothing was asked for. Add --spend to go ahead.');
    const ask = createInterface({ input: process.stdin, output: process.stdout }), said = await ask.question('Type "spend" to go ahead: '); ask.close(); if (said.trim() !== 'spend') stop('Nothing was asked for.');
  }
  writeFileSync(file, JSON.stringify({ ...all, [key]: n + 1 }));
}
async function house() {
  const made = await client.mutation(api.houses.create, { house: C.furnish(C.load(json('sample-scan.json')), json('showroom.json'), C.loadCatalog(json('catalog.json'))), visitor }); if (!made.ok) stop(made.message);
  const { house: h } = await client.query(api.houses.get, { slug: made.slug }); return { slug: made.slug, room: C.roomsOf(h).find((r) => r.name === 'Living room') };
}
const settled = async (get, busy) => { for (const end = Date.now() + 200_000; Date.now() < end; await wait(400)) { const a = await get(); if (a.status !== busy) return a; } stop('No answer in 200 seconds.'); };

const PROBES = {
  async firecrawl() {
    const { slug } = await house(), r = await client.mutation(api.products.read, { slug, url: opt('link', LINK), visitor }); if (!r.ok) stop(r.message);
    const get = () => client.query(api.products.get, { slug, productId: r.productId }), first = await get(), p = await settled(get, 'reading'); if (first.status === 'ready') stop('This page was read earlier today and that answer was used again, so nothing was proved. Give another --link.');
    if (p.status === 'failed') stop(p.message); console.log(JSON.stringify(p, null, 2)); return `the page was read (${p.status}). Compare the size and price above with the page itself`;
  },
  async ask() {
    const { slug, room } = await house(), t = Date.now(), r = await client.mutation(api.asks.start, { slug, roomId: room.id, request: 'Swap the sofa for a smaller one', selected: room.items.find((i) => i.type === 'sofa').id, visitor }); if (!r.ok) stop(r.message);
    const a = await settled(() => client.query(api.asks.get, { slug, askId: r.askId }), 'thinking'); if (a.status === 'failed') stop(a.message);
    console.log(JSON.stringify({ status: a.answer.status, reply: a.answer.reply, changes: a.answer.changes, refused: a.answer.refused }, null, 2)); return `an answer that parses and passed core.js, in ${((Date.now() - t) / 1000).toFixed(1)} s and ${a.answer.tries} tries`;
  },
  async assemblyai() {
    const words = opt('say', 'make the walls green'), dir = mkdtempSync(path.join(tmpdir(), 'houseos-say-')); let wav; try { execFileSync('say', ['-o', path.join(dir, 'a.wav'), '--data-format=LEI16@16000', '--', words]); wav = readFileSync(path.join(dir, 'a.wav')); } finally { rmSync(dir, { recursive: true }); }
    const { slug } = await house(), t = await client.action(api.voice.token, { slug, visitor }); if (!t.ok) stop(t.message); if (has('token-only')) return 'a token was made. The speech itself was not tried';
    const sound = Buffer.concat([wav.subarray(wav.indexOf('data') + 8), Buffer.alloc(t.sampleRate * 2)]), step = t.sampleRate / 5, turns = new Map(), ws = new WebSocket(`${t.url}&token=${encodeURIComponent(t.token)}`); // 100 ms at a time, then a second of silence
    const closed = new Promise((ok) => { ws.onclose = ws.onerror = ok; }), late = setTimeout(() => ws.close(), 30_000); ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.type === 'Turn') turns.set(m.turn_order, m.transcript); if (m.type === 'Termination') ws.close(); };
    await Promise.race([new Promise((ok) => { ws.onopen = ok; }), closed]); if (ws.readyState !== 1) stop('A token came, but the speech session did not open.');
    for (let i = 0; i < sound.length && ws.readyState === 1; i += step) { ws.send(sound.subarray(i, i + step)); await wait(100); } if (ws.readyState === 1) ws.send('{"type":"Terminate"}'); await closed; clearTimeout(late);
    const heard = [...turns.values()].join(' ').trim(); if (!heard) stop('The session opened, but no words came back.'); return `said "${words}", heard "${heard}"`;
  },
  async sentry() {
    const { chromium } = await import('playwright-core'), browser = await chromium.launch({ channel: 'chrome', headless: true }), page = await browser.newPage(), host = new URL((await client.query(api.status.get, {})).sentryDsn).host, { slug } = await house(); let sent = 0, body = '', answer = null;
    try {
      await page.route((u) => u.host === host, (r) => { if (sent++) return r.abort(); body = r.request().postData() ?? ''; return r.continue(); }); page.on('response', (r) => { if (new URL(r.url()).host === host) answer ??= r.status(); });
      await page.goto(`${opt('page', 'http://localhost:8787')}/?house=${slug}`); await wait(5000); if (sent) stop('The page had an error of its own before the made-up one. It was sent; look at it in Sentry first.');
      await page.evaluate((s) => { setTimeout(() => { throw new Error('HouseOS probe, made up on purpose, in ' + s); }); }, slug); for (let i = 0; i < 50 && answer === null; i++) await wait(200);
      if (answer === null) stop('No report left the page. Is it connected to the same Convex (CONVEX_URL)?'); if (body.includes(slug) || body.includes(visitor)) stop('The report held the house’s link. Do not go live with this.'); if (answer !== 200) stop(`Sentry answered ${answer}.`);
      console.log('What left the page: ' + body.split('\n').filter((l) => l.includes('"exception"')).join('\n')); // the report itself, not the line above it that names the project
      if (/"infer_ip":"(?!never)/.test(body)) stop('Sentry took the report and the house’s link was not in it, but it asks Sentry to note the visitor’s internet address.');
      return 'Sentry took one report, and the house’s link was not in it. Look for "HouseOS probe" in the project';
    } finally { await browser.close(); }
  },
};
try {
  if (!Object.hasOwn(PROBES, partner ?? '')) stop(`Which partner? ${Object.keys(PROBES).join(', ')}. Each one spends a little money.`);
  const on = await client.query(api.status.get, {}).catch(() => stop(`No Convex answers at ${url}. Start it with: npm run convex`));
  if (!(partner === 'sentry' ? on.sentryDsn : on[partner])) stop(`${partner} is off at ${url}: no key is set. Nothing was asked for.`);
  await agree(); console.log(`${partner}: ${await PROBES[partner]()}.`);
} catch (e) { console.error(`${partner ?? 'probe'}: not proved. ${e.message}`); process.exitCode = 1; }
