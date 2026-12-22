// Modelling kit for the catalog furniture: soft cushions, draped cloth, bevelled wood, swept tubes, baked contact shade, GLB out.
// Metres. Front faces +Z, floor is y = 0. Used by tools/make-models.mjs.
import * as T from 'three'
import { SimplexNoise } from 'three/examples/jsm/math/SimplexNoise.js'

export const V = (x, y, z) => new T.Vector3(x, y, z)
export const rng = (s) => () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
const sx = new SimplexNoise({ random: rng(7) })
export const noise = (x, y, z) => sx.noise3d(x, y, z)
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), { PI, sin, cos, tan, abs, sign, hypot, max, min, ceil } = Math
const smooth = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x) }
export { smooth, clamp }

// ---------- mesh basics ----------
function mesh(pos, idx) {
  const map = new Map(), out = [], to = pos.map((p) => { const k = `${Math.round(p.x * 2e5)},${Math.round(p.y * 2e5)},${Math.round(p.z * 2e5)}`; if (!map.has(k)) { map.set(k, out.length); out.push(p) } return map.get(k) })
  const f = []; for (let i = 0; i < idx.length; i += 3) { const [a, b, c] = [to[idx[i]], to[idx[i + 1]], to[idx[i + 2]]]; if (a !== b && b !== c && a !== c) f.push(a, b, c) }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(out.flatMap((p) => [p.x, p.y, p.z]), 3)); g.setIndex(f); return g
}
export function deform(g, fn) { const a = g.attributes.position, v = V(); for (let i = 0; i < a.count; i++) { v.fromBufferAttribute(a, i); fn(v, i); a.setXYZ(i, v.x, v.y, v.z) } g.deleteAttribute('normal'); return g }
export function displace(g, fn) { g.computeVertexNormals(); const n = g.attributes.normal.clone(), q = V(); return deform(g, (v, i) => { q.fromBufferAttribute(n, i); v.addScaledVector(q, fn(v, q)) }) }
export const move = (g, x, y, z) => deform(g, (v) => { v.x += x; v.y += y; v.z += z })
export const spin = (g, x = 0, y = 0, z = 0) => { const e = new T.Euler(x, y, z); return deform(g, (v) => v.applyEuler(e)) }
const quads = (idx, a, b, c, d) => idx.push(a, b, c, a, c, d)

// Box with true round edges, gridded so it can be bent and shaded.
export function rbox(w, h, d, { r = .005, seg = 2, cell = .14 } = {}) {
  const H = [w / 2, h / 2, d / 2]; r = min(r, ...H); const I = H.map((v) => max(0, v - r)), pos = [], idx = []
  const line = (l) => { const a = []; for (let k = seg; k; k--) a.push([-l, -tan(k / seg * PI / 4)]); if (l < 1e-5) a.push([0, 0]); else { const n = max(1, ceil(2 * l / cell)); for (let i = 0; i <= n; i++) a.push([-l + 2 * l * i / n, 0]) } for (let k = 1; k <= seg; k++) a.push([l, tan(k / seg * PI / 4)]); return a }
  for (let a = 0; a < 3; a++) for (const s of [-1, 1]) {
    const b = (a + 1) % 3, c = (a + 2) % 3, B = line(I[b]), C = line(I[c]), o = pos.length
    for (const j of C) for (const i of B) { const q = [0, 0, 0], n = [0, 0, 0]; q[a] = s * I[a]; q[b] = i[0]; q[c] = j[0]; n[a] = s; n[b] = i[1]; n[c] = j[1]; const l = hypot(...n); pos.push(V(...q.map((v, k) => v + r * n[k] / l))) }
    for (let j = 0; j < C.length - 1; j++) for (let i = 0; i < B.length - 1; i++) { const p = o + j * B.length + i, u = [p, p + 1, p + 1 + B.length, p + B.length]; quads(idx, ...(s > 0 ? u : u.reverse())) }
  }
  return mesh(pos, idx)
}
export const box = (w, h, d) => { const g = new T.BoxGeometry(w, h, d); g.deleteAttribute('normal'); g.deleteAttribute('uv'); return g }

// Upholstered cushion: crowned faces, bulging sides, pinched corners, soft creases. .pipe(side) is the cord along its seam.
export function cushion(w, h, d, { r = .05, crown = .02, under = .3, belly = .008, pinch = .012, crease = .0035, seed = 1, cell = .045, seg = 4, ribs = 0, ribDepth = .006, ribAxis = 'x' } = {}) {
  r = min(r, h / 2 - .001, w / 2, d / 2)
  const hx = w / 2, hy = h / 2, hz = d / 2
  const f = (v) => {
    const a = clamp(v.x / hx, -1, 1), b = clamp(v.y / hy, -1, 1), c = clamp(v.z / hz, -1, 1), ex = 1 - a ** 4, ey = 1 - b * b, ez = 1 - c ** 4
    const n = noise(v.x * 5 + seed * 9, v.y * 5, v.z * 5 + seed), m = noise(v.x * 13 + seed, v.y * 9, v.z * 13 - seed * 3)
    v.y += crown * b * (b > 0 ? 1 : under) * ex * ez * (1 + .25 * n)
    v.x += a * (belly * ey * ez) - a * pinch * (a * c) ** 4; v.z += c * (belly * ey * ex) - c * pinch * (a * c) ** 4; v.y -= b * pinch * .8 * (a * c) ** 6
    // creases run in from the corners and fade out
    const dx = 1 - abs(a), dz = 1 - abs(c), dist = hypot(dx * hx, dz * hz), an = Math.atan2(dz * hz, dx * hx)
    v.y += b * crease * (sin(an * 11 + seed + 3 * n) * Math.exp(-dist / .1) * smooth(.01, .05, dist) + .8 * m * (1 - .6 * abs(b < 0 ? 1 : 0)))
    v.z += c * crease * .8 * m * ey; v.x += a * crease * .8 * m * ey
  }
  const g = deform(rbox(w, h, d, { r, seg, cell }), f)
  if (ribs) displace(g, (v) => ribDepth * (abs(sin(PI * v[ribAxis] / ribs)) ** .6 - 1))
  g.pipe = (side = 1, rad = .005) => { const pts = [], k = Math.SQRT1_2; for (const [sx, sz, t0] of [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]]) { for (let i = 0; i <= 3; i++) { const t = (t0 + i / 3) * PI / 2; pts.push(V(sx * (hx - r) + r * k * cos(t) , side * (hy - r + r * k), sz * (hz - r) + r * k * sin(t))) } const n = 9, a = pts.at(-1), c = t0 % 2 ? 'z' : 'x', far = -a[c] ; if (abs(a[c]) > .02) for (let i = 1; i < n; i++) { const q = a.clone(); const e = (c === 'x' ? sx * (hx - r) * -1 : sz * (hz - r) * -1); q[c] = a[c] + (e - a[c]) * i / n; pts.push(q) } } pts.forEach(f); return tube(pts, rad, { closed: true, radial: 5 }) }
  return g
}

