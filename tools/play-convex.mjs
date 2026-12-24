// Plays the whole backend on this computer: npm run test:convex. About two minutes: it waits out the model's real time limit.
// It copies convex/ to an empty folder and runs a local, anonymous Convex there, so your own local data, keys and .env.local stay as they are.
// Firecrawl, the model and AssemblyAI are a STAND-IN server in this file. What passes here shows our side works; it says nothing about the partners themselves.
import assert from 'node:assert';
import http from 'node:http';
import { spawn, spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ConvexClient, ConvexHttpClient } from 'convex/browser';
import { anyApi as api } from 'convex/server';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url))), need = createRequire(import.meta.url), C = need('../web/core.js'), json = (f) => JSON.parse(readFileSync(path.join(ROOT, f), 'utf8')), t0 = Date.now();
const wait = (ms) => new Promise((ok) => setTimeout(ok, ms)), say = (s) => console.log(`${((Date.now() - t0) / 1000).toFixed(1).padStart(5)}s  ${s}`);
const until = async (what, f, ms = 20000) => { for (const end = Date.now() + ms; ;) { const v = await f(); if (v) return v; if (Date.now() > end) throw new Error('waited too long for ' + what); await wait(150); } };

// ---------- the stand-in for the three partners ----------
const KEYS = { FIRECRAWL_API_KEY: 'standin-firecrawl-k3y', ASSEMBLYAI_API_KEY: 'standin-assembly-k3y' }, heard = [];
let modelSays = () => ({}), tokenMode = 'ok';
const page = (name, lines, price) => ({ markdown: `# ${name}\n\n${price}\n\n${lines.join('\n')}`, json: { is_furniture_product: true, name, kind: 'sofa', size_lines: lines, price_text: price }, metadata: { title: name, statusCode: 200 } });
const PAGES = {
  '/small-sofa': page('Small sofa, rust', ['Overall: 62"W x 33"D x 32"H'], '$649.00'), '/big-sofa': page('Endless sofa', ['Width: 460 cm', 'Depth: 180 cm', 'Height: 90 cm'], '$2,999.00'),
  '/probe-sofa': page('Probe sofa', ['Overall: 62"W x 33"D x 32"H'], '$649.00'), '/no-depth': page('Mystery sofa', ['Width: 180 cm', 'Height: 80 cm'], '1.299,00 €'), '/liar': { ...page('Quiet sofa', ['Free delivery'], '$10.00'), json: { is_furniture_product: true, name: 'Quiet sofa', kind: 'sofa', size_lines: ['Width: 200 cm', 'Depth: 90 cm', 'Height: 80 cm'], price_text: '$1.00' } },
  '/two-sizes': page('Double sofa', ['Overall: 84"W x 36"D x 30"H', 'Product Dimensions: 84"W x 36"D x 33"H'], '$700.00'),
  '/bare': page('Bare sofa', ['Dimensions: 228 x 95 x 83 cm'], '$700.00'),
  '/article': { markdown: '# Ten nice sofas', json: { is_furniture_product: false, name: 'Ten nice sofas', size_lines: [] }, metadata: { statusCode: 200 } },
};
const standIn = http.createServer(async (q, r) => {
  let raw = ''; for await (const d of q) raw += d; const body = JSON.parse(raw || '{}'), send = (code, o) => { r.writeHead(code, { 'content-type': 'application/json' }); r.end(JSON.stringify(o)); }; heard.push({ path: q.url, auth: q.headers.authorization, body });
  if (q.url === '/v2/scrape') { const p = new URL(body.url).pathname; return p === '/down' ? send(500, { success: false, error: 'LEAK-ME from outside' }) : send(200, { success: true, data: PAGES[p] || PAGES['/article'] }); }
  if (q.url === '/chat/completions' && raw.includes('NEVER-ANSWER')) return;
  if (q.url === '/chat/completions') { const s = modelSays(body); return s.status ? send(s.status, { error: { message: 'LEAK-ME from outside' } }) : send(200, { choices: [{ message: { role: 'assistant', content: typeof s === 'string' ? s : JSON.stringify(s), reasoning_content: 'hm' }, finish_reason: 'stop' }] }); }
  if (q.url === '/v1/token') return tokenMode === 'hang' ? undefined : send(200, { token: 'short-lived-token', expires_in_seconds: body.expires_in_seconds });
  send(404, {});
});

