// The planned holdout scorer is tested only with invented results; it never contacts a shop or partner.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const here = new URL('../', import.meta.url), linksBytes = readFileSync(new URL('test/links/next-holdout.json', here)), truthBytes = readFileSync(new URL('test/links/next-holdout-truth.json', here));
const links = JSON.parse(linksBytes).links, truthData = JSON.parse(truthBytes), truths = truthData.links, sha = (x) => createHash('sha256').update(x).digest('hex');
const good = (id) => { const t = truths[id]; return t.truth === 'read' ? { status: 'ready', product: { name: t.nameMust.join(' '), w: t.width, d: t.depth, h: t.height, price: t.price, currency: t.currency } } : { status: 'ready', product: {} }; };
const rows = links.map(({ id }) => ({ id, got: good(id) })), checked = rows.filter(({ id }) => truths[id].truth === 'read'), unknown = rows.filter(({ id }) => truths[id].truth !== 'read');
assert(checked.length >= 4, 'At least four checked fixtures are needed for the scorer test');
const expected = Object.fromEntries(rows.map(({ id }) => [id, truths[id].truth === 'read' ? 'right' : 'unchecked']));
checked[0].got.product.price = null; expected[checked[0].id] = 'incomplete';
checked[1].got.product.w += .5; expected[checked[1].id] = 'wrong';
checked[2].got = { status: 'failed' }; expected[checked[2].id] = 'failed';
checked[3].got = { status: 'needs_size', product: {} }; expected[checked[3].id] = 'incomplete';
if (unknown[0]) { unknown[0].got = { status: 'failed' }; expected[unknown[0].id] = 'failed'; }
if (unknown[1]) unknown[1].got = { status: 'needs_size', product: {} };
const fixture = { linksSha256: sha(linksBytes), truthSha256: sha(truthBytes), startedAt: new Date(Date.parse(truthData.checkedAt) + 60000).toISOString(), rows };
const dir = mkdtempSync(join(tmpdir(), 'houseos-next-score-'));
try {
  const file = join(dir, 'results.json'), run = (data) => { writeFileSync(file, JSON.stringify(data)); return spawnSync(process.execPath, ['--disable-warning=MODULE_TYPELESS_PACKAGE_JSON', fileURLToPath(new URL('../tools/score-next-holdout.mjs', import.meta.url)), file], { encoding: 'utf8' }); };
  const ok = run(fixture); assert.equal(ok.status, 0, ok.stderr); const lines = ok.stdout.trim().split('\n').map(JSON.parse); for (const row of lines.slice(0, -1)) assert.equal(row.classification, expected[row.id], row.id); const counts = Object.fromEntries(['right', 'incomplete', 'wrong', 'failed', 'unchecked'].map((key) => [key, Object.values(expected).filter((value) => value === key).length])); assert.deepEqual(lines.at(-1).counts, counts);
  const missing = structuredClone(fixture); missing.rows.find((r) => r.id === checked[1].id).got = good(checked[1].id); delete missing.rows.find((r) => r.id === checked[1].id).got.product.w;
  const missingResult = run(missing); assert.equal(missingResult.status, 0, missingResult.stderr); assert.equal(missingResult.stdout.trim().split('\n').map(JSON.parse).find((r) => r.id === checked[1].id).classification, 'incomplete', 'an omitted dimension is incomplete');
  assert.notEqual(run({ ...fixture, truthSha256: 'wrong' }).status, 0, 'changed truth is rejected');
  assert.notEqual(run({ ...fixture, startedAt: new Date(Date.parse(truthData.checkedAt) - 60000).toISOString() }).status, 0, 'results predating truth are rejected');
  assert.notEqual(run({ ...fixture, rows: [...rows.slice(0, -1), rows[0]] }).status, 0, 'duplicate links are rejected');
} finally { rmSync(dir, { recursive: true, force: true }); }
console.log('next holdout scorer: synthetic classifications and integrity checks passed; no network');
