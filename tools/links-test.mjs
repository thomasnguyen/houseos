// The test of real shop links: how many does the app read right? The rules are in docs/links.md.
//   node tools/links-test.mjs                    a STAND-IN for Firecrawl on this computer. Proves this tool works; says nothing about real shops
//   node tools/links-test.mjs --live             the development set (12 links, at most three runs) through the app's own Convex functions
//   node tools/links-test.mjs --live --held-out  the held-out set (8 links), each link once and never again
// --url <Convex address> says which deployment; otherwise CONVEX_URL, then web/live.json. A page read is written in the ledger before it is asked for, and at 60 it stops.
import { createHash } from 'node:crypto';
import { spawn, spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url))), at = (...p) => path.join(ROOT, ...p), json = (f) => JSON.parse(readFileSync(f, 'utf8'));
const LINKS = at('test/links/links.json'), TRUTH = at('test/links/truth.json'), RESULTS = at('test/links/results'), DOC = at('docs/links.md');
export const CAP = 60, SETS = ['development', 'held-out'], LEDGER = '/tmp/bb-night/spend.json';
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
export const tally = (rows) => Object.fromEntries(['right', 'asked', 'failed', 'wrong', 'unchecked'].map((s) => [s, rows.filter((r) => r.score === s).length]));
export const headline = (rows) => { const t = tally(rows); return `Of ${rows.length} links chosen beforehand, ${t.right} read right, ${t.asked} asked for the size, ${t.failed} failed, ${t.wrong} wrong${t.unchecked ? `, ${t.unchecked} answered but could not be checked` : ''}.`; };