// Only in the copy: makes a day pass for a link, leaves one half read, and uses turns up without spending them on a partner
const HELPERS = `import { mutation, query } from './_generated/server'; import { internal } from './_generated/api'; import { v } from 'convex/values'; import { houseBySlug } from './utils/access'; import { takePaidTurn } from './utils/limits';
export const age = mutation({ args: { url: v.string() }, handler: async (ctx, { url }) => { for (const p of await ctx.db.query('products').withIndex('by_url', (q) => q.eq('url', url)).collect()) await ctx.db.patch(p._id, { startedAt: p.startedAt - 2 * 86400000 }); } });
export const stuck = mutation({ args: { slug: v.string() }, handler: async (ctx, { slug }) => { const h = await houseBySlug(ctx, slug), startedAt = Date.now(), productId = await ctx.db.insert('products', { houseId: h!._id, url: 'https://a.com/', shop: 'a.com', startedAt, status: 'reading', name: '', type: null, price: null, currency: null, w: null, d: null, h: null, color: '#b9aea4', sizeFrom: null }); await ctx.scheduler.runAfter(0, internal.firecrawl.giveUp, { productId, startedAt }); return productId; } });
export const drain = mutation({ args: { name: v.union(v.literal('link'), v.literal('ask'), v.literal('voice')), slug: v.optional(v.string()), from: v.number() }, handler: async (ctx, { name, slug, from }) => { const h = slug && (await houseBySlug(ctx, slug)); for (let i = 0; i < 25; i++) { const r = await takePaidTurn(ctx, name, h ? h._id : 'nobody-' + (from + i)); if (r) return { turns: i, message: r.message }; } return { turns: 25, message: null }; } });
export const fill = mutation({ args: { slug: v.string(), from: v.number(), to: v.number(), status: v.union(v.literal('failed'), v.literal('ready')) }, handler: async (ctx, { slug, from, to, status }) => { const h = await houseBySlug(ctx, slug); for (let i = from; i < to; i++) await ctx.db.insert('products', { houseId: h!._id, url: 'https://full.example.com/' + i, shop: 'full.example.com', startedAt: 1, status, name: 'x', type: 'sofa', price: null, currency: null, w: 2, d: 1, h: 1, color: '#b9aea4', sizeFrom: null }); } });
export const crowd = mutation({ args: { slug: v.string(), n: v.number() }, handler: async (ctx, { slug, n }) => { const h = await houseBySlug(ctx, slug); for (let i = 0; i < n; i++) await ctx.db.insert('presence', { houseId: h!._id, visitor: 'long-gone-' + i, publicId: 'x', name: 'x', colour: '#000000', roomId: null, pieceId: null, seenAt: 1 }); await ctx.scheduler.runAfter(0, internal.presence.sweep, {}); } });
export const gone = query({ args: {}, handler: async (ctx) => (await ctx.db.query('presence').withIndex('by_seenAt', (q) => q.eq('seenAt', 1)).collect()).length });`;

// ---------- a Convex of our own ----------
const dir = mkdtempSync(path.join(tmpdir(), 'houseos-convex-')); let convex, log = '', client; const clients = [];
const env = { ...process.env, CONVEX_AGENT_MODE: 'anonymous' }; for (const k of Object.keys(env)) if (/^CONVEX_(DEPLOY|URL|SITE|SELF)/.test(k)) delete env[k];
const cli = (args, input) => { const r = spawnSync('npx', ['convex', ...args], { cwd: dir, env, input, encoding: 'utf8' }); assert.equal(r.status, 0, r.stderr); };
const setEnv = (o) => { writeFileSync(path.join(dir, 'vars'), Object.entries(o).map(([k, v]) => `${k}=${v}`).join('\n')); cli(['env', 'set', '--force', '--from-file', 'vars']); };
async function stop() {
  clients.forEach((c) => c.close()); standIn.closeAllConnections(); standIn.close();
  if (convex?.exitCode === null) { const ended = new Promise((ok) => convex.once('exit', ok)); process.kill(-convex.pid, 'SIGINT'); await Promise.race([ended, wait(5000)]); try { process.kill(-convex.pid, 'SIGKILL'); } catch {} }
  rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}

