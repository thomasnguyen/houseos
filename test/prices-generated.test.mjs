// Synthetic, seeded price formats. A missing price is safe; a wrong non-null price is a failure.
import assert from 'node:assert/strict';
import { readPrice } from '../convex/utils/prices.ts';
let seed = 0x715ce, wrong = 0, exact = 0, incomplete = 0; const examples = [], coverage = Array(11).fill(0);
const rand = (n) => (((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) >>> 8) % n);
const fmt = (n) => n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const styles = [
  (a, b) => ({ text: `$${fmt(a)}`, expected: a }),
  (a, b) => ({ text: `USD ${fmt(a)}`, expected: a }),
  (a, b) => ({ text: `Sale $${fmt(a)} Regular $${fmt(b)}`, expected: a }),
  (a, b) => ({ text: `Now $${fmt(a)} Was $${fmt(b)}`, expected: a }),
  (a, b) => ({ text: `from $${fmt(a)}`, expected: null }),
  (a, b) => ({ text: `$${fmt(a)}/mo`, expected: null }),
  (a, b) => ({ text: `$${fmt(a)} - $${fmt(b)}`, expected: null }),
  (a, b) => ({ text: `$${fmt(a)} $${fmt(b)}`, expected: null }),
  (a, b) => ({ text: `-$${fmt(a)}`, expected: null }),
  (a, b) => ({ text: `−$${fmt(a)}`, expected: null }),
  (a, b) => ({ text: `USD -${fmt(a)}`, expected: null }),
];
for (let i = 0; i < 4000; i++) {
  const a = (5000 + rand(200000)) / 100, b = a + 50 + rand(1000), style = i % styles.length; coverage[style]++;
  const { text, expected } = styles[style](a,b), actual = readPrice(text, 'https://shop.example/p');
  if (actual.price !== null && (expected === null || Math.abs(actual.price - expected) > .001 || actual.currency !== 'USD')) { wrong++; if (examples.length < 8) examples.push({ text, expected, actual }); }
  else if (expected === actual.price) exact++; else incomplete++;
}
assert.equal(wrong, 0, JSON.stringify(examples)); assert.equal(exact, 4000, `${incomplete} cases were incomplete`); assert(coverage.every((count) => count >= 360)); console.log('prices: 4,000 seeded synthetic cases passed, including sales, ranges and negative amounts');
