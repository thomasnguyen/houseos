// Texting with HouseOS: what a message means, and the answer about a real room. The delivery itself is played in tools/play-convex.mjs.
import assert from 'node:assert';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'esbuild';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const need = createRequire(import.meta.url);
const C = need('../web/core.js');
const json = (file) => JSON.parse(readFileSync(path.join(ROOT, file), 'utf8'));
const out = mkdtempSync(path.join(tmpdir(), 'houseos-texting-'));
process.on('exit', () => rmSync(out, { recursive: true, force: true }));
await build({
  entryPoints: [path.join(ROOT, 'convex/utils/texting.ts')],
  outfile: path.join(out, 'texting.mjs'),
  bundle: true,
  format: 'esm',
  platform: 'node',
  logLevel: 'error',
});
const { telegramBot, understand, verdict } = await import(pathToFileURL(path.join(out, 'texting.mjs')));

// ---------- what a message means ----------
const SLUG = 'Ab-cdefgh_ijklmnopqrstuv';
const means = (text) => understand({ content: { type: 'text', format: 'plain', text } });
for (const text of [
  `/start ${SLUG}`,
  `/start@houseos_bot ${SLUG}`,
  `https://houses.example.org/?house=${SLUG}`,
  `here it is https://houses.example.org/?showroom&house=${SLUG} ok?`,
])
  assert.deepEqual(means(text), { kind: 'house', slug: SLUG }, text);
for (const text of ['https://www.shop.com/sofa', 'will this fit? https://www.shop.com/sofa.', '(https://www.shop.com/sofa?utm_source=x)'])
  assert.deepEqual(means(text), { kind: 'shop', url: 'https://www.shop.com/sofa' }, text);
for (const text of ['forget', ' Stop. ', 'FORGET!']) assert.deepEqual(means(text), { kind: 'forget' }, text);
for (const text of ['', 'hi', '/start', '/start x', 'http://www.shop.com/sofa', 'https://192.168.1.1/', 'https://localhost/x', 'forget the sofa'])
  assert.deepEqual(means(text), { kind: 'other' }, text);
for (const odd of [null, undefined, 'x', {}, { content: null }, { content: { type: 'attachment' } }, { content: { type: 'text', text: 5 } }])
  assert.deepEqual(understand(odd), { kind: 'other' });
assert.equal(telegramBot('houseos_bot'), 'houseos_bot');
for (const bad of [undefined, '', 'a', 'x/../y', 'bot name']) assert.equal(telegramBot(bad), null);

// ---------- the answer agrees with core.js, which the page runs ----------
const house = C.furnish(C.load(json('web/sample-scan.json')), json('web/showroom.json'), C.loadCatalog(json('web/catalog.json')));
const thing = (over) => ({ sku: 'link-1', name: 'Test sofa', type: 'sofa', price: 0, w: 1.6, d: 0.8, h: 0.8, color: '#aaaaaa', tags: [], ...over });
let fit = 0;
let not = 0;
for (const type of ['sofa', 'desk', 'dining table', 'coffee table'])
  for (const w of [0.6, 1.2, 1.8, 2.4, 3.2, 4.6]) {
    const product = thing({ type, w });
    const [best] = C.whereFits(C.roomsOf(house), C.asItem(product, { id: 'new' }));
    const words = verdict(house.floors, product);
    assert.equal(/^It fits/.test(words), !!best.v?.fits, words);
    assert.equal(/^It doesn’t fit\./.test(words), !best.v?.fits && !best.spot, words);
    assert(!/undefined|NaN|null|Infinity/.test(words), words);
    if (best.v?.fits) fit++;
    else not++;
  }
assert(fit > 3 && not > 3, `${fit} fit, ${not} do not`);
assert.match(verdict(house.floors, thing({ w: 1.7, d: 1.3, h: 1.2 })), /^It fits the room, but not the way in\..*won’t go through .* \d+ cm too big/);
assert.match(verdict(house.floors, thing({ type: 'bed', w: 1.4, d: 2, h: 0.9 })), /didn’t check the doors|doesn’t fit/);
const bare = house.floors.map((f) => ({ ...f, rooms: f.rooms.map((r) => ({ ...r, items: r.items.filter((i) => i.type !== 'sofa') })) }));
assert.match(verdict(bare, thing()), /no sofa in your home/);
const locked = house.floors.map((f) => ({ ...f, rooms: f.rooms.map((r) => ({ ...r, items: r.items.map((i) => ({ ...i, locked: true })) })) }));
assert.match(verdict(locked, thing()), /is locked/);
if (process.env.SHOW) for (const o of [{}, { w: 4.6 }, { d: 1.3, h: 1.2, w: 1.7 }, { type: 'bed', w: 1.4, d: 2 }]) console.log('\n' + verdict(house.floors, thing(o)));
console.log(`texting: messages understood, and ${fit + not} answers agree with the page`);