// Scatter cushion standing in the XY plane: thin seam all round, pointed corners.
export function pillow(w, h, t, { seed = 1, n = 18, ear = .05, pipe = 0 } = {}) {
  const pos = [], idx = [], N = n + 1, e = (k) => sin((k / n * 2 - 1) * PI / 2)
  for (const s of [1, -1]) { const o = pos.length
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const u = e(i), v = e(j), a = (1 - abs(u) ** 2.4) * (1 - abs(v) ** 2.4), cr = sin(Math.atan2(1 - abs(v), 1 - abs(u)) * 9 + seed) * Math.exp(-hypot(1 - abs(u), 1 - abs(v)) * 3)
      pos.push(V(w / 2 * u * (1 - ear * (1 - v * v)), h / 2 * v * (1 - ear * (1 - u * u)), s * t / 2 * a ** .52 * (1 + .1 * cr + .07 * noise(u * 2 + seed, v * 2, s)))) }
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const p = o + j * N + i, q = [p, p + 1, p + 1 + N, p + N]; quads(idx, ...(s > 0 ? q : q.reverse())) } }
  const g = mesh(pos, idx)
  if (pipe) { const p = []; const at = (u, v) => p.push(V(w / 2 * u * (1 - ear * (1 - v * v)), h / 2 * v * (1 - ear * (1 - u * u)), 0)); for (let i = 0; i < 12; i++) at(-1 + i / 6, -1); for (let i = 0; i < 12; i++) at(1, -1 + i / 6); for (let i = 0; i < 12; i++) at(1 - i / 6, 1); for (let i = 0; i < 12; i++) at(-1, 1 - i / 6); g.cord = tube(p, pipe, { closed: true, radial: 5 }) }
  return g
}

// ---------- sweeps ----------
export const curve = (pts, n = 24, closed = false) => new T.CatmullRomCurve3(pts.map((p) => p.isVector3 ? p : V(...p)), closed, 'centripetal').getSpacedPoints(n).slice(0, closed ? n : n + 1)
// section(t, i) returns [[side, up], ...] counter-clockwise; ends are rounded off by `round` metres.
export function sweep(path, section, { closed = false, up = null, round = 0 } = {}) {
  const n = path.length, rings = [], tg = path.map((p, i) => { const a = path[closed ? (i + n - 1) % n : max(0, i - 1)], b = path[closed ? (i + 1) % n : min(n - 1, i + 1)]; return b.clone().sub(a).normalize() })
  let ref = up ? V(...up) : (abs(tg[0].y) > .9 ? V(0, 0, 1) : V(0, 1, 0)), S = [], U = []
  for (let i = 0; i < n; i++) { if (!up && i) { const q = new T.Quaternion().setFromUnitVectors(tg[i - 1], tg[i]); ref = U[i - 1].clone().applyQuaternion(q) } const s = tg[i].clone().cross(ref).normalize(); S.push(s); U.push(s.clone().cross(tg[i]).normalize()) }
  if (closed && !up) { let a = Math.atan2(U[0].clone().dot(S[n - 1].clone().applyQuaternion(new T.Quaternion().setFromUnitVectors(tg[n - 1], tg[0]))), U[0].dot(U[n - 1].clone().applyQuaternion(new T.Quaternion().setFromUnitVectors(tg[n - 1], tg[0])))); for (let i = 0; i < n; i++) { const q = new T.Quaternion().setFromAxisAngle(tg[i], -a * i / n); S[i].applyQuaternion(q); U[i].applyQuaternion(q) } }
  const ring = (i, k = 1, off = 0) => { const sec = section(n > 1 ? i / (n - 1) : 0, i), cx = sec.reduce((a, p) => a + p[0], 0) / sec.length, cy = sec.reduce((a, p) => a + p[1], 0) / sec.length, ex = max(...sec.map((p) => abs(p[0] - cx))), ey = max(...sec.map((p) => abs(p[1] - cy))), kx = max(.001, 1 - (1 - k) * min(1, (round || 1) / ex)), ky = max(.001, 1 - (1 - k) * min(1, (round || 1) / ey)); return sec.map(([x, y]) => path[i].clone().addScaledVector(S[i], cx + (x - cx) * (round ? kx : 1)).addScaledVector(U[i], cy + (y - cy) * (round ? ky : 1)).addScaledVector(tg[i], off)) }
  const K = round < .005 ? 2 : 4; if (!closed && round) for (let k = 0; k < K; k++) { const a = k / K * PI / 2; rings.push(ring(0, sin(a), -round * cos(a))) }
  for (let i = 0; i < n; i++) rings.push(ring(i))
  if (!closed && round) for (let k = K - 1; k >= 0; k--) { const a = k / K * PI / 2; rings.push(ring(n - 1, sin(a), round * cos(a))) }
  return loft(rings, closed)
}
export function loft(rings, closed = false, caps = 3) {
  const m = rings[0].length, pos = rings.flat(), idx = [], R = rings.length
  for (let i = 0; i < (closed ? R : R - 1); i++) for (let j = 0; j < m; j++) { const a = i * m + j, b = i * m + (j + 1) % m, c = ((i + 1) % R) * m + (j + 1) % m, d = ((i + 1) % R) * m + j; quads(idx, a, b, c, d) }
  if (!closed) for (const [r, f] of [[0, 1], [R - 1, 0]]) { if (!(caps & (f ? 1 : 2))) continue; const c = pos.length, q = V(0, 0, 0); rings[r].forEach((p) => q.add(p)); pos.push(q.multiplyScalar(1 / m)); for (let j = 0; j < m; j++) f ? idx.push(c, r * m + (j + 1) % m, r * m + j) : idx.push(c, r * m + j, r * m + (j + 1) % m) }
  const g = mesh(pos, idx); return caps === 3 ? outward(g) : g // an open shell has no inside to measure
}
// Flip a closed mesh if it came out inside-out.
function outward(g) { const p = g.attributes.position, x = g.index.array; let v = 0; const a = V(), b = V(), c = V(); for (let i = 0; i < x.length; i += 3) { a.fromBufferAttribute(p, x[i]); b.fromBufferAttribute(p, x[i + 1]); c.fromBufferAttribute(p, x[i + 2]); v += a.dot(b.cross(c)) } if (v < 0) { const y = [...x]; for (let i = 0; i < y.length; i += 3) [y[i], y[i + 1]] = [y[i + 1], y[i]]; g.setIndex(y) } return g }
export const ell = (w, h, n = 10, p = 2, x = 0, y = 0) => Array.from({ length: n }, (_, i) => { const a = (i + .5) / n * 2 * PI, c = cos(a), s = sin(a); return [x + w / 2 * sign(c) * abs(c) ** (2 / p), y + h / 2 * sign(s) * abs(s) ** (2 / p)] })
export const tube = (pts, r, { closed = false, radial = 8, round = r * .8 } = {}) => sweep(pts.map((p) => p.isVector3 ? p : V(...p)), typeof r === 'function' ? (t) => ell(2 * r(t), 2 * r(t), radial) : () => ell(2 * r, 2 * r, radial), { closed, round: closed ? 0 : (typeof r === 'function' ? .004 : round) })
export const rod = (a, b, r0, r1 = r0, { radial = 12, round = .003, n = 4 } = {}) => { const A = V(...a), B = V(...b); return sweep(Array.from({ length: n + 1 }, (_, i) => A.clone().lerp(B, i / n)), (t) => ell(2 * (r0 + (r1 - r0) * t), 2 * (r0 + (r1 - r0) * t), radial), { round }) }

