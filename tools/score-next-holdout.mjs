// Offline scoring of a future, separately authorized run. This tool never makes network or partner calls.
// node tools/score-next-holdout.mjs /path/to/results.json
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

const file = process.argv[2];
if (!file) throw new Error('Supply a results JSON file. This tool never starts a live test.');
const bytes = readFileSync(new URL('../test/links/next-holdout.json', import.meta.url));
const truthBytes = readFileSync(new URL('../test/links/next-holdout-truth.json', import.meta.url));
const links = JSON.parse(bytes).links, truthFile = JSON.parse(truthBytes);
const result = JSON.parse(readFileSync(file));
assert.equal(result.linksSha256, createHash('sha256').update(bytes).digest('hex'), 'Results must name the frozen link list.');
assert.equal(result.truthSha256, createHash('sha256').update(truthBytes).digest('hex'), 'Results must name the truth used before the run.');
assert(Number.isFinite(Date.parse(result.startedAt)) && Date.parse(result.startedAt) > Date.parse(truthFile.checkedAt), 'Truth must be checked before the run.');
assert(Array.isArray(result.rows) && result.rows.length === links.length, 'One result per registered link is required.');
assert.deepEqual([...result.rows.map((r) => r.id)].sort(), links.map((l) => l.id).sort(), 'Results must contain each registered link exactly once.');
const out = [];
for (const { id, got } of result.rows) {
  const t = truthFile.links[id]; assert(t, `Missing truth for ${id}`);
  let classification;
  if (got?.status !== 'ready' && got?.status !== 'needs_size') classification = 'failed';
  else if (t.truth !== 'read') classification = 'unchecked';
  else {
    const p = got.product || {}, name = String(p.name || '').trim().toLowerCase();
    const measurements = [['w', 'width'], ['d', 'depth'], ['h', 'height']];
    const wrongSize = measurements.some(([key, actual]) => p[key] != null && (typeof p[key] !== 'number' || !Number.isFinite(p[key]) || Math.abs(p[key] - t[actual]) > 0.01 + 1e-9));
    const wrongPrice = p.price != null && (typeof p.price !== 'number' || !Number.isFinite(p.price) || Math.abs(p.price - t.price) > 0.005);
    const wrongCurrency = p.currency != null && p.currency !== t.currency;
    const wrongName = !!name && !t.nameMust.every((word) => name.includes(word));
    const missing = !name || measurements.some(([key]) => p[key] == null) || p.price == null || p.currency == null;
    classification = wrongName || wrongSize || wrongPrice || wrongCurrency ? 'wrong' : got.status === 'needs_size' || missing ? 'incomplete' : 'right';
  }
  out.push({ id, status: got?.status || 'missing', classification });
  console.log(JSON.stringify(out.at(-1)));
}
const counts = Object.fromEntries(['right', 'incomplete', 'wrong', 'failed', 'unchecked'].map((key) => [key, out.filter((r) => r.classification === key).length]));
console.log(JSON.stringify({ counts, note: 'Only the supplied results were scored. This is not a live test.' }));
