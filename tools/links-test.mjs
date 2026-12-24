// The test of real shop links: how many does the app read right? The rules are in docs/links.md.
//   node tools/links-test.mjs                    a STAND-IN for Firecrawl on this computer. Proves this tool works; says nothing about real shops
//   node tools/links-test.mjs --live             the development set (12 links, at most three runs) through the app's own Convex functions
//   node tools/links-test.mjs --live --held-out  the held-out set (8 links), each link once and never again
//   node tools/links-test.mjs --fresh             the new set against a local stand-in; no real read
//   node tools/links-test.mjs --fresh --live --fresh-total-cap 69 --url <address>  the new set, only after approval
// --url <Convex address> says which deployment; otherwise CONVEX_URL, then web/live.json. A page read is written in the ledger before it is asked for, and at 60 it stops.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { spawn, spawnSync } from 'node:child_process';
import { closeSync, cpSync, existsSync, mkdirSync, mkdtempSync, openSync, readFileSync, readdirSync, renameSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createInterface } from 'node:readline/promises';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url))), at = (...p) => path.join(ROOT, ...p), json = (f) => JSON.parse(readFileSync(f, 'utf8'));
const LINKS = at('test/links/links.json'), TRUTH = at('test/links/truth.json'), RESULTS = at('test/links/results'), DOC = at('docs/links.md');
const FRESH_LINKS = at('test/links/fresh.json'), FRESH_TRUTH = at('test/links/fresh-truth.json'), FRESH_RESULTS = at('test/links/fresh-results'), FRESH_DOC = at('docs/fresh-links.md');
export const CAP = 60, FRESH_CAP = 10, FRESH_TOTAL_CAP = 69, FRESH_MIN_CHECKED = 6, SETS = ['development', 'held-out'], LEDGER = '/tmp/bb-night/spend.json';
const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));

// ---------- the score ----------
// got: what products.get answered ({ status, message?, product? }). truth: one entry of truth.json. One of:
//   right      name read, and width, depth and height all within 1 cm of the page
//   asked      it said it could not read a size, and nothing it did say disagrees with the page
//   failed     it said plainly that it could not read the page
//   wrong      a size or a price that disagrees with the page, or one the page does not give
//   unchecked  it gave an answer, and we could not open the page to check it. Never counted as right
export function score(got, truth) {
  if (got?.status !== 'ready' && got?.status !== 'needs_size') return { score: 'failed', why: got?.message || 'no answer' };
  const p = got.product ?? {}, known = truth?.truth === 'read', why = [];
  if (!known) return got.status === 'ready' ? { score: 'unchecked', why: 'the shop’s page could not be opened to check this' } : { score: 'asked', why: got.message || '' };
  for (const [side, key] of [['width', 'w'], ['depth', 'd'], ['height', 'h']]) {
    const said = p[key], is = truth[side]; if (said == null) continue;
    if (is == null) why.push(`${side} ${said} m, but the page gives no single ${side}`); else if (!(Math.abs(said - is) <= 0.01 + 1e-9)) why.push(`${side} ${said} m, the page says ${is} m`);
  }
  if (p.price != null && (truth.price == null || Math.abs(p.price - truth.price) > 0.005 || p.currency !== truth.currency)) why.push(`price ${p.price} ${p.currency}, the page says ${truth.price} ${truth.currency}`);
  if (why.length) return { score: 'wrong', why: why.join('; ') };
  if (got.status === 'needs_size') return { score: 'asked', why: got.message || '' };
  if (['w', 'd', 'h'].some((k) => typeof p[k] !== 'number')) return { score: 'wrong', why: 'it called itself ready without all three sizes' };
  const name = String(p.name ?? '').toLowerCase(); if (!truth.nameMust.every((w) => name.includes(w))) return { score: 'wrong', why: `the name “${p.name}” is not this product’s` };
  return { score: 'right', why: p.price == null ? 'price not read' : '' };
}
// Evidence is filled in by a person or agent independently of the app's result.
export const validFreshTruth = (t) => t && ((t.truth === 'unknown' && typeof t.reason === 'string' && !!t.reason.trim()) || (t.truth === 'read' && typeof t.source === 'string' && !!t.source.trim() && typeof t.checkedAt === 'string' && Number.isFinite(Date.parse(t.checkedAt)) && Array.isArray(t.nameMust) && t.nameMust.length > 0 && t.nameMust.every((n) => typeof n === 'string' && n.length > 0 && n === n.toLowerCase()) && ['width', 'depth', 'height', 'price'].every((k) => t[k] === null || (typeof t[k] === 'number' && Number.isFinite(t[k]) && t[k] > 0)) && (t.price === null || typeof t.currency === 'string')));
export const freshTruthReady = (links, file) => file?.reviewed === true && links.every((l) => validFreshTruth(file.links?.[l.id])) && links.filter((l) => file.links[l.id].truth === 'read').length >= FRESH_MIN_CHECKED;
export const tally = (rows) => Object.fromEntries(['right', 'asked', 'failed', 'wrong', 'unchecked'].map((s) => [s, rows.filter((r) => r.score === s).length]));
export const headline = (rows) => { const t = tally(rows); return `Of ${rows.length} links chosen beforehand, ${t.right} read right, ${t.asked} asked for the size, ${t.failed} failed, ${t.wrong} wrong${t.unchecked ? `, ${t.unchecked} answered but could not be checked` : ''}.`; };