// Rounds the corners of a [radius, y] profile, then spins it.
export function lathe(prof, { seg = 36, r = .004, wave } = {}) {
  const p = []; prof.forEach((q, i) => { const a = prof[i - 1], b = prof[i + 1], R = q[2] ?? r; if (!a || !b || !R) return p.push(q); const u = [a[0] - q[0], a[1] - q[1]], v = [b[0] - q[0], b[1] - q[1]], lu = hypot(...u), lv = hypot(...v), k = min(R, lu / 2.1, lv / 2.1), A = [q[0] + u[0] / lu * k, q[1] + u[1] / lu * k], B = [q[0] + v[0] / lv * k, q[1] + v[1] / lv * k]; for (let t = 0; t <= 3; t++) { const s = t / 3; p.push([(1 - s) ** 2 * A[0] + 2 * s * (1 - s) * q[0] + s * s * B[0], (1 - s) ** 2 * A[1] + 2 * s * (1 - s) * q[1] + s * s * B[1]]) } })
  const pos = [], idx = [], m = p.length
  for (let i = 0; i < seg; i++) { const a = i / seg * 2 * PI; for (const [x, y] of p) { const k = wave ? wave(a, y, x) : 1; pos.push(V(x * k * cos(a), y, x * k * sin(a))) } }
  for (let i = 0; i < seg; i++) for (let j = 0; j < m - 1; j++) { const a = i * m + j, b = ((i + 1) % seg) * m + j; quads(idx, a, a + 1, b + 1, b) }
  return outward(mesh(pos, idx))
}
export const superell = (w, d, p = 2.6, n = 56) => ell(w, d, n, p)
export const rrect = (w, d, r, k = 6, e = 5) => { const o = []; [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]].forEach(([x, z, q]) => { for (let i = 0; i <= k; i++) { const a = (q + i / k) * PI / 2; o.push([x * (w / 2 - r) + r * cos(a), z * (d / 2 - r) + r * sin(a)]) } const l = o.at(-1), nx = [[-1, 1], [-1, -1], [1, -1], [1, 1]][q], to = q % 2 ? [l[0], nx[1] * (d / 2 - r)] : [nx[0] * (w / 2 - r), l[1]]; for (let i = 1; i < e; i++) o.push([l[0] + (to[0] - l[0]) * i / e, l[1] + (to[1] - l[1]) * i / e]) }); return o }
// Flat slab from a top-view outline, edges rounded by r (or shaped: edge = [[inset, y 0..1], ...] from bottom to top).
// Stacks an outline into a solid: [[inset, y, scale = 1], ...] from the bottom centre round to the top centre. Good for tubs and basins.
export function rings(outline, spec, caps = 3) { // caps: 1 closes the start, 2 the end
  const n = outline.length, nr = outline.map((_, i) => { const a = outline[(i + n - 1) % n], b = outline[(i + 1) % n], x = b[1] - a[1], z = -(b[0] - a[0]), l = hypot(x, z) || 1; return [x / l, z / l] })
  const g = loft(spec.map(([ins, y, k = 1]) => outline.map(([x, z], i) => V((x - nr[i][0] * ins) * k, y, (z - nr[i][1] * ins) * k))), false, caps)
  if (caps !== 3 && outline.reduce((s, [x, z], i) => { const [a, b] = outline[(i + 1) % n]; return s + x * b - a * z }, 0) > 0) { const y = [...g.index.array]; for (let i = 0; i < y.length; i += 3) [y[i], y[i + 1]] = [y[i + 1], y[i]]; g.setIndex(y) } return g
}
export function slab(outline, th, { r = .005, edge, y = 0 } = {}) {
  const n = outline.length, nr = outline.map((_, i) => { const a = outline[(i + n - 1) % n], b = outline[(i + 1) % n], x = b[1] - a[1], z = -(b[0] - a[0]), l = hypot(x, z) || 1; return [x / l, z / l] })
  r = min(r, th / 2); const E = edge ? edge.map(([i, k]) => [i, k * th]) : [0, 1, 2, 3].map((k) => k * PI / 6).map((a) => [r * (1 - sin(a)), r * (1 - cos(a))]).concat([3, 2, 1, 0].map((k) => k * PI / 6).map((a) => [r * (1 - sin(a)), th - r * (1 - cos(a))]))
  const ring = (ins, k, yy) => outline.map(([x, z], i) => V((x - nr[i][0] * ins) * k, y + yy, (z - nr[i][1] * ins) * k)), K = [.25, .5, .75, .93]
  return loft([...K.map((k) => ring(E[0][0], k, 0)), ...E.map(([i, yy]) => ring(i, 1, yy)), ...[...K].reverse().map((k) => ring(E.at(-1)[0], k, th))])
}

