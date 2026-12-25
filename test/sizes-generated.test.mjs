// Seeded synthetic shop-format probe. A null side is an abstention; a non-null wrong side is a failure.
import assert from 'node:assert/strict';
import { readSize } from '../convex/utils/sizes.ts';
let seed = 0x51f15e, wrong = 0, complete = 0, incomplete = 0; const examples = [], coverage = Array.from({ length: 10 }, () => [0, 0]);
const rand = (n) => (((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) >>> 8) % n);
const styles = [
  (n, u) => [`Width: ${n.w} ${u}`, `Depth: ${n.d} ${u}`, `Height: ${n.h} ${u}`],
  (n, u) => [`Overall: ${n.w}${u} W x ${n.d}${u} D x ${n.h}${u} H`],
  (n, u) => [`W x D x H: ${n.w} x ${n.d} x ${n.h} ${u}`],
  (n, u) => [`Overall: ${n.h}${u} H x ${n.w}${u} W x ${n.d}${u} D`, `Seat height: ${n.seat} ${u}`],
  (n, u) => [`Overall: ${n.w}${u} W x ${n.d}${u} D x ${n.h}${u} H`, `Package dimensions: ${n.box}${u} W x ${n.box}${u} D x ${n.box}${u} H`],
  (n, u) => [`Width: ${n.w} ${u}`, `Width: ${n.other} ${u}`, `Depth: ${n.d} ${u}`, `Height: ${n.h} ${u}`],
  (n, u) => [`Width: ${n.w}-${n.other} ${u}`, `Depth: ${n.d} ${u}`, `Height: ${n.h} ${u}`],
  (n, u) => [`Overall: ${n.w}${u} W x ${n.d}${u} D x ${n.h}${u} H`, `Seat width: ${n.seat} ${u}`, `Seat depth: ${n.seat} ${u}`],
  (n, u) => [`Dimensions (${u})`, `Width: ${n.w}`, `Depth: ${n.d}`, `Height: ${n.h}`],
  (n, u) => [`H x W x D: ${n.h} x ${n.w} x ${n.d} ${u}`],
];
for (let i = 0; i < 6000; i++) {
  const cm = rand(2) === 0, unit = cm ? 'cm' : 'in', scale = cm ? .01 : .0254, n = cm ? { w: 140 + rand(160), d: 70 + rand(50), h: 60 + rand(45), seat: 40, box: 160 } : { w: 55 + rand(55), d: 28 + rand(20), h: 24 + rand(18), seat: 16, box: 60 };
  n.other = n.w + (cm ? 25 : 10); const style = i % styles.length; coverage[style][cm ? 0 : 1]++; const lines = styles[style](n, unit), actual = readSize(lines, 'sofa'), expected = { w: (style === 5 || style === 6) ? null : n.w * scale, d: n.d * scale, h: n.h * scale };
  let bad = false; for (const side of ['w','d','h']) { const a = actual[side], e = expected[side]; if (a !== null && (e === null || Math.abs(a - e) > .002)) bad = true; }
  if (bad) { wrong++; if (examples.length < 8) examples.push({ lines, actual, expected }); }
  else if (Object.entries(expected).every(([k,v]) => v === null ? actual[k] === null : actual[k] !== null)) complete++; else incomplete++;
}
assert.equal(wrong, 0, JSON.stringify(examples)); assert.equal(complete, 6000, `${incomplete} cases failed to extract the expected fields`); assert(coverage.every((n) => n.every((count) => count > 100)), 'every format is exercised in both units'); console.log('sizes: 6,000 seeded synthetic cases passed, including ambiguity and packaging');