// ---------- the ledger ----------
// Counts a page read before it happens. A ledger it cannot understand stops everything. `atLeast`: reads that saved results already prove.
export function takeRead(file, what, atLeast = 0, { fresh = false, totalCap = CAP } = {}) {
  if (![CAP, FRESH_TOTAL_CAP].includes(totalCap) || (!fresh && totalCap !== CAP)) throw new Error('That total cap is not allowed.');
  mkdirSync(path.dirname(file), { recursive: true }); let fd;
  try { fd = openSync(file + '.lock', 'wx'); } catch (e) { if (e.code === 'EEXIST') throw new Error('The ledger is locked. Check the other test before trying again.'); throw e; }
  try {
    if (fresh && !existsSync(file)) throw new Error('The original ledger is missing. Nothing was asked for.');
    const book = existsSync(file) ? json(file) : {};
    if (fresh && (!book.firecrawl || !Array.isArray(book.firecrawl.log))) throw new Error('The original Firecrawl ledger is incomplete. Nothing was asked for.');
    const f = (book.firecrawl ??= { reads: 0, log: [] });
    if (!Number.isInteger(f.reads) || f.reads < 0 || (f.log != null && !Array.isArray(f.log))) throw new Error(`${file} does not say how many pages were read. Nothing was asked for.`);
    f.reads = Math.max(f.reads, atLeast); f.log ??= [];
    if (fresh) {
      const logged = f.log.filter((l) => l.set === 'fresh').length;
      if (f.freshReads != null && (!Number.isInteger(f.freshReads) || f.freshReads < 0)) throw new Error('The fresh count is invalid. Nothing was asked for.');
      f.freshReads = Math.max(f.freshReads ?? 0, logged);
      if (f.freshReads > f.reads) throw new Error('The fresh count exceeds the total. Nothing was asked for.');
      if (f.freshReads >= FRESH_CAP) throw new Error(`The fresh set's cap of ${FRESH_CAP} reads is reached. Nothing more was asked for.`);
    }
    if (f.reads >= totalCap) throw new Error(`The total cap of ${totalCap} page reads is reached. Nothing more was asked for.`);
    f.reads++; if (fresh) f.freshReads++; f.log.push({ at: new Date().toISOString(), ...what, ...(fresh ? { set: 'fresh' } : {}) });
    writeFileSync(file + '.new', JSON.stringify(book, null, 2)); renameSync(file + '.new', file); return f.reads;
  } finally { closeSync(fd); rmSync(file + '.lock'); }
}