// ---------- cloth ----------
// A flat slab with holes cut through it, every edge rounded over. Outlines are [x, z] lists.
export function plate(outline, holes, th, { r = .005 } = {}) {
  const path = (o) => o.map(([x, z]) => new T.Vector2(x, -z)), s = new T.Shape(path(outline)); s.holes = holes.map((h) => new T.Path(path(h)))
  const g = new T.ExtrudeGeometry(s, { depth: th - 2 * r, bevelThickness: r, bevelSize: r, bevelOffset: -r, bevelSegments: 3, curveSegments: 1 }), a = g.attributes.position, pos = Array.from({ length: a.count }, (_, i) => V(a.getX(i), a.getZ(i) + r, -a.getY(i)))
  return mesh(pos, [...pos.keys()])
}

// Drops a sheet over rounded boxes and lets it settle, then gives it thickness. start(u, v) places it, u and v in 0..1.
export function drape(w, l, start, solids, { cell = .045, steps = 260, th = .012, puff = 0, floor = .004, seed = 1, stiff = .35, hem = 1, quilt = 0, pin = null, on = null, grip = .75, tuck = null, shaped = false, after = null } = {}) {
  const nx = ceil(w / cell), nz = ceil(l / cell), N = nx + 1, M = nz + 1, R = rng(seed), P = new Float64Array(N * M * 3), O = new Float64Array(N * M * 3), cons = [], id = (i, j) => j * N + i
  for (let j = 0; j < M; j++) for (let i = 0; i < N; i++) { const p = start(i / nx, j / nz), k = id(i, j) * 3; P[k] = p.x + (R() - .5) * .002; P[k + 1] = p.y + (R() - .5) * .004; P[k + 2] = p.z + (R() - .5) * .002 } O.set(P)
  const flatDist = (a, b) => hypot(P[a * 3] - P[b * 3], P[a * 3 + 2] - P[b * 3 + 2]), link = (a, b, r, s) => cons.push([a * 3, b * 3, shaped ? flatDist(a, b) : r, s]), cx = w / nx, cz = l / nz
  for (let j = 0; j < M; j++) for (let i = 0; i < N; i++) { if (i < nx) link(id(i, j), id(i + 1, j), cx, 1); if (j < nz) link(id(i, j), id(i, j + 1), cz, 1); if (i < nx && j < nz) { link(id(i, j), id(i + 1, j + 1), hypot(cx, cz), .5); link(id(i + 1, j), id(i, j + 1), hypot(cx, cz), .5) } if (i < nx - 1) link(id(i, j), id(i + 2, j), 2 * cx, stiff); if (j < nz - 1) link(id(i, j), id(i, j + 2), 2 * cz, stiff) }
  const pad = th / 2 + .002, q = [0, 0, 0], held = pin ? Array.from({ length: N * M }, (_, k) => pin((k % N) / nx, Math.floor(k / N) / nz)) : null, PX = P.slice()
  const lift = on && on.top
  const collide = (k) => { let hit = false
    for (const s of solids) { const lx = P[k] - s.at[0], ly = P[k + 1] - s.at[1], lz = P[k + 2] - s.at[2], r = s.r + pad, bx = s.size[0] / 2 - s.r, by = s.size[1] / 2 - s.r, bz = s.size[2] / 2 - s.r, qx = abs(lx) - bx, qy = abs(ly) - by, qz = abs(lz) - bz
      if (qx > r || qy > r || qz > r) continue
      if (qx <= 0 && qy <= 0 && qz <= 0) { const m = max(qx, qy, qz); if (m === qy) P[k + 1] = s.at[1] + (sign(ly) || 1) * (by + r); else if (m === qx) P[k] = s.at[0] + (sign(lx) || 1) * (bx + r); else P[k + 2] = s.at[2] + (sign(lz) || 1) * (bz + r); hit = true; continue }
      const ax = max(qx, 0), ay = max(qy, 0), az = max(qz, 0), dd = hypot(ax, ay, az); if (dd >= r) continue; const f = (r - dd) / dd; P[k] += sign(lx) * ax * f; P[k + 1] += sign(ly) * ay * f; P[k + 2] += sign(lz) * az * f; hit = true }
    if (lift) { const t = lift(P[k], P[k + 2]); if (t != null && P[k + 1] < t + pad && P[k + 1] > t - .08) { P[k + 1] = t + pad; hit = true } }
    if (P[k + 1] < floor + pad) { P[k + 1] = floor + pad; hit = true } return hit }
  for (let s = 0; s < steps; s++) {
    for (let k = 0; k < P.length; k += 3) { for (let c = 0; c < 3; c++) { q[c] = (P[k + c] - O[k + c]) * .97; O[k + c] = P[k + c]; P[k + c] += clamp(q[c], -.03, .03) } P[k + 1] -= .0011 }
    for (let it = 0; it < 14; it++) { for (const [a, b, r, st] of cons) { const x = P[b] - P[a], y = P[b + 1] - P[a + 1], z = P[b + 2] - P[a + 2], d = Math.sqrt(x * x + y * y + z * z) || 1e-9, f = (d - r) / d * .5 * st; P[a] += x * f; P[a + 1] += y * f; P[a + 2] += z * f; P[b] -= x * f; P[b + 1] -= y * f; P[b + 2] -= z * f } if (it % 3 === 1 || it === 13) for (let k = 0; k < P.length; k += 3) if (collide(k) && it === 13) for (let c = 0; c < 3; c++) O[k + c] += (P[k + c] - O[k + c]) * grip; if (held && it % 3 === 1) for (let k = 0; k < P.length; k += 3) if (held[k / 3]) { P[k] = PX[k]; P[k + 2] = PX[k + 2] } }
  }
  if (tuck) for (let k = 0; k < P.length; k += 3) { const s = (v, l) => (v > l ? l + (v - l) * .3 : v); P[k] = sign(P[k]) * s(abs(P[k]), tuck[0]); P[k + 2] = s(P[k + 2], tuck[1]) }
  if (after) for (let k = 0; k < P.length; k += 3) { const q = [P[k], P[k + 1], P[k + 2]]; after(PX[k], PX[k + 2], q); P.set(q, k) } // a last say, given where each point lay in the flat sheet
  // sheet -> closed shell with a soft hem
  const flat = [], fi = []; for (let k = 0; k < P.length; k += 3) flat.push(V(P[k], P[k + 1], P[k + 2])); for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) quads(fi, id(i, j), id(i, j + 1), id(i + 1, j + 1), id(i + 1, j))
  const g0 = new T.BufferGeometry(); g0.setAttribute('position', new T.Float32BufferAttribute(flat.flatMap((p) => [p.x, p.y, p.z]), 3)); g0.setIndex(fi); g0.computeVertexNormals(); const nn = g0.attributes.normal, pos = [], idx = []
  const top = (i, j) => { const e = min(i, nx - i, (j), nz - j) * cell, k = id(i, j), n = V().fromBufferAttribute(nn, k), a = hem ? .55 + .45 * smooth(0, .05, e) : 1, qz = quilt ? abs(sin(PI * (i * cx) / quilt)) ** .5 * abs(sin(PI * (j * cz) / quilt)) ** .5 : 1; return flat[k].clone().addScaledVector(n, th / 2 * a + puff * (quilt ? qz : (.6 + .5 * noise(i * cx * 4 + seed, j * cz * 4, seed))) * smooth(0, .12, e)) }
  const bot = (i, j) => { const k = id(i, j), n = V().fromBufferAttribute(nn, k); return flat[k].clone().addScaledVector(n, -th / 2 * .9) }
  for (let j = 0; j < M; j++) for (let i = 0; i < N; i++) pos.push(top(i, j)); const o = pos.length; for (let j = 0; j < M; j++) for (let i = 0; i < N; i++) pos.push(bot(i, j))
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { quads(idx, id(i, j), id(i, j + 1), id(i + 1, j + 1), id(i + 1, j)); if (min(i, j, nx - 1 - i, nz - 1 - j) < 3) quads(idx, o + id(i, j), o + id(i + 1, j), o + id(i + 1, j + 1), o + id(i, j + 1)) } // the hidden middle of the underside is left out
  const rim = []; for (let i = 0; i < nx; i++) rim.push(id(i, 0)); for (let j = 0; j < nz; j++) rim.push(id(nx, j)); for (let i = nx; i > 0; i--) rim.push(id(i, nz)); for (let j = nz; j > 0; j--) rim.push(id(0, j))
  rim.forEach((a, i) => { const b = rim[(i + 1) % rim.length]; quads(idx, a, b, b + o, a + o) })
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos.flatMap((p) => [p.x, p.y, p.z]), 3)); g.setIndex(idx); 
  // height map of the top face, so the next layer can lie on this one
  const hm = new Map(), hk = (x, z) => Math.round(x / .03) * 1000 + Math.round(z / .03); for (let k = 0; k < o; k++) { const a = pos[k]; for (const dx of [-.02, 0, .02]) for (const dz of [-.02, 0, .02]) { const q = hk(a.x + dx, a.z + dz); hm.set(q, max(hm.get(q) ?? -9, a.y)) } } g.top = (x, z) => hm.get(hk(x, z)); return g
}

