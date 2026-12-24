// The scorer, the ledger and the once-only rule of tools/links-test.mjs. No network. Run: node test/links/score.test.mjs
import assert from 'node:assert';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { CAP, hashOf, headline, intoDoc, nextRun, report, score, table, takeRead, tally } from '../../tools/links-test.mjs';

const T = { truth: 'read', nameMust: ['kivik'], price: 1299, currency: 'USD', width: 2.27, depth: 0.95, height: 0.83 }, P = { name: 'KIVIK sofa', w: 2.27, d: 0.95, h: 0.83, price: 1299, currency: 'USD' };
const ready = (o) => ({ status: 'ready', product: { ...P, ...o } }), ask = (o) => ({ status: 'needs_size', message: 'How deep?', product: { ...P, d: null, ...o } }), is = (got, truth, s) => assert.equal(score(got, truth).score, s, JSON.stringify(got));
is(ready({}), T, 'right'); is(ready({ w: 2.28 }), T, 'right'); is(ready({ w: 2.2601 }), T, 'right'); is(ready({ w: 2.281 }), T, 'wrong'); is(ready({ h: 0.95, d: 0.83 }), T, 'wrong');
is(ready({ price: null, currency: null }), T, 'right'); is(ready({ price: 1199 }), T, 'wrong'); is(ready({ currency: 'CAD' }), T, 'wrong'); is(ready({ name: 'Lamp' }), T, 'wrong'); is(ready({ h: null }), T, 'wrong');
is(ready({}), { ...T, height: null }, 'wrong'); is(ask({}), T, 'asked'); is(ask({ w: 1 }), T, 'wrong'); is(ask({ price: 5 }), T, 'wrong'); is(ask({ w: null, h: null, price: null }), T, 'asked');
is({ status: 'failed', message: 'No.' }, T, 'failed'); is({ status: 'reading' }, T, 'failed'); is(null, T, 'failed');
const U = { truth: 'unknown' }; is(ready({}), U, 'unchecked'); is(ask({}), U, 'asked'); is({ status: 'failed' }, U, 'failed');

const rows = ['right', 'asked', 'failed', 'unchecked'].map((s, i) => ({ id: 'l' + i, shop: 'S|x', url: 'https://s.com/', score: s, why: '', got: s === 'failed' ? null : ready({}) }));
assert.deepEqual(tally(rows), { right: 1, asked: 1, failed: 1, wrong: 0, unchecked: 1 }); assert.equal(headline(rows), 'Of 4 links chosen beforehand, 1 read right, 1 asked for the size, 1 failed, 0 wrong, 1 answered but could not be checked.');
assert.equal(table(rows, { l0: T }).split('\n').length, 6); assert.match(report({ development: { rows, n: 1, started: '2026-12-24T00:00:00Z' } }, { l0: T }), /^### Held-out links\n\nNot yet measured\./);

const dir = mkdtempSync(path.join(tmpdir(), 'links-')), book = path.join(dir, 'spend.json');
writeFileSync(book, JSON.stringify({ assemblyai: { calls: 2 }, firecrawl: { reads: CAP - 1, log: [] } })); assert.equal(takeRead(book, { link: 'a' }), CAP); assert.throws(() => takeRead(book, { link: 'b' }), /cap/);
const b = JSON.parse(readFileSync(book, 'utf8')); assert.equal(b.firecrawl.reads, CAP); assert.equal(b.firecrawl.log.length, 1); assert.equal(b.assemblyai.calls, 2, 'other partners’ lines are kept');
writeFileSync(book, '{"firecrawl":{"reads":"many"}}'); assert.throws(() => takeRead(book, {}), /how many/); rmSync(book); assert.equal(takeRead(book, {}, 20), 21, 'a lost ledger does not hide reads the results prove'); rmSync(dir, { recursive: true });

const run = (score, finished = 'x') => ({ finished, rows: [{ score }] });
assert.throws(() => nextRun('held-out', [], []), /development set first/); assert.throws(() => nextRun('held-out', [], [run('wrong')]), /wrong/); assert.equal(nextRun('held-out', [], [run('wrong'), run('right')]).n, 1);
assert.throws(() => nextRun('held-out', [run('right')], [run('right')]), /never read again/); assert(nextRun('held-out', [run('right', null)], [run('right')]).again); assert.equal(nextRun('development', [run('x'), run('x')], []).n, 3); assert.throws(() => nextRun('development', [run('x'), run('x'), run('x')], []), /three runs/);

const at = (f) => new URL(f, import.meta.url).pathname, { links } = JSON.parse(readFileSync(at('links.json'), 'utf8')), truth = JSON.parse(readFileSync(at('truth.json'), 'utf8')).links;
assert.equal(links.length, 20); assert.equal(links.filter((l) => l.set === 'development').length, 12); assert.equal(new Set(links.map((l) => l.url)).size, 20); assert.deepEqual(Object.keys(truth), links.map((l) => l.id)); assert(readFileSync(at('../../docs/links.md'), 'utf8').includes(hashOf(at('links.json'))), 'no link was swapped');
for (const t of Object.values(truth)) if (t.truth === 'read') for (const s of ['width', 'depth', 'height']) assert(t[s] === null ? t.inches[s] === null : Math.abs(t[s] - t.inches[s] * 0.0254) < 1e-4);
{ const doc = readFileSync(at('../../docs/links.md'), 'utf8'), again = intoDoc(intoDoc(doc, 'new tables, $1 $&'), 'newer tables'), hand = 'Held-out links, checked by hand: of 8, 5 read right, 2 asked for the size, 0 failed, 1 wrong.'; // running the tool again keeps what people wrote
  assert(again.includes(hand) && again.indexOf(hand) < again.indexOf('newer tables') && again.indexOf('newer tables') < again.indexOf('What the tables above can')); assert(!again.includes('new tables,')); assert.equal(again.slice(0, again.indexOf('<!-- results')), doc.slice(0, doc.indexOf('<!-- results'))); assert.throws(() => intoDoc('no marks', 'x')); }
console.log('links: the scorer, the ledger and the once-only rule are good');