// ---------- what may run ----------
export const hashOf = (file) => createHash('sha256').update(readFileSync(file)).digest('hex');
const runsOf = (set) => (existsSync(RESULTS) ? readdirSync(RESULTS).filter((f) => new RegExp(`^${set}-\\d+\\.json$`).test(f)).sort().map((f) => ({ file: path.join(RESULTS, f), ...json(path.join(RESULTS, f)) })) : []);
export function nextRun(set, runs, dev) {
  const open = runs.find((r) => !r.finished); if (set === 'held-out') {
    const last = dev.filter((r) => r.finished).at(-1); if (!last) throw new Error('Run the development set first.');
    if (tally(last.rows).wrong) throw new Error('The last development run still has a wrong answer. Fix the reading first; the held-out links are read once.');
    if (runs.length && !open) throw new Error('The held-out links have been read. They are never read again.');
  } else if (!open && runs.length >= 3) throw new Error('The development set has had its three runs.');
  return open ? { again: open, n: runs.indexOf(open) + 1 } : { again: null, n: runs.length + 1 };
}

// ---------- the app, asked the way its page asks ----------
const PARTNER = /out of credit|busy right now|can’t be read right now/, NO_KEY = /isn’t set up right/; // Firecrawl's trouble, not a reading of the shop's page
async function run({ links, truth, url, ledger, before = 0, done = [], save = () => {}, live, fresh = false, totalCap = CAP }) {
  const { ConvexHttpClient } = await import('convex/browser'), { anyApi: api } = await import('convex/server'), client = new ConvexHttpClient(url), C = createRequire(import.meta.url)('../web/core.js');
  if (!(await client.query(api.status.get, {})).firecrawl) throw new Error('Reading links is off there: no Firecrawl key is set. Nothing was asked for.');
  const house = C.furnish(C.load(json(at('web/sample-scan.json'))), json(at('web/showroom.json')), C.loadCatalog(json(at('web/catalog.json')))), visitor = 'links-test-' + crypto.randomUUID();
  const made = await client.mutation(api.houses.create, { house, visitor }); if (!made.ok) throw new Error(made.message);
  const rows = [...done]; let answered = 0;
  for (const l of links) {
    if (rows.some((r) => r.id === l.id)) continue;
    takeRead(ledger, { link: l.id, set: l.set, ...(live ? {} : { standIn: true }) }, before + rows.length, { fresh, totalCap }); const t = Date.now();
    if (fresh) { rows.push({ id: l.id, shop: l.shop, kind: l.kind, url: l.url, score: 'unchecked', why: 'The test stopped during this attempt; do not retry automatically.', got: null }); save(rows); }
    const asked = await client.mutation(api.products.read, { slug: made.slug, url: l.url, visitor }); // no kind given, as when a person pastes a link
    if (!asked.ok && asked.kind !== 'bad') throw new Error(`Stopped at ${l.id}: ${asked.message}`);
    let got = asked.ok ? { status: 'reading' } : { status: 'failed', message: asked.message }, looks = 0;
    if (asked.ok) for (fresh ? undefined : (rows.push({ id: l.id, shop: l.shop, kind: l.kind, url: l.url, score: 'failed', why: 'the test stopped before an answer came', got: null }), save(rows), rows.pop()); got.status === 'reading' && Date.now() - t < 200_000; looks++) { if (looks) await wait(400); got = await client.query(api.products.get, { slug: made.slug, productId: asked.productId }); }
    if (got.status === 'failed' && (PARTNER.test(got.message) || (NO_KEY.test(got.message) && !answered))) { save(rows); throw new Error(`Stopped at ${l.id}, which stays unread: ${got.message}`); }
    if (fresh) rows.pop();
    const outcome = fresh && truth[l.id]?.truth !== 'read' && ['ready', 'needs_size'].includes(got.status) ? { score: 'unchecked', why: 'The shop’s page could not be independently checked.' } : score(got, truth[l.id]);
    answered++; const row = { id: l.id, shop: l.shop, kind: l.kind, url: l.url, ...outcome, got, seconds: Math.round((Date.now() - t) / 100) / 10, ...(asked.ok && looks === 1 ? { reused: true } : {}) };
    rows.push(row); save(rows); console.log(`${live ? '' : 'stand-in, not a result  '}${row.score.padEnd(9)} ${l.id.padEnd(15)} ${row.why}`);
  }
  return rows;
}
const cm = (m) => (m == null ? '?' : Math.round(m * 1000) / 10), cell = (s) => String(s ?? '').replace(/[|\n<>[\]]/g, ' ');
export const table = (rows, truth) => ['| Link | Shop | Score | App: W × D × H, cm | Page: W × D × H, cm | App: price | Page: price | Note |', '|---|---|---|---|---|---|---|---|', ...rows.map((r) => {
  const p = r.got?.product, t = truth[r.id], known = t?.truth === 'read';
  return `| [${r.id}](${r.url}) | ${cell(r.shop)} | ${r.score} | ${p ? [p.w, p.d, p.h].map(cm).join(' × ') : ''} | ${known ? [t.width, t.depth, t.height].map(cm).join(' × ') : 'unknown'} | ${p?.price != null ? `${p.price} ${cell(p.currency)}` : ''} | ${known ? `${t.price} ${t.currency}` : 'unknown'} | ${cell(r.why)}${r.reused ? ' (an earlier answer from today, not a new read)' : ''} |`;
})].join('\n');
export function report(sets, truth) { // held-out first, always both
  return ['held-out', 'development'].map((s) => { const r = sets[s]; return `### ${s === 'held-out' ? 'Held-out links' : 'Development links'}\n\n${r ? `What the script alone could see (it can’t check a page whose truth is unknown): ${headline(r.rows)} Run ${r.n}, ${new Date(r.started).toLocaleDateString('en-CA')}.\n\n${table(r.rows, truth)}` : 'Not yet measured.'}`; }).join('\n\n');
}