// Leaf lying along +Z from the origin, folded at the rib and drooping.
export function leaf(l, w, { droop = .3, fold = .25, n = 6, tip = 1.6 } = {}) {
  const pos = [], idx = []; for (let j = 0; j <= n; j++) { const t = j / n, a = sin(PI * t ** (1 / tip) ) ** .8 * w / 2 + .0008, y = -droop * l * t * t, z = l * (t - .25 * droop * t * t); for (const [s, k] of [[-1, 1], [-.5, .55], [0, 0], [.5, .55], [1, 1]]) pos.push(V(s * a, y + abs(s) * a * fold * 2 * k, z)) }
  for (let j = 0; j < n; j++) for (let i = 0; i < 4; i++) { const a = j * 5 + i; quads(idx, a, a + 5, a + 6, a + 1) } return mesh(pos, idx)
}

// ---------- piece ----------
const lin = (c) => { const q = new T.Color(c); return [q.r, q.g, q.b] }
export const LOOK = { wood: { roughness: .55 }, walnut: { roughness: .5, finish: 'walnut' }, weave: { roughness: .95 }, boucle: { roughness: 1 }, leather: { roughness: .5 }, metal: { roughness: .38, metalness: .35 }, gloss: { roughness: .22 }, paint: { roughness: .6 }, ceramic: { roughness: .45 }, enamel: { roughness: .3 }, pile: { roughness: 1 }, flatweave: { roughness: 1 }, ash: { roughness: .55 }, leaf: { roughness: .42, doubleSided: true }, glass: { roughness: .06, opacity: .32 }, paper: { roughness: .95, emissive: '#ffc98a' } }
const UVR = 4
export class Piece {
  constructor(seed = 1) { this.parts = []; this.mats = {}; this.R = rng(seed * 7919) }
  // name -> { color, finish, main }. `main` is the material a colour change should tint.
  mat(name, finish, color, more = {}) { this.mats[name] = { name, finish, color, ...LOOK[finish], ...more }; return name }
  add(g, mat, { at = [0, 0, 0], rot = [0, 0, 0], tone = 1, grain, shade = true, picture = false, paint = null } = {}) {
    if (!this.mats[mat]) throw new Error('no material ' + mat)
    g = g.clone(); g.computeBoundingBox(); const s = g.boundingBox.getSize(V()), G = grain ?? [s.x, s.y, s.z].indexOf(max(s.x, s.y, s.z)); g.computeVertexNormals()
    const p = g.attributes.position, n = g.attributes.normal, x = g.index ? g.index.array : [...Array(p.count).keys()], m = new T.Matrix4().compose(V(...at), new T.Quaternion().setFromEuler(new T.Euler(...rot)), V(1, 1, 1)), ou = this.R() * 1.5 - .75, ov = this.R() * 1.5 - .75
    const o = { mat, pos: [], nor: [], uv: [], idx: [], id: [], tone: typeof tone === 'number' ? [tone, tone, tone] : lin(tone), shade, paint }, seen = new Map(), a = V(), b = V(), c = V(), v = V(), q = V()
    for (let i = 0; i < x.length; i += 3) { a.fromBufferAttribute(p, x[i]); b.fromBufferAttribute(p, x[i + 1]).sub(a); c.fromBufferAttribute(p, x[i + 2]).sub(a); b.cross(c); const e = [abs(b.x), abs(b.y), abs(b.z)], ax = e.indexOf(max(...e)), other = [0, 1, 2].filter((k) => k !== ax), vv = other.includes(G) ? G : other[1], uu = other.find((k) => k !== vv)
      for (let k = 0; k < 3; k++) { const j = x[i + k], key = j * 3 + ax; if (!seen.has(key)) { seen.set(key, o.pos.length / 3); v.fromBufferAttribute(p, j); o.uv.push(v.getComponent(uu) + ou, v.getComponent(vv) + ov); v.applyMatrix4(m); q.fromBufferAttribute(n, j).transformDirection(m); o.pos.push(v.x, v.y, v.z); o.nor.push(q.x, q.y, q.z); o.id.push(j) } o.idx.push(seen.get(key)) } }
    // `picture`: UVs run 0..1 across the front, top left first, so an image fits the part exactly
    if (picture) for (let i = 0; i < o.pos.length / 3; i++) { v.set(o.pos[i * 3], o.pos[i * 3 + 1], 0); o.uv[i * 2] = UVR * ((v.x - at[0]) / s.x + .5); o.uv[i * 2 + 1] = UVR * (.5 - (v.y - at[1]) / s.y) }
    this.parts.push(o); return g
  }
  both(fn) { fn(-1); fn(1) }
  about() { this.parts.forEach((o) => { for (const a of [o.pos, o.nor]) for (let i = 0; i < a.length; i += 3) { a[i] *= -1; a[i + 2] *= -1 } }); return this }
  // Where the glowing part sits, for whoever adds the light.
  light() { const m = Object.values(this.mats).find((q) => q.light); if (!m) return null; const lo = [9, 9, 9], hi = [-9, -9, -9]; this.parts.filter((o) => o.mat === m.name).forEach((o) => o.pos.forEach((v, i) => { lo[i % 3] = min(lo[i % 3], v); hi[i % 3] = max(hi[i % 3], v) })); const r = (v) => Math.round(v * 1000) / 1000; return { mesh: 'glow', kind: m.light, at: lo.map((v, i) => r((v + hi[i]) / 2)), size: lo.map((v, i) => r(hi[i] - v)) } }
  // Centre on the floor, round the size to whole centimetres (millimetres for rugs), return it.
  settle() { const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; this.parts.forEach((o) => o.pos.forEach((v, i) => { lo[i % 3] = min(lo[i % 3], v); hi[i % 3] = max(hi[i % 3], v) })); const s = hi.map((v, i) => v - lo[i]), to = s.map((v) => (v < .05 ? Math.round(v * 1000) / 1000 : Math.round(v * 100) / 100)), off = [(lo[0] + hi[0]) / 2, lo[1], (lo[2] + hi[2]) / 2]; this.parts.forEach((o) => { o.pos = o.pos.map((v, i) => (v - off[i % 3]) * to[i % 3] / s[i % 3]) }); this.size = to; return to }
}

