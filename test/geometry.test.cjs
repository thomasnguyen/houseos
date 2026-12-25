const assert = require('node:assert/strict');
const C = require('../web/core.js');

// A separately written polygon-clipping oracle checks rotated rectangles. The seed makes
// the cases reproducible; this tests geometry, not the accuracy of real room measurements.
let seed = 0x25dec202;
function random() {
  seed ^= seed << 13;
  seed ^= seed >>> 17;
  seed ^= seed << 5;
  return (seed >>> 0) / 0x100000000;
}

const cross = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
function corners(piece) {
  const u = [Math.cos(piece.rot), -Math.sin(piece.rot)];
  const v = [Math.sin(piece.rot), Math.cos(piece.rot)];
  return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, z]) => [
    piece.x + x * piece.w * u[0] / 2 + z * piece.d * v[0] / 2,
    piece.z + x * piece.w * u[1] / 2 + z * piece.d * v[1] / 2,
  ]);
}

// Clip the first rectangle against each side of the second and measure what remains.
function intersectionArea(first, second) {
  let polygon = first;
  for (let i = 0; i < 4 && polygon.length; i++) {
    const a = second[i], b = second[(i + 1) % 4], previous = polygon;
    polygon = [];
    for (let j = 0; j < previous.length; j++) {
      const p = previous[j], q = previous[(j + 1) % previous.length];
      const dp = cross(a, b, p), dq = cross(a, b, q);
      if (dp >= 0) polygon.push(p);
      if ((dp >= 0) !== (dq >= 0)) {
        const t = dp / (dp - dq);
        polygon.push([p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1])]);
      }
    }
  }
  return Math.abs(polygon.reduce((sum, p, i) => {
    const q = polygon[(i + 1) % polygon.length];
    return sum + p[0] * q[1] - p[1] * q[0];
  }, 0) / 2);
}

const unit = { x: 0, z: 0, w: 2, d: 2, rot: 0 };
for (const [other, expected] of [
  [{ ...unit, x: 2 }, false], // edges touch
  [{ ...unit, x: 2.01 }, false],
  [{ ...unit, x: 1.99 }, true],
  [{ ...unit, w: 1, d: 1 }, true], // one inside the other
]) {
  assert.equal(C.overlap(C.corners(unit), C.corners(other)) > 0, expected);
  assert.equal(intersectionArea(corners(unit), corners(other)) > 1e-8, expected);
}

let hits = 0;
for (let n = 0; n < 20000; n++) {
  const make = (x, z) => ({ x, z, w: .15 + random() * 3, d: .15 + random() * 3, rot: random() * Math.PI * 2 });
  const a = make(random() * 10 - 5, random() * 10 - 5);
  const b = make(a.x + (random() - .5) * (n % 2 ? 2 : 10), a.z + (random() - .5) * (n % 2 ? 2 : 10));
  const area = intersectionArea(corners(a), corners(b));
  const found = C.overlap(C.corners(a), C.corners(b));
  if (area > 1e-8) hits++;
  assert.equal(found > 0, area > 1e-8, `case ${n}: area ${area}, depth ${found}`);
  const shifted = (p) => ({ ...p, x: p.x + 27.1, z: p.z - 13.4 });
  const moved = C.overlap(C.corners(shifted(a)), C.corners(shifted(b)));
  assert(Math.abs(found - moved) < 1e-10, `case ${n}: translation changed depth`);
}
console.log(`geometry: 20,000 seeded rectangle pairs, ${hits} overlaps, agreed with polygon clipping; translations preserved depths`);