async function main() {
  mkdirSync(path.join(dir, 'web')); for (const f of ['convex', 'convex.json', 'package.json', 'ask.js', 'web/core.js', 'web/catalog.json']) cpSync(path.join(ROOT, f), path.join(dir, f), { recursive: true }); symlinkSync(path.join(ROOT, 'node_modules'), path.join(dir, 'node_modules'));
  writeFileSync(path.join(dir, 'convex', 'testonly.ts'), HELPERS);
  await new Promise((ok) => standIn.listen(0, '127.0.0.1', ok)); const base = `http://127.0.0.1:${standIn.address().port}`;
  convex = spawn('npx', ['convex', 'dev', '--typecheck', 'disable'], { cwd: dir, env, detached: true }); for (const s of [convex.stdout, convex.stderr]) s.on('data', (d) => { log += d; });
  await until('Convex to start', () => { assert(convex.exitCode === null, 'Convex stopped:\n' + log); return /functions ready/.test(log); }, 90000);
  const at = Object.fromEntries(readFileSync(path.join(dir, '.env.local'), 'utf8').split('\n').filter((l) => /^CONVEX_\w+=/.test(l)).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).replace(/\s*#.*$/, '').replace(/"/g, '')]));
  assert.match(at.CONVEX_URL, /^http:\/\/(127\.0\.0\.1|localhost):/, 'only ever a local Convex'); client = new ConvexHttpClient(at.CONVEX_URL); say('a local Convex is up');

  const q = (f, a) => client.query(f, a), m = (f, a) => client.mutation(f, a), no = async (p, kind, words) => { const r = await p; assert.equal(r.ok, false); assert.equal(r.kind, kind, JSON.stringify(r)); if (words) assert.match(r.message, words); return r; };
  // Convex itself turns these away: the shape is wrong, so none of our code runs (convex/utils/shapes.ts)
  const misshapen = async (p, words) => { await assert.rejects(p, (e) => { assert.match(e.message, /ArgumentValidationError/); assert.match(e.message, words); return true; }); };
  const ann = 'ann-secret-visitor-1', ben = 'ben-secret-visitor-2';

  // ---------- a house ----------
  const catalog = C.loadCatalog(json('web/catalog.json')), made = C.furnish(C.load(json('web/sample-scan.json')), json('web/showroom.json'), catalog), created = await m(api.houses.create, { house: made, visitor: ann }), slug = created.slug;
  assert(created.ok); assert.match(slug, /^[\w-]{24}$/); const got = await q(api.houses.get, { slug }), plain = (o) => JSON.parse(JSON.stringify(o));
  assert.deepEqual(got.house.floors.map((f) => f.rooms.map((r) => [r.name, r.items, r.fittings, r.wall, r.floor])), plain(made.floors.map((f) => f.rooms.map((r) => [r.name, r.items, r.fittings, r.wall, r.floor]))), 'the house comes back as it went in, lamps too');
  assert.equal(await q(api.houses.get, { slug: 'x'.repeat(24) }), null); await no(m(api.houses.create, { house: { floors: [] }, visitor: ann }), 'bad'); 
  await misshapen(m(api.houses.create, { house: null, visitor: ann }), /v\.object/); await misshapen(m(api.houses.create, { house: { x: 'y' }, visitor: ann }), /floors/); await misshapen(m(api.houses.create, { house: { ...plain(made), owner: 'me' }, visitor: ann }), /owner/);
  { const odd = (change) => { const h = plain(made); change(h.floors[0].rooms[0]); return m(api.houses.create, { house: h, visitor: ann }); }; await misshapen(odd((r) => { r.items = [{ x: '1' }]; }), /v\.float64/); await misshapen(odd((r) => { r.poly = 'round'; }), /v\.array/); await misshapen(odd((r) => { r.openings = [{ script: 'x' }]; }), /script/);
    const older = await odd((r) => { delete r.fittings; delete r.wall; r.openings.forEach((o) => { o.edge = String(o.edge); }); r.items.forEach((i) => { delete i.color; }); }); assert(older.ok, 'an older house, with fields missing and wall numbers as text');
    const [was, now] = [made, (await q(api.houses.get, { slug: older.slug })).house].map((h) => h.floors[0].rooms[0]); assert.deepEqual([now.items.length, now.fittings], [was.items.length, []]); assert(now.openings.length >= was.openings.length && now.openings.every((o) => typeof o.edge === 'number')); }
  { const most = { bytes: JSON.stringify(made).length }, heavy = (n) => { const h = plain(made); h.floors[0].rooms[0].items[0].name = 'y'.repeat(n); return h; }; assert(most.bytes * 10 < 300_000, `the sample house has ${most.bytes} characters`); assert((await m(api.houses.create, { house: heavy(200_000), visitor: ann })).ok); await no(m(api.houses.create, { house: heavy(1_400_000), visitor: ann }), 'bad', /too big/); }
  { const bad = await no(m(api.houses.create, { house: { floors: [{ rooms: [{ id: 'x'.repeat(81), poly: [[0, 0], [4, 0], [4, 4]] }] }] }, visitor: ann }), 'bad'); assert(!/undefined|function|null/.test(bad.message)); } // never a crash's own words
  { const lie = plain(made), all = lie.floors.flatMap((f) => f.rooms.flatMap((r) => r.items)), dear = all.find((i) => i.sku), own = all.find((i) => !i.sku && i.type !== 'fixture'); Object.assign(dear, { price: 1, w: 0.2 }); Object.assign(own, { sku: 'link-elsewhere', price: 7 });
    const back = (await q(api.houses.get, { slug: (await m(api.houses.create, { house: lie, visitor: ann })).slug })).house.floors.flatMap((f) => f.rooms.flatMap((r) => r.items)), at = (id) => back.find((i) => i.id === id), real = catalog.find((c) => c.sku === dear.sku); assert.deepEqual([at(dear.id).price, at(dear.id).w], [real.price, real.w], 'a new house can’t make a price or a size up'); assert.deepEqual([at(own.id).price, at(own.id).sku], [0, undefined]); }
  say('a house is saved and opened again');

  // ---------- no keys ----------
  const living = got.house.floors.flatMap((f) => f.rooms).find((r) => r.name === 'Living room'), roomId = living.id, link = (p) => `https://www.nice-sofas.example.com${p}`, readLink = (p, more) => m(api.products.read, { slug, url: link(p), visitor: ann, ...more });
  assert.deepEqual(await q(api.status.get, {}), { firecrawl: false, ask: false, assemblyai: false, sentryDsn: null }); await no(readLink('/small-sofa'), 'off'); await no(m(api.asks.start, { slug, roomId, request: 'hello', visitor: ann }), 'off'); await no(client.action(api.voice.token, { slug, visitor: ann }), 'off'); assert.equal(heard.length, 0);
  for (const { url } of json('web/examples.json')) { const r = await m(api.products.read, { slug, url, visitor: ann }), p = await q(api.products.get, { slug, productId: r.productId }), again = await m(api.products.read, { slug, url, visitor: ann }); assert.equal(p.status, 'ready'); assert(p.product.w && p.product.price && p.product.readAt < Date.now() && p.product.sizeFrom === 'page'); assert.equal(again.productId, r.productId); await no(readLink('/small-sofa'), 'off'); await no(m(api.products.read, { slug, url: url + '?x=1', visitor: ann }), 'off'); } assert.equal(heard.length, 0, 'the example links need nobody');
  say('without keys: links, Ask and speaking say they are off, the rest works, and the example links answer from the reading we keep');
  // tools/probe-partners.mjs, which asks the real partners when there are keys: here it meets the same stand-in
  const probe = (...a) => new Promise((ok) => { const p = spawn('node', [path.join(ROOT, 'tools/probe-partners.mjs'), ...a, '--convex', at.CONVEX_URL, '--ledger', path.join(dir, 'probes.json')], { stdio: ['ignore', 'pipe', 'pipe'] }); let out = ''; for (const s of [p.stdout, p.stderr]) s.on('data', (d) => { out += d; }); p.once('close', (code) => ok({ code, out })); });
  for (const p of ['firecrawl', 'ask', 'assemblyai', 'sentry']) { const r = await probe(p, '--spend'); assert.equal(r.code, 1); assert.match(r.out, /no key is set\. Nothing was asked for/); } assert.equal(heard.length, 0);
  // Ask on our own proxy (Cloudflare), using a stand-in: the main model answers, and when it is busy the backup does
  setEnv({ AI_PROXY_URL: base + '/', AI_PROXY_TOKEN: 'standin-proxy-k3y' }); await until('the proxy', async () => (await q(api.status.get, {})).ask);
  { const couch = living.items.find((i) => i.type === 'sofa'), put = async (says) => { modelSays = says; const r = await m(api.asks.start, { slug, roomId, request: 'Remove the sofa', visitor: ann }); assert(r.ok, JSON.stringify(r)); return until('the answer', async () => { const a = await q(api.asks.get, { slug, askId: r.askId }); return a.status !== 'thinking' && a; }, 30000); }, gone = { reply: 'Gone.', changes: [{ do: 'remove', id: couch.id, why: 'More floor.' }], cannot: [] };
    const one = await put(() => gone), first = heard.at(-1); assert.equal(one.answer.status, 'done', JSON.stringify(one)); assert.equal(first.auth, 'Bearer standin-proxy-k3y'); assert.match(first.body.model, /gpt-oss-120b$/); assert.equal(first.body.messages[0].content, 'Reasoning: low');
    const two = await put((b) => (/gpt-oss/.test(b.model) ? { status: 503 } : gone)); assert.equal(two.answer.status, 'done'); assert.match(heard.at(-1).body.model, /llama-4-scout/); const n = heard.length, shut = await put(() => ({ status: 401 })); assert.equal(shut.status, 'failed'); assert.equal(heard.length, n + 1, 'a refused key is not tried twice'); }
  say('Ask on our own proxy: the main model answers, the backup steps in when it is busy');
  setEnv({ ...KEYS, SENTRY_DSN: 'https://public:LEAK-ME@o0.ingest.sentry.io/1', FIRECRAWL_BASE_URL: base, ASSEMBLYAI_BASE_URL: base }); await until('the keys', async () => (await q(api.status.get, {})).firecrawl); assert.equal((await q(api.status.get, {})).sentryDsn, null, 'an address with a secret in it stays here');
  const asked = Date.now(), silent = await m(api.asks.start, { slug, roomId, request: 'NEVER-ANSWER', visitor: ann }); assert(silent.ok); // The model says nothing: looked at again near the end

  // ---------- two people ----------
  const bens = new ConvexClient(at.CONVEX_URL); clients.push(bens); let seen = null; bens.onUpdate(api.houses.get, { slug }, (h) => { seen = h; });
  const a1 = await m(api.presence.beat, { slug, visitor: ann, roomId, pieceId: null }), b1 = await m(api.presence.beat, { slug, visitor: ben, roomId }), people = await q(api.presence.list, { slug }), beaten = Date.now();
  assert.equal(people.length, 2); assert.notEqual(people[0].name, people[1].name); assert(people.some((p) => p.visitor === a1.visitor) && people.some((p) => p.visitor === b1.visitor)); assert(!/secret|_id|houseId/.test(JSON.stringify(people)), 'nobody sees a secret id');
  const save = (items, baseVersion, more = {}) => m(api.rooms.save, { slug, roomId, items, fittings: living.fittings, baseVersion, visitor: ann, ...more }), sofa = living.items.find((i) => i.type === 'sofa'), change = (id, o) => living.items.map((i) => (i.id === id ? { ...i, ...o } : i));
  const turned = C.turnPiece(living, living.items.find((i) => i.type === 'plant').id).room.items, s1 = await save(turned, 1, { wall: '#112233' }); assert.deepEqual(s1, { ok: true, version: 2 });
  await until('Ben to see it', () => seen?.versions[roomId] === 2 && seen.house.floors.flatMap((f) => f.rooms).find((r) => r.id === roomId).wall === '#112233'); await no(save(living.items, 1, { visitor: ben }), 'stale');
  await no(save(change(sofa.id, { x: sofa.x + 40 }), 2), 'fit', /wall/); const big = living.items.find((i) => i.type !== 'rug' && i.id !== sofa.id && i.type !== 'lamp' && i.type !== 'fixture'); await no(save(change(sofa.id, { x: big.x, z: big.z }), 2), 'fit');
  await no(save([...living.items, { ...sofa, id: 'new', sku: 'XX-1' }], 2), 'bad'); await misshapen(save('nope', 2), /v\.array/); await misshapen(save([{ ...sofa, x: null }], 2), /v\.float64/); await misshapen(save([{ ...sofa, owner: 'me' }], 2), /owner/); await no(save(living.items, 2, { roomId: 'none' }), 'missing'); await no(save(living.items, 2, { slug: 'none' }), 'missing');
  const cheap = turned.map((i) => (i.sku ? { ...i, price: 1, w: 0.1, name: 'Free!' } : i)); assert((await save(cheap, 2)).ok); const kept = (await q(api.houses.get, { slug })).house.floors.flatMap((f) => f.rooms).find((r) => r.id === roomId); assert.deepEqual(kept.items.map((i) => [i.price, i.w, i.name]), living.items.map((i) => [i.price, i.w, i.name]), 'prices and sizes come from our own catalog');
  assert.equal((await save(living.items, 3)).version, 4); const fixed = got.house.floors.flatMap((f) => f.rooms).find((r) => r.items.some((i) => i.type === 'fixture')); await no(m(api.rooms.save, { slug, roomId: fixed.id, items: fixed.items.filter((i) => i.type !== 'fixture'), fittings: [], baseVersion: 1, visitor: ann }), 'fit', /built in/);
  const race = await Promise.all([save(turned, 4), save(living.items, 4, { visitor: ben })]); assert.deepEqual(race.map((r) => r.ok).sort(), [false, true], 'of two saves at once, one wins and the other hears about it'); assert.equal(race.find((r) => !r.ok).kind, 'stale');
  { const box = { ...got.house.floors[0].rooms[0], id: 'box', name: 'Box', poly: [[0, 0], [6, 0], [6, 6], [0, 6]], openings: [], fittings: [] }, p = (id, x) => ({ id, type: 'armchair', name: id, x, z: 3, rot: 0, w: 0.8, d: 0.8, h: 0.8, color: '#aaaaaa', price: 0, locked: false }), put = (one, two, baseVersion) => m(api.rooms.save, { slug: tangle, roomId: 'box', items: [p('one', one), p('two', two)], fittings: [], baseVersion, visitor: ann });
    const tangle = (await m(api.houses.create, { house: { name: 'T', floors: [{ id: 'f', name: 'F', rooms: [{ ...box, items: [p('one', 2), p('two', 2.4)] }] }] }, visitor: ann })).slug; assert((await put(2, 4, 1)).ok); assert((await put(2, 2.4, 2)).ok, 'undo may go back to how the scan was'); await put(2, 4, 3); await no(put(2, 2.2, 4), 'fit', /overlaps/); }
  { const v = (await q(api.houses.get, { slug })).versions[roomId], from = (mine) => save(living.items.map((i) => (i.id === sofa.id ? { ...i, mine: { item: { ...i, id: 'old', ...mine }, at: null } } : i)), v, { wall: '', floor: '' }), real = catalog[0]; await no(from({ sku: 'XX-1' }), 'bad'); assert((await from({ sku: real.sku, price: 1 })).ok);
    const r = (await q(api.houses.get, { slug })).house.floors.flatMap((f) => f.rooms).find((o) => o.id === roomId); assert.equal(r.items.find((i) => i.id === sofa.id).mine.item.price, real.price, 'nor can a piece that waits to come back'); assert.match(r.wall, /^#/); assert(r.floor); assert((await save(living.items, v + 1)).ok); }
  { const v = (await q(api.houses.get, { slug })).versions[roomId], long = 'q'.repeat(90), two = [1, 2].map((k) => ({ ...sofa, id: long + k, sku: undefined })); await no(save([...living.items, ...two], v), 'fit'); } // two names that only differ past the cut are still two pieces
  say('two people: live update, stale save, refused fit, made-up price and a race');

  // ---------- links ----------
  const settled = async (r) => { assert(r.ok, JSON.stringify(r)); return until('the page', async () => { const p = await q(api.products.get, { slug, productId: r.productId }); return p.status !== 'reading' && { ...p, id: r.productId }; }); };
  const [small, large, noDepth, liar, article, down, bare] = await Promise.all(['/small-sofa', '/big-sofa', '/no-depth', '/liar', '/article', '/down', '/bare'].map(async (p) => settled(await readLink(p))));
  assert.equal(small.status, 'ready'); assert.deepEqual([small.product.name, small.product.type, small.product.price, small.product.currency, small.product.w, small.product.sizeFrom, small.product.shop, small.product.sku], ['Small sofa, rust', 'sofa', 649, 'USD', 1.575, 'page', 'nice-sofas.example.com', 'link-' + small.id]);
  assert.equal(noDepth.status, 'needs_size'); assert.match(noDepth.message, /how deep/); assert.deepEqual([noDepth.product.w, noDepth.product.d, noDepth.product.price, noDepth.product.currency], [1.8, null, 1299, 'EUR']);
  assert.equal(liar.status, 'needs_size', 'a size the page does not hold is not believed'); assert.deepEqual([liar.product.w, liar.product.price], [null, null]); assert.equal(article.status, 'failed'); assert.equal(down.status, 'failed'); assert(!/LEAK/.test(JSON.stringify(down)));
  assert.equal((await readLink('/small-sofa?utm_source=ad', { visitor: ben })).productId, small.id, 'the same link is not read twice'); await no(m(api.products.read, { slug, url: 'http://127.0.0.1/x', visitor: ann }), 'bad');
  const size = { slug, productId: noDepth.id, type: 'sofa', w: 1.8, d: 0.9, h: 0.8, visitor: ann }; await no(m(api.products.setSize, { ...size, d: 90 }), 'bad', /metres/); await no(m(api.products.setSize, { ...size, w: 0.78, d: 0.35, h: 0.33 }), 'bad', /^78 cm wide .* Did you mean 78 inches\?$/); assert((await m(api.products.setSize, size)).ok); assert.equal((await q(api.products.get, { slug, productId: noDepth.id })).product.sizeFrom, 'you');
  const fit = (p) => q(api.products.fit, { slug, productId: p.id, roomId, pieceId: sofa.id }); assert.deepEqual(await fit(small), { fits: true, reason: null }); const tooBig = await fit(large); assert.equal(tooBig.fits, false); assert.match(tooBig.reason, /\w+\.$/); say(`links: read, asked for, refused. The big sofa: "${tooBig.reason}"`);
  const other = (await m(api.houses.create, { house: made, visitor: ben })).slug; assert.equal((await q(api.products.get, { slug: other, productId: small.id })).status, 'failed', 'another house can’t see it'); assert.deepEqual(await q(api.products.list, { slug: other }), []); assert.equal((await q(api.products.list, { slug })).length, 6);
  assert.equal(bare.status, 'needs_size'); assert.deepEqual([bare.product.w, bare.product.d, bare.product.h, bare.product.loose], [null, null, null, { text: 'Dimensions: 228 x 95 x 83 cm', n: [228, 95, 83], unit: 'cm' }], 'three numbers are handed on, not sorted out'); assert(!('loose' in noDepth.product));
  assert((await m(api.products.setSize, { slug, productId: bare.id, type: 'sofa', w: 2.28, d: 0.95, h: 0.83, visitor: ann })).ok); { const p = await q(api.products.get, { slug, productId: bare.id }); assert.deepEqual([p.status, p.product.w, p.product.sizeFrom, p.product.loose], ['ready', 2.28, 'you', undefined]); }
  { const id = await m(api.testonly.stuck, { slug: other }); const p = await until('the reading to be given up', async () => { const g = await q(api.products.get, { slug: other, productId: id }); return g.status !== 'reading' && g; }); assert.equal(p.status, 'failed'); assert.match(p.message, /too long/); }
  { const p = await settled(await readLink('/two-sizes')); assert.equal(p.status, 'needs_size'); assert.equal(p.message, 'The page gives two different sizes for how high it is.'); assert.deepEqual([p.product.w, p.product.d, p.product.h], [2.134, 0.914, null]); assert(!('clash' in p.product)); }
  const scrape = heard.find((h) => h.path === '/v2/scrape'); assert.equal(scrape.auth, 'Bearer ' + KEYS.FIRECRAWL_API_KEY);

  // ---------- Ask ----------
  const ask = async (request, says, more) => { modelSays = says; const r = await m(api.asks.start, { slug, roomId, request, visitor: ann, ...more }); assert(r.ok, JSON.stringify(r)); return until('the answer', async () => { const a = await q(api.asks.get, { slug, askId: r.askId }); return a.status !== 'thinking' && { ...a, id: r.askId }; }, 30000); };
  let seat = sofa.id; const swap = (p, why = 'Leaves more floor.') => ({ reply: 'A smaller sofa.', changes: [{ do: 'swap', id: seat, sku: p.product?.sku ?? p, why }], cannot: [] });
  const nice = await ask('Swap the sofa for the one I linked', () => swap(small), { selected: sofa.id }); assert.equal(nice.status, 'ready'); assert.equal(nice.answer.status, 'done'); assert.deepEqual([nice.answer.changes[0].sku, nice.answer.changes[0].to.w, nice.answer.changes[0].price], [small.product.sku, 1.575, 649 - (sofa.price || 0)]);
  { const now = (await q(api.houses.get, { slug })).house.floors.flatMap((f) => f.rooms).find((r) => r.id === roomId), v = (await q(api.houses.get, { slug })).versions[roomId], page = C.takeAnswer(now, nice.answer, [...catalog, small.product], ''); assert(page, 'the page takes this answer'); assert((await save(page.room.items, v)).ok, 'and the room with the linked sofa can be saved'); seat = nice.answer.changes[0].to.id; }
  await no(m(api.products.setSize, { ...size, productId: small.id }), 'bad', /stands in a room/);
  { await m(api.testonly.age, { url: link('/small-sofa') }); const next = await settled(await readLink('/small-sofa')); assert.notEqual(next.id, small.id, 'a day later the page is read again'); assert.equal((await q(api.products.get, { slug, productId: small.id })).status, 'ready', 'and the sofa that stands in the room keeps its size');
    const h = await q(api.houses.get, { slug }), r = h.house.floors.flatMap((f) => f.rooms).find((o) => o.id === roomId); assert(r.items.some((i) => i.sku === small.product.sku)); assert((await save(r.items, h.versions[roomId])).ok, 'so the room can still be saved'); }
  const sent = heard.filter((h) => h.path === '/chat/completions').at(-1); assert.equal(sent.auth, 'Bearer standin-proxy-k3y'); assert.equal(sent.body.model, '@cf/openai/gpt-oss-120b'); assert(sent.body.messages.some((m) => m.content.includes(small.product.sku) && m.content.includes(sofa.id)));
  const euro = await ask('Use the mystery sofa', () => swap({ product: { sku: 'link-' + noDepth.id } })); assert.equal(euro.answer.changes[0].to.price, 0); assert.equal(euro.answer.total.change, -649, 'a price in euros is in no sum');
  await ask('Something under $500', () => ({ reply: 'No.', changes: [], cannot: [] })); assert(!heard.at(-1).body.messages.some((m) => m.content.includes('link-' + noDepth.id)), 'nor can it be held to a limit, so it is not offered');
  let tries = 0; const huge = await ask('Use the big one', () => { tries++; return swap(large); }); assert.equal(huge.answer.status, 'none'); assert.equal(tries, 3, 'told why, and asked again'); const junk = await ask('Anything', () => 'I would rather chat'); assert.equal(junk.status, 'failed');
  const broken = await ask('Anything', () => ({ status: 503 })); assert.equal(broken.status, 'failed'); assert.match(broken.message, /busy/); await no(m(api.asks.start, { slug, roomId, request: ' ', visitor: ann }), 'bad'); await no(m(api.asks.start, { slug, roomId, request: 'x'.repeat(601), visitor: ann }), 'bad'); assert.equal((await q(api.asks.get, { slug: other, askId: nice.id })).status, 'failed', 'another house can’t read it');
  say('Ask: a linked sofa placed, one that doesn’t fit refused, nonsense and a busy partner told plainly');

  // ---------- speaking ----------
  const voice = await client.action(api.voice.token, { slug, visitor: ann }); assert.equal(voice.token, 'short-lived-token'); assert.match(voice.url, /^wss:\/\/streaming\.assemblyai\.com\/v3\/ws\?/); const minted = heard.at(-1); assert.equal(minted.auth, KEYS.ASSEMBLYAI_API_KEY); assert(minted.body.expires_in_seconds <= 60); await no(client.action(api.voice.token, { slug: 'none', visitor: ann }), 'missing');
  tokenMode = 'hang'; const t = Date.now(), slow = no(client.action(api.voice.token, { slug, visitor: ann }), 'failed').then(() => { const s = (Date.now() - t) / 1000; assert(s > 9 && s < 14, `gave up after ${s} s`); });

  // ---------- limits, the site, people who leave ----------
  let turns = 0, end; for (; turns < 30; turns++) { end = await readLink('/more-' + turns); if (!end.ok) break; } assert.equal(end.kind, 'busy'); assert.equal(turns, 3, 'twelve new links an hour for one house, nine used above'); assert((await m(api.products.read, { slug: other, url: link('/other'), visitor: ben })).ok, 'another house still can');
  const health = await fetch(at.CONVEX_SITE_URL + '/api/health'); assert.equal(health.status, 200); assert.equal((await health.json()).claude, false); const lost = await fetch(at.CONVEX_SITE_URL + '/api/nothing'), root = await fetch(at.CONVEX_SITE_URL + '/'); assert.equal(lost.status, 404); assert.notEqual(root.status, 500); say(`the limit holds; /api/health answers beside static hosting, which has no files yet (${root.status})`);
  await slow; tokenMode = 'ok';
  { const n = heard.length, shy = await probe('ask'); assert.equal(shy.code, 1); assert.match(shy.out, /THIS SPENDS MONEY[^]*Add --spend/); assert.equal(heard.length, n, 'the probe asks nobody before you say so'); modelSays = () => ({ reply: 'Nothing to change.', changes: [], cannot: [] });
    const [f, h, v] = [await probe('firecrawl', '--spend', '--link', link('/probe-sofa')), await probe('ask', '--spend'), await probe('assemblyai', '--spend', '--token-only')]; for (const r of [f, h, v]) assert.equal(r.code, 0, r.out); assert.match(f.out, /1\.575/); assert.equal(heard.length, n + 3); for (let i = 0; i < 4; i++) await probe('ask', '--spend'); const last = await probe('ask', '--spend'); assert.match(last.out, /That is the cap/); assert.equal(heard.length, n + 7); }
  // ---------- a full house ----------
  { const [example] = json('web/examples.json'), put = async (failed, ready) => { const s = (await m(api.houses.create, { house: made, visitor: ann })).slug; await m(api.testonly.fill, { slug: s, from: 0, to: failed, status: 'failed' }); await m(api.testonly.fill, { slug: s, from: failed, to: failed + ready, status: 'ready' }); return m(api.products.read, { slug: s, url: example.url, visitor: ann }).then((r) => ({ ...r, slug: s })); };
    const roomy = await put(1, 59); assert(roomy.ok, 'a page that couldn’t be read makes room'); const l = await q(api.products.list, { slug: roomy.slug }); assert.equal(l.length, 60); assert(l.some((p) => p.sku === 'link-' + roomy.productId)); await no(m(api.products.read, { slug: roomy.slug, url: json('web/examples.json')[1].url, visitor: ann }), 'busy', /60 links/); await no(put(0, 60), 'busy', /60 links/);
    await m(api.testonly.crowd, { slug, n: 501 }); await until('all who left to be cleared in one go', async () => (await q(api.testonly.gone, {})) === 0, 8000); say('a full house takes a new link in place of one that failed; 501 people who left are cleared'); }
  // ---------- a refusal costs nothing ----------
  await until('the links', async () => heard.filter((h) => h.path === '/v2/scrape').length === 14); const third = (await m(api.houses.create, { house: made, visitor: ben })).slug, spent = heard.length;
  const paid = { link: (s) => m(api.products.read, { slug: s, url: link('/one-too-many'), visitor: ann }), ask: (s) => m(api.asks.start, { slug: s, roomId, request: 'hello', visitor: ann }), voice: (s) => client.action(api.voice.token, { slug: s, visitor: ann }) };
  const drain = async (name, s) => { for (let n = 0; n < 1000;) { const r = await m(api.testonly.drain, { name, slug: s, from: n }); n += r.turns; if (r.message) return n; } throw new Error(name + ' has no limit'); };
  for (const name of Object.keys(paid)) { await drain(name, slug); await no(paid[name](slug), 'busy', /This house has used its turns/); }
  const site = {}; for (const name of Object.keys(paid)) { site[name] = await drain(name); await no(paid[name](third), 'busy', /HouseOS has reached its limit/); }
  assert(site.link < 40 && site.ask < 80 && site.voice < 40, 'an hour’s limit stops one script long before the day’s: ' + JSON.stringify(site));
  { const n = heard.length; for (const [p, status] of [['/big-sofa', 'ready'], ['/liar', 'needs_size']]) { const r = await m(api.products.read, { slug: third, url: link(p), visitor: ben }); assert(r.ok, 'a page read today is still there when the limit is reached: ' + JSON.stringify(r)); assert.equal((await q(api.products.get, { slug: third, productId: r.productId })).status, status); } assert.equal(heard.length, n); }
  { let made20 = 0, stopped; while (made20 < 40) { stopped = await m(api.houses.create, { house: { floors: [{ rooms: [{ id: 'a', poly: [[0, 0], [4, 0], [4, 4], [0, 4]] }] }] }, visitor: ann }); if (!stopped.ok) break; made20++; } assert.equal(stopped.kind, 'busy', 'new houses run out too'); assert(made20 <= 22, `${made20} houses at once`); } for (const s of ['none', slug]) for (const f of Object.values(paid)) assert.equal((await f(s)).ok, false); await no(m(api.asks.start, { slug, roomId, request: 'hello', visitor: 'short' }), 'bad'); await no(client.action(api.voice.token, { slug, visitor: 'no' }), 'bad');
  await wait(2000); assert.equal(heard.length, spent, 'a refused call asks no partner'); say('a house’s limit, the whole site’s limit and every other refusal: not one request to a partner');

  await until('Ann to be taken off the list', async () => { await m(api.presence.beat, { slug, visitor: ben }); const l = await q(api.presence.list, { slug }); return l.length === 1 && l[0].visitor === b1.visitor; }, 75000); assert(Date.now() - beaten > 29000); say('someone who left is off the list, someone who stayed is on it');
  const given = await until('the silent AI', async () => { const a = await q(api.asks.get, { slug, askId: silent.askId }); return a.status !== 'thinking' && a; }, 120000), took = (Date.now() - asked) / 1000; assert.equal(given.status, 'failed'); assert.match(given.message, /too long/); assert.equal(heard.filter((h) => JSON.stringify(h.body).includes('NEVER-ANSWER')).length, 2, 'main model and backup each tried once'); assert.match(log, /model: timeout/);
  setEnv({ SENTRY_DSN: 'https://public@o0.ingest.sentry.io/1' }); assert.equal(await until('the address', async () => (await q(api.status.get, {})).sentryDsn), 'https://public@o0.ingest.sentry.io/1'); say(`Model silent: told plainly (within ${took.toFixed(0)} s), main and backup tried`);

  const everything = log + JSON.stringify([given, got, seen, people, small, down, nice, broken, voice, await q(api.houses.get, { slug })]); for (const s of [...Object.values(KEYS), ann, ben, 'LEAK-ME']) assert(!everything.includes(s), 'leaked: ' + s);
  assert(!/Uncaught|Server Error/.test(log), log.slice(-3000)); say('no key, secret id or outside error text in any answer or in the log');
}
let failed = false; process.on('SIGINT', () => stop().then(() => process.exit(1)));
try { await main(); console.log('convex: all good, against stand-ins for the three partners'); } catch (e) { failed = true; console.error(e); console.error(log.slice(-2500)); } finally { await stop(); }
process.exit(failed ? 1 : 0);