// ---------- baked contact shade (ambient occlusion in vertex colour) ----------
export function bake(piece, { rays = 56, reach = .45, strength = .82, floor = true } = {}) {
  const tri = [], two = []; for (const o of piece.parts) { const m = piece.mats[o.mat]; if (m.opacity) continue; for (let i = 0; i < o.idx.length; i += 3) { for (let k = 0; k < 3; k++) tri.push(o.pos[o.idx[i + k] * 3], o.pos[o.idx[i + k] * 3 + 1], o.pos[o.idx[i + k] * 3 + 2]); two.push(!!m.doubleSided) } }
  const F = Float64Array.from(tri), n = two.length, order = Uint32Array.from({ length: n }, (_, i) => i), cen = new Float64Array(n * 3); for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) cen[i * 3 + c] = (F[i * 9 + c] + F[i * 9 + 3 + c] + F[i * 9 + 6 + c]) / 3
  const nodes = []; const build = (a, b) => { const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let i = a; i < b; i++) for (let k = 0; k < 9; k++) { const v = F[order[i] * 9 + k]; if (v < lo[k % 3]) lo[k % 3] = v; if (v > hi[k % 3]) hi[k % 3] = v } const me = nodes.length, nd = { lo, hi, a, b, l: 0, r: 0 }; nodes.push(nd); if (b - a > 6) { const s = hi.map((v, i) => v - lo[i]), ax = s.indexOf(max(...s)), sub = Array.from(order.subarray(a, b)).sort((p, q) => cen[p * 3 + ax] - cen[q * 3 + ax]); order.set(sub, a); const m = (a + b) >> 1; nd.l = build(a, m); nd.r = build(m, b) } return me }; build(0, n)
  const st = new Int32Array(80); let back = false
  const cast = (ox, oy, oz, dx, dy, dz, far = reach) => { let best = far, sp = 0; back = false; st[sp++] = 0; const ix = 1 / dx, iy = 1 / dy, iz = 1 / dz
    while (sp) { const q = nodes[st[--sp]]; let t0 = (q.lo[0] - ox) * ix, t1 = (q.hi[0] - ox) * ix, a = min(t0, t1), b = max(t0, t1); t0 = (q.lo[1] - oy) * iy; t1 = (q.hi[1] - oy) * iy; a = max(a, min(t0, t1)); b = min(b, max(t0, t1)); t0 = (q.lo[2] - oz) * iz; t1 = (q.hi[2] - oz) * iz; a = max(a, min(t0, t1)); b = min(b, max(t0, t1)); if (b < max(a, 0) || a > best) continue
      if (q.l) { st[sp++] = q.l; st[sp++] = q.r; continue }
      for (let i = q.a; i < q.b; i++) { const k = order[i] * 9, e1x = F[k + 3] - F[k], e1y = F[k + 4] - F[k + 1], e1z = F[k + 5] - F[k + 2], e2x = F[k + 6] - F[k], e2y = F[k + 7] - F[k + 1], e2z = F[k + 8] - F[k + 2], px = dy * e2z - dz * e2y, py = dz * e2x - dx * e2z, pz = dx * e2y - dy * e2x, det = e1x * px + e1y * py + e1z * pz; if (abs(det) < 1e-14) continue; const inv = 1 / det, tx = ox - F[k], ty = oy - F[k + 1], tz = oz - F[k + 2], u = (tx * px + ty * py + tz * pz) * inv; if (u < 0 || u > 1) continue; const qx = ty * e1z - tz * e1y, qy = tz * e1x - tx * e1z, qz = tx * e1y - ty * e1x, v = (dx * qx + dy * qy + dz * qz) * inv; if (v < 0 || u + v > 1) continue; const t = (e2x * qx + e2y * qy + e2z * qz) * inv; if (t > 1e-5 && t < best) { best = t; back = det < 0 && !two[order[i]] } } }
    return best }
  const D = Array.from({ length: rays }, (_, i) => { const u = (i + .5) / rays, a = i * 2.399963, r = Math.sqrt(u); return [r * cos(a), r * sin(a), Math.sqrt(1 - u)] })
  for (const o of piece.parts) { let c = o.pos.length / 3, ao = new Float32Array(c), dead = new Uint8Array(c); const done = new Map()
    if (!o.shade || piece.mats[o.mat].opacity) { ao.fill(1); o.ao = ao; continue }
    for (let i = 0; i < c; i++) { if (done.has(o.id[i])) { ao[i] = ao[done.get(o.id[i])]; dead[i] = dead[done.get(o.id[i])]; continue } done.set(o.id[i], i)
      const nx = o.nor[i * 3], ny = o.nor[i * 3 + 1], nz = o.nor[i * 3 + 2], s = nz >= 0 ? 1 : -1, a = -1 / (s + nz), b = nx * ny * a, ux = 1 + s * nx * nx * a, uy = s * b, uz = -s * nx, vx = b, vy = s + ny * ny * a, vz = -ny, ox = o.pos[i * 3] + nx * .0015, oy = o.pos[i * 3 + 1] + ny * .0015, oz = o.pos[i * 3 + 2] + nz * .0015; let sum = 0, bk = 0
      for (const [x, y, z] of D) { const dx = ux * x + vx * y + nx * z, dy = uy * x + vy * y + ny * z, dz = uz * x + vz * y + nz * z; let t = cast(ox, oy, oz, dx || 1e-9, dy || 1e-9, dz || 1e-9); if (back) bk++; if (floor && dy < 0) t = min(t, max(0, -oy / dy) + .06); sum += min(1, (t / reach) ** .6) }
      ao[i] = sum / rays; dead[i] = bk > rays * .3 ? 1 : 0 }
    // A triangle no ray can leave (under a cushion, inside a case) can never be seen. Those go, but not their neighbours, so no crease opens up.
    // Rays through the floor count as leaving: undersides have to stay, they are what throws the shadow.
    const open = (a, b, c, u, v) => { const w = 1 - u - v, P = [0, 1, 2].map((k) => o.pos[a * 3 + k] * w + o.pos[b * 3 + k] * u + o.pos[c * 3 + k] * v + o.nor[a * 3 + k] * .0015), nx = o.nor[a * 3], ny = o.nor[a * 3 + 1], nz = o.nor[a * 3 + 2], s = nz >= 0 ? 1 : -1, e = -1 / (s + nz), f = nx * ny * e; for (const [x, y, z] of D) if (cast(...P, (1 + s * nx * nx * e) * x + f * y + nx * z || 1e-9, s * f * x + (s + ny * ny * e) * y + ny * z || 1e-9, -s * nx * x - ny * y + nz * z || 1e-9, 20) >= 20) return true; return false }
    const keep = [], id = o.id, near3 = new Set(), S = [[1 / 3, 1 / 3], [.1, .1], [.8, .1], [.1, .8], [.45, .1], [.1, .45], [.45, .45]]; if (!piece.mats[o.mat].doubleSided) for (let i = 0; i < o.idx.length; i += 3) { const [a, b, q] = [o.idx[i], o.idx[i + 1], o.idx[i + 2]]; if (S.some(([u, v]) => open(a, b, q, u, v))) { near3.add(id[a]); near3.add(id[b]); near3.add(id[q]) } }
    for (let i = 0; i < o.idx.length; i += 3) { const t = [o.idx[i], o.idx[i + 1], o.idx[i + 2]]; if (piece.mats[o.mat].doubleSided || t.some((j) => near3.has(id[j]))) keep.push(...t) }
    if (keep.length < o.idx.length) { const to = new Map(), at = (i) => { if (!to.has(i)) to.set(i, to.size); return to.get(i) }; o.idx = keep.map(at); const from = [...to.keys()], pick = (l, n) => from.flatMap((i) => Array.from({ length: n }, (_, k) => l[i * n + k])); o.pos = pick(o.pos, 3); o.nor = pick(o.nor, 3); o.uv = pick(o.uv, 2); const A = from.map((i) => ao[i]), B = from.map((i) => dead[i]); c = from.length; ao = A; dead = B }
    // vertices buried inside another part take their neighbours' shade, so joints don't smear black
    const near = Array.from({ length: c }, () => []); for (let i = 0; i < o.idx.length; i += 3) for (let k = 0; k < 3; k++) near[o.idx[i + k]].push(o.idx[i + (k + 1) % 3], o.idx[i + (k + 2) % 3])
    for (let pass = 0; pass < 6; pass++) { const fix = []; for (let i = 0; i < c; i++) if (dead[i]) { const l = near[i].filter((j) => !dead[j]); if (l.length) fix.push([i, l.reduce((s, j) => s + ao[j], 0) / l.length * .85]) } if (!fix.length) break; fix.forEach(([i, v]) => { ao[i] = v; dead[i] = 0 }) }
    o.ao = ao.map((v) => 1 - strength * (1 - v)) }
}