// Only the part between the marks is the tool's. What a reader wrote above and below it stays, the check by hand first of all
export const intoDoc = (doc, text) => { const a = doc.indexOf('<!-- results -->'), b = doc.indexOf('<!-- /results -->'); if (a < 0 || b < a) throw new Error('docs/links.md has lost its marks.'); return `${doc.slice(0, a)}<!-- results -->\n${text}\n${doc.slice(b)}`; };

async function live(set, url) {
  const { links } = json(LINKS), truth = json(TRUTH).links, hash = hashOf(LINKS); if (!readFileSync(DOC, 'utf8').includes(hash)) throw new Error('links.json is not the file whose SHA-256 is in docs/links.md. No link may be swapped.');
  const where = url || process.env.CONVEX_URL || json(at('web/live.json')).convexUrl; if (!where) throw new Error('Which Convex? Give --url <address>, or set CONVEX_URL.');
  const dev = runsOf('development'), runs = runsOf(set), { again, n } = nextRun(set, runs, dev), file = path.join(RESULTS, `${set}-${n}.json`), head = { set, live: true, n, started: again?.started ?? new Date().toISOString(), linksSha256: hash };
  mkdirSync(RESULTS, { recursive: true }); const keep = (rows, finished = null) => writeFileSync(file, JSON.stringify({ ...head, finished, rows }, null, 2) + '\n');
  const before = [...runsOf('development'), ...runsOf('held-out')].filter((r) => r.file !== file).reduce((s, r) => s + r.rows.length, 0);
  const rows = await run({ links: links.filter((l) => l.set === set), truth, url: where, ledger: LEDGER, before, done: again?.rows ?? [], save: (r) => keep(r), live: true }); keep(rows, new Date().toISOString());
  const last = (s) => runsOf(s).filter((r) => r.finished).at(-1), text = report({ development: last('development'), 'held-out': last('held-out') }, truth), doc = readFileSync(DOC, 'utf8');
  writeFileSync(DOC, intoDoc(doc, text)); console.log(`\n${set}: ${headline(rows)}\n${file}`);
  if (rows.some((r) => r.reused)) console.log('Some answers were read earlier today and used again. For a new run after a change, start from an empty local deployment.');
  if (tally(rows).wrong) { console.log('WRONG must be zero before anything is published.'); process.exitCode = 1; }
}