// ---------- the ledger ----------
// Counts a page read before it happens. A ledger it cannot understand stops everything. `atLeast`: reads that saved results already prove.
export function takeRead(file, what, atLeast = 0) {
  const book = existsSync(file) ? json(file) : {}, f = (book.firecrawl ??= { reads: 0, log: [] });
  if (!Number.isInteger(f.reads) || f.reads < 0) throw new Error(`${file} does not say how many pages were read. Nothing was asked for.`);
  f.reads = Math.max(f.reads, atLeast); if (f.reads >= CAP) throw new Error(`The cap of ${CAP} page reads is reached. Nothing more was asked for.`);
  f.reads++; (f.log ??= []).push({ at: new Date().toISOString(), ...what });
  mkdirSync(path.dirname(file), { recursive: true }); writeFileSync(file + '.new', JSON.stringify(book, null, 2)); renameSync(file + '.new', file); return f.reads;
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
async function run({ links, truth, url, ledger, before = 0, done = [], save = () => {}, live }) {
  const { ConvexHttpClient } = await import('convex/browser'), { anyApi: api } = await import('convex/server'), client = new ConvexHttpClient(url), C = createRequire(import.meta.url)('../web/core.js');
  if (!(await client.query(api.status.get, {})).firecrawl) throw new Error('Reading links is off there: no Firecrawl key is set. Nothing was asked for.');
  const house = C.furnish(C.load(json(at('web/sample-scan.json'))), json(at('web/showroom.json')), C.loadCatalog(json(at('web/catalog.json')))), visitor = 'links-test-' + crypto.randomUUID();
  const made = await client.mutation(api.houses.create, { house, visitor }); if (!made.ok) throw new Error(made.message);
  const rows = [...done]; let answered = 0;
  for (const l of links) {
    if (rows.some((r) => r.id === l.id)) continue;
    takeRead(ledger, { link: l.id, set: l.set, ...(live ? {} : { standIn: true }) }, before + rows.length); const t = Date.now();
    const asked = await client.mutation(api.products.read, { slug: made.slug, url: l.url, visitor }); // no kind given, as when a person pastes a link
    if (!asked.ok && asked.kind !== 'bad') throw new Error(`Stopped at ${l.id}: ${asked.message}`);
    let got = asked.ok ? { status: 'reading' } : { status: 'failed', message: asked.message }, looks = 0;
    if (asked.ok) for (rows.push({ id: l.id, shop: l.shop, kind: l.kind, url: l.url, score: 'failed', why: 'the test stopped before an answer came', got: null }), save(rows), rows.pop(); got.status === 'reading' && Date.now() - t < 200_000; looks++) { if (looks) await wait(400); got = await client.query(api.products.get, { slug: made.slug, productId: asked.productId }); }
    if (got.status === 'failed' && (PARTNER.test(got.message) || (NO_KEY.test(got.message) && !answered))) { save(rows); throw new Error(`Stopped at ${l.id}, which stays unread: ${got.message}`); }
    answered++; const row = { id: l.id, shop: l.shop, kind: l.kind, url: l.url, ...score(got, truth[l.id]), got, seconds: Math.round((Date.now() - t) / 100) / 10, ...(asked.ok && looks === 1 ? { reused: true } : {}) };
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

// ---------- the stand-in: a local Convex of our own, and a Firecrawl that repeats the size words we wrote down ----------
async function standIn() {
  const { links } = json(LINKS), truth = json(TRUTH).links, byUrl = new Map(links.map((l) => [l.url, l])), { cleanUrl } = await import('../convex/utils/address.ts'); for (const l of links) byUrl.set(cleanUrl(l.url).url, l);
  const server = http.createServer(async (q, r) => { let raw = ''; for await (const d of q) raw += d; const l = byUrl.get(JSON.parse(raw || '{}').url), t = l && truth[l.id], send = (c, o) => { r.writeHead(c, { 'content-type': 'application/json' }); r.end(JSON.stringify(o)); };
    if (!t || t.truth !== 'read') return send(500, { success: false }); const price = '$' + t.price.toFixed(2);
    send(200, { success: true, data: { markdown: `# ${t.name}\n\n${price}\n\n${t.sizeWords.join('\n\n')}`, json: { is_furniture_product: true, name: t.name, kind: l.kind, size_lines: t.sizeWords, price_text: price }, metadata: { title: t.name, statusCode: 200 } } }); });
  const dir = mkdtempSync(path.join(tmpdir(), 'houseos-links-')), env = { ...process.env, CONVEX_AGENT_MODE: 'anonymous' }; for (const k of Object.keys(env)) if (/^CONVEX_(DEPLOY|URL|SITE|SELF)/.test(k)) delete env[k]; let convex, log = '';
  const stop = async () => { server.closeAllConnections(); server.close(); if (convex?.exitCode === null) { const ended = new Promise((ok) => convex.once('exit', ok)); process.kill(-convex.pid, 'SIGINT'); await Promise.race([ended, wait(5000)]); try { process.kill(-convex.pid, 'SIGKILL'); } catch {} } rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); };
  process.once('SIGINT', () => stop().then(() => process.exit(1)));
  try {
    mkdirSync(path.join(dir, 'web')); for (const f of ['convex', 'convex.json', 'package.json', 'ask.js', 'web/core.js', 'web/catalog.json']) cpSync(at(f), path.join(dir, f), { recursive: true }); symlinkSync(at('node_modules'), path.join(dir, 'node_modules'));
    await new Promise((ok) => server.listen(0, '127.0.0.1', ok)); convex = spawn('npx', ['convex', 'dev', '--typecheck', 'disable'], { cwd: dir, env, detached: true }); for (const s of [convex.stdout, convex.stderr]) s.on('data', (d) => { log += d; });
    for (const end = Date.now() + 90_000; !/functions ready/.test(log);) { if (convex.exitCode !== null || Date.now() > end) throw new Error('The local Convex did not start:\n' + log.slice(-2000)); await wait(200); }
    const url = /^CONVEX_URL=["']?([^"'\s#]+)/m.exec(readFileSync(path.join(dir, '.env.local'), 'utf8'))[1]; if (!/^http:\/\/(127\.0\.0\.1|localhost):/.test(url)) throw new Error('Only ever a local Convex.'); // written a moment ago by our own Convex, in our own folder
    writeFileSync(path.join(dir, 'vars'), `FIRECRAWL_API_KEY=standin\nFIRECRAWL_BASE_URL=http://127.0.0.1:${server.address().port}`); const set = spawnSync('npx', ['convex', 'env', 'set', '--force', '--from-file', 'vars'], { cwd: dir, env, encoding: 'utf8' }); if (set.status) throw new Error(set.stderr);
    const { ConvexHttpClient } = await import('convex/browser'), { anyApi: api } = await import('convex/server'), c = new ConvexHttpClient(url); for (let i = 0; i < 50 && !(await c.query(api.status.get, {})).firecrawl; i++) await wait(200);
    console.log('STAND-IN, NOT A RESULT: no shop and no partner is asked. The pages below are made up from the size words in truth.json.'); let count = 0;
    for (const s of SETS) { const rows = await run({ links: links.filter((l) => l.set === s), truth, url, ledger: path.join(dir, 'spend.json'), before: count, live: false }); count += rows.length; console.log(`stand-in, not a result  ${s}: ${JSON.stringify(tally(rows))}\n`); }
  } finally { await stop(); }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const a = process.argv.slice(2), i = a.indexOf('--url'), url = i >= 0 ? a.splice(i, 2)[1] : null, odd = a.filter((x) => !['--live', '--held-out'].includes(x));
  try { if (odd.length) throw new Error(`Unknown: ${odd.join(' ')}`); if (a.includes('--live')) await live(a.includes('--held-out') ? 'held-out' : 'development', url); else if (a.length || url) throw new Error('--held-out and --url need --live.'); else await standIn(); } catch (e) { console.error(e.message); process.exitCode = 1; }
}