// ---------- GLB ----------
// UVs are metres / 4, so a texture's repeat is 4 / its real size
export function glb(piece, name) {
  const bufs = [], views = [], acc = [], prims = [], materials = []; let off = 0
  const push = (arr, target, stride) => { const b = Buffer.from(arr.buffer, arr.byteOffset, arr.byteLength), p = (4 - b.length % 4) % 4; views.push({ buffer: 0, byteOffset: off, byteLength: b.length, target, ...(stride ? { byteStride: stride } : {}) }); bufs.push(b, Buffer.alloc(p)); off += b.length + p; return views.length - 1 }
  const S = max(piece.size[0] / 2, piece.size[1], piece.size[2] / 2) * 1.0001, q16 = (v) => Math.round(clamp(v, -1, 1) * 32767), tris = { v: 0, t: 0 }
  for (const m of Object.values(piece.mats)) { const ps = piece.parts.filter((o) => o.mat === m.name); if (!ps.length) continue
    const c = ps.reduce((s, o) => s + o.pos.length / 3, 0), P = new Int16Array(c * 4), Nn = new Int8Array(c * 4), U = new Int16Array(c * 2), C = new Uint8Array(c * 4), I = []; let b = 0
    for (const o of ps) { const k = o.pos.length / 3, paint = o.paint || m.paint; for (let i = 0; i < k; i++) { const f = paint ? paint(o.pos.slice(i * 3, i * 3 + 3), o.nor.slice(i * 3, i * 3 + 3)) : 1; for (let j = 0; j < 3; j++) { P[(b + i) * 4 + j] = q16(o.pos[i * 3 + j] / S); Nn[(b + i) * 4 + j] = Math.round(o.nor[i * 3 + j] * 127); C[(b + i) * 4 + j] = Math.round(clamp(o.ao[i] * o.tone[j] * f, 0, 1) * 255) } C[(b + i) * 4 + 3] = 255; U[(b + i) * 2] = q16(o.uv[i * 2] / UVR); U[(b + i) * 2 + 1] = q16(o.uv[i * 2 + 1] / UVR) } for (const i of o.idx) I.push(i + b); b += k }
    const lo = [0, 1, 2].map((j) => { let v = 1e9; for (let i = 0; i < c; i++) v = min(v, P[i * 4 + j]); return v }), hi = [0, 1, 2].map((j) => { let v = -1e9; for (let i = 0; i < c; i++) v = max(v, P[i * 4 + j]); return v }), a = (o) => acc.push(o) - 1
    const attributes = { POSITION: a({ bufferView: push(P, 34962, 8), componentType: 5122, normalized: true, count: c, type: 'VEC3', min: lo, max: hi }), NORMAL: a({ bufferView: push(Nn, 34962, 4), componentType: 5120, normalized: true, count: c, type: 'VEC3' }), TEXCOORD_0: a({ bufferView: push(U, 34962, 4), componentType: 5122, normalized: true, count: c, type: 'VEC2' }), COLOR_0: a({ bufferView: push(C, 34962, 4), componentType: 5121, normalized: true, count: c, type: 'VEC4' }) }
    const big = c > 65535, ix = big ? Uint32Array.from(I) : Uint16Array.from(I), indices = a({ bufferView: push(ix, 34963), componentType: big ? 5125 : 5123, count: I.length, type: 'SCALAR' }); tris.v += c; tris.t += I.length / 3
    materials.push({ name: m.name, pbrMetallicRoughness: { baseColorFactor: [...lin(m.color), m.opacity ?? 1], roughnessFactor: m.roughness, metallicFactor: m.metalness ?? 0 }, ...(m.opacity ? { alphaMode: 'BLEND' } : {}), ...(m.doubleSided ? { doubleSided: true } : {}), ...(m.emissive ? { emissiveFactor: lin(m.emissive).map((v) => v * (m.glow ?? .55)) } : {}), extras: { finish: m.finish, ...(m.main ? { main: true } : {}), ...(m.light ? { light: m.light } : {}) } })
    prims.push({ glow: !!m.light, prim: { attributes, indices, material: materials.length - 1 } }) }
  // two meshes: `body`, and `glow` for the bulb, shade or screen
  const parts = [false, true].map((g) => [g ? 'glow' : 'body', prims.filter((p) => p.glow === g).map((p) => p.prim)]).filter((p) => p[1].length)
  const json = { asset: { version: '2.0', generator: 'house-makeover tools/make-models.mjs', copyright: 'CC0-1.0' }, extensionsUsed: ['KHR_mesh_quantization'], extensionsRequired: ['KHR_mesh_quantization'], scene: 0, scenes: [{ nodes: [0] }], nodes: [{ name, children: parts.map((_, i) => i + 1) }, ...parts.map(([n], i) => ({ name: n, mesh: i, scale: [S, S, S] }))], meshes: parts.map(([n, primitives]) => ({ name: n, primitives })), materials, accessors: acc, bufferViews: views, buffers: [{ byteLength: off }] }
  let j = Buffer.from(JSON.stringify(json)); j = Buffer.concat([j, Buffer.alloc((4 - j.length % 4) % 4, 32)]); const bin = Buffer.concat(bufs), h = Buffer.alloc(12), ch = (len, type) => { const b = Buffer.alloc(8); b.writeUInt32LE(len, 0); b.writeUInt32LE(type, 4); return b }; h.write('glTF', 0); h.writeUInt32LE(2, 4); h.writeUInt32LE(12 + 16 + j.length + bin.length, 8)
  return { data: Buffer.concat([h, ch(j.length, 0x4e4f534a), j, ch(bin.length, 0x004e4942), bin]), ...tris, draws: prims.length }
}