async function liveFresh(url, totalCap) {
  const { links } = json(FRESH_LINKS), truthFile = json(FRESH_TRUTH), truth = truthFile.links, hash = hashOf(FRESH_LINKS);
  if (!readFileSync(FRESH_DOC, 'utf8').includes(hash) || links.length !== 8 || links.some((l) => l.set !== 'fresh')) throw new Error('The fresh list is not the frozen list. Nothing was asked for.');
  if (!freshTruthReady(links, truthFile)) throw new Error(`Check at least ${FRESH_MIN_CHECKED} pages independently and complete the fresh truth file before a live run.`);
  if (!existsSync(LEDGER)) throw new Error('The original ledger is missing. Nothing was asked for.');
  const f = json(LEDGER).firecrawl;
  if (!f || !Number.isInteger(f.reads) || f.reads < 0 || !Array.isArray(f.log) || (f.freshReads != null && (!Number.isInteger(f.freshReads) || f.freshReads < 0))) throw new Error('The original ledger is invalid. Nothing was asked for.');
  const freshCount = Math.max(f.freshReads ?? 0, f.log.filter((l) => l.set === 'fresh').length);
  if (freshCount > f.reads) throw new Error('The fresh count exceeds the total. Nothing was asked for.');
  const file = path.join(FRESH_RESULTS, 'fresh-1.json'), previous = existsSync(file) ? json(file) : null;
  const resultHash = previous ? hashOf(file) : null;
  if (previous?.finished) throw new Error('This set was already run; it is not read again.');
  if (previous && previous.linksSha256 !== hash) throw new Error('The unfinished result belongs to another list.');
  const done = previous?.rows ?? [], remaining = links.filter((l) => !done.some((r) => r.id === l.id)).length;
  if (remaining > FRESH_CAP - freshCount || remaining > totalCap - f.reads) throw new Error(`The remaining ${remaining} links do not fit: ${FRESH_CAP - freshCount} fresh reads and ${totalCap - f.reads} total reads remain.`);
  const where = url || process.env.CONVEX_URL || json(at('web/live.json')).convexUrl; if (!where) throw new Error('Which Convex? Give --url <address>.');
  const destination = new URL(where); if (!['http:', 'https:'].includes(destination.protocol) || destination.username || destination.password || destination.search || destination.hash) throw new Error('Give a Convex address without credentials or query parameters.');
  const git = (...a) => { const r = spawnSync('git', a, { cwd: ROOT, encoding: 'utf8' }); if (r.status !== 0) throw new Error('Could not identify the code commit.'); return r.stdout.trim(); };
  const commit = git('rev-parse', 'HEAD'), truthHash = hashOf(FRESH_TRUTH), changed = git('diff', '--name-only', 'HEAD').split('\n').filter(Boolean).filter((p) => p !== 'test/links/fresh-truth.json');
  if (changed.length) throw new Error('Commit the code changes before testing.');
  if (previous && (previous.commit !== commit || previous.truthSha256 !== truthHash || previous.deployment !== destination.origin)) throw new Error('The commit, truth file, or deployment changed since this run began.');
  if (!process.stdin.isTTY) throw new Error('Interactive approval is required. Nothing was asked for.');
  const ask = createInterface({ input: process.stdin, output: process.stdout });
  const said = await ask.question(`This can spend up to ${remaining} Firecrawl reads. Fresh cap ${FRESH_CAP}; total cap ${totalCap}. Only continue if the owner approved the live reads and this total cap, and the backend runs commit ${commit}. Type spend: `); ask.close();
  if (said.trim() !== 'spend') throw new Error('Nothing was asked for.');
  mkdirSync(FRESH_RESULTS, { recursive: true });
  let fd; const lock = path.join(FRESH_RESULTS, 'fresh.lock');
  try { fd = openSync(lock, 'wx'); } catch (e) { if (e.code === 'EEXIST') throw new Error('The fresh test is locked. Check the other test before trying again.'); throw e; }
  try {
    if ((existsSync(file) ? hashOf(file) : null) !== resultHash) throw new Error('Fresh results changed while waiting. Review them before trying again.');
    const head = { set: 'fresh', live: true, n: 1, started: previous?.started ?? new Date().toISOString(), linksSha256: hash, truthSha256: truthHash, commit, deployment: destination.origin, totalCap };
    const keep = (rows, finished = null) => { writeFileSync(file + '.new', JSON.stringify({ ...head, finished, rows }, null, 2) + '\n'); renameSync(file + '.new', file); };
    const rows = await run({ links, truth, url: where, ledger: LEDGER, done, save: keep, live: true, fresh: true, totalCap }); keep(rows, new Date().toISOString());
    console.log(`\nfresh: ${headline(rows)}\n${file}`);
    if (rows.some((r) => r.reused)) console.log('Some answers were used again; they are not new reads.');
    if (tally(rows).wrong) process.exitCode = 1;
  } finally { closeSync(fd); rmSync(lock); }
}

// ---------- the stand-in: a local Convex of our own, and a Firecrawl that repeats the size words we wrote down ----------
async function standIn(onlyFresh = false) {
  const { links } = json(onlyFresh ? FRESH_LINKS : LINKS);
  const sizes = { sofa: [200, 90, 80], 'coffee table': [100, 60, 45], desk: [120, 60, 75], armchair: [80, 80, 90], bed: [160, 200, 90], 'dining table': [180, 90, 75] };
  const truth = onlyFresh ? Object.fromEntries(links.map((l) => { const [w, d, h] = sizes[l.kind]; return [l.id, { truth: 'read', name: `Sample ${l.kind}`, nameMust: ['sample'], price: 100, currency: 'USD', width: w / 100, depth: d / 100, height: h / 100, sizeWords: [`Width: ${w} cm`, `Depth: ${d} cm`, `Height: ${h} cm`] }]; })) : json(TRUTH).links;
  const byUrl = new Map(links.map((l) => [l.url, l])), { cleanUrl } = await import('../convex/utils/address.ts'); for (const l of links) byUrl.set(cleanUrl(l.url).url, l);
  let calls = 0;
  const server = http.createServer(async (q, r) => { let raw = ''; for await (const d of q) raw += d; const l = byUrl.get(JSON.parse(raw || '{}').url), t = l && truth[l.id], send = (c, o) => { r.writeHead(c, { 'content-type': 'application/json' }); r.end(JSON.stringify(o)); };
    calls++;
    if (!t || t.truth !== 'read') return send(500, { success: false }); const price = '$' + t.price.toFixed(2);
    send(200, { success: true, data: { markdown: `# ${t.name}\n\n${price}\n\n${t.sizeWords.join('\n\n')}`, json: { is_furniture_product: true, name: t.name, kind: l.kind, size_lines: t.sizeWords, price_text: price }, metadata: { title: t.name, statusCode: 200 } } }); });
  const dir = mkdtempSync(path.join(tmpdir(), 'houseos-links-')), env = { ...process.env, CONVEX_AGENT_MODE: 'anonymous' }; for (const k of Object.keys(env)) if (/^CONVEX_(DEPLOY|URL|SITE|SELF)/.test(k)) delete env[k]; let convex, log = '';
  const stop = async () => { server.closeAllConnections(); server.close(); if (convex?.exitCode === null) { const ended = new Promise((ok) => convex.once('exit', ok)); process.kill(-convex.pid, 'SIGINT'); await Promise.race([ended, wait(5000)]); try { process.kill(-convex.pid, 'SIGKILL'); } catch {} } rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); };
  process.once('SIGINT', () => stop().then(() => process.exit(1)));
  try {
    mkdirSync(path.join(dir, 'web')); for (const f of ['convex', 'convex.json', 'package.json', 'ask.js', 'web/core.js', 'web/catalog.json']) cpSync(at(f), path.join(dir, f), { recursive: true }); symlinkSync(at('node_modules'), path.join(dir, 'node_modules'));
    await new Promise((ok) => server.listen(0, '127.0.0.1', ok)); convex = spawn('npx', ['convex', 'dev', '--typecheck', 'disable'], { cwd: dir, env, detached: true }); for (const s of [convex.stdout, convex.stderr]) s.on('data', (d) => { log += d; });
    for (const end = Date.now() + 90_000; !/functions ready/.test(log);) { if (convex.exitCode !== null || Date.now() > end) throw new Error('The local Convex did not start:\n' + log.slice(-2000)); await wait(200); }
    const url = /Configured a local deployment for (http:\/\/(?:127\.0\.0\.1|localhost):\d+)/.exec(log)?.[1]; if (!url) throw new Error('Only ever a local Convex; its address was not found in the startup log.');
    writeFileSync(path.join(dir, 'vars'), `FIRECRAWL_API_KEY=standin\nFIRECRAWL_BASE_URL=http://127.0.0.1:${server.address().port}`); const set = spawnSync('npx', ['convex', 'env', 'set', '--force', '--from-file', 'vars'], { cwd: dir, env, encoding: 'utf8' }); if (set.status) throw new Error(set.stderr);
    const { ConvexHttpClient } = await import('convex/browser'), { anyApi: api } = await import('convex/server'), c = new ConvexHttpClient(url); for (let i = 0; i < 50 && !(await c.query(api.status.get, {})).firecrawl; i++) await wait(200);
    console.log('STAND-IN, NOT A RESULT: no shop and no partner is asked. The pages below are made up from test data.'); let count = 0;
    if (onlyFresh) {
      const ledger = path.join(dir, 'fresh-spend.json'); writeFileSync(ledger, JSON.stringify({ firecrawl: { reads: 0, log: [] } }));
      const rows = await run({ links, truth, url, ledger, live: false, fresh: true });
      assert.equal(rows.length, 8); assert(rows.every((r) => r.score === 'right'), JSON.stringify(rows)); assert.equal(calls, 8);
      const extra = links.slice(0, 3).map((l, i) => { const u = new URL(l.url); u.searchParams.set('cap-test', String(i)); const x = { ...l, id: l.id + '-cap', url: u.href }; truth[x.id] = truth[l.id]; byUrl.set(cleanUrl(x.url).url, x); return x; });
      await assert.rejects(run({ links: extra, truth, url, ledger, live: false, fresh: true }), /fresh set's cap/);
      const spent = json(ledger).firecrawl; assert.equal(spent.reads, 10); assert.equal(spent.freshReads, 10); assert.equal(calls, 10, 'the eleventh attempt never reached the stand-in');
      console.log('fresh stand-in: eight links read, two more attempts counted, the eleventh blocked before the stand-in; no partner was asked.'); return;
    }
    for (const s of SETS) { const rows = await run({ links: links.filter((l) => l.set === s), truth, url, ledger: path.join(dir, 'spend.json'), before: count, live: false }); count += rows.length; console.log(`stand-in, not a result  ${s}: ${JSON.stringify(tally(rows))}\n`); }
  } finally { await stop(); }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const a = process.argv.slice(2), take = (flag) => { const i = a.indexOf(flag); if (i < 0) return null; if (!a[i + 1] || a[i + 1].startsWith('--')) throw new Error(`${flag} needs a value.`); return a.splice(i, 2)[1]; };
  try {
    const url = take('--url'), cap = take('--fresh-total-cap'), odd = a.filter((x) => !['--live', '--held-out', '--fresh'].includes(x));
    if (odd.length) throw new Error(`Unknown: ${odd.join(' ')}`);
    const isLive = a.includes('--live'), fresh = a.includes('--fresh'), held = a.includes('--held-out');
    if (fresh && held) throw new Error('Choose the fresh set or the held-out set, not both.');
    if (cap != null && (!fresh || !isLive || cap !== String(FRESH_TOTAL_CAP))) throw new Error(`--fresh-total-cap is only available for a fresh live run at ${FRESH_TOTAL_CAP}.`);
    if (!isLive && (url || held)) throw new Error('--held-out and --url need --live.');
    if (isLive && fresh) await liveFresh(url, cap ? FRESH_TOTAL_CAP : CAP);
    else if (isLive) await live(held ? 'held-out' : 'development', url);
    else await standIn(fresh);
  } catch (e) { console.error(e.message); process.exitCode = 1; }
}
