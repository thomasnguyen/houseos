// The 35 catalog pieces. Each builds in metres, front to +Z, back to -Z. Names and prices are made up.
import { Piece, V, rng, noise, smooth, clamp, rbox, box, cushion, pillow, sweep, curve, ell, tube, rod, lathe, slab, superell, rrect, drape, leaf, displace, deform, spin, move } from './kit.mjs'
const { PI, sin, cos, abs, min, max, hypot, SQRT2 } = Math
export const OAK = '#c79a68', WALNUT = '#7a5138', ASH = '#dcc7a4', BLACK = '#2b2c2f', BRASS = '#b48f57', LINEN = '#efe9df'
const BOOKS = ['#8f3f4a', '#d9a441', '#47688c', '#efe6d6', '#5f7f66', '#b05c37', '#2f3f4f', '#c9b79c', '#e2ded6', '#7c8f97']
export const LIST = []
const piece = (sku, name, type, price, color, tags, build) => LIST.push({ sku, name, type, price, color, tags, build })

// ---------- shared parts ----------
const taperLegs = (p, m, w, d, h, { r0 = .02, r1 = .012, splay = .04, y = h, rail } = {}) => { for (const x of [-1, 1]) for (const z of [-1, 1]) p.add(rod([x * w / 2, y, z * d / 2], [x * (w / 2 + splay), 0, z * (d / 2 + splay)], r0, r1), m); if (rail) for (const z of [-1, 1]) p.add(rbox(w, rail, .022), m, { at: [0, y - rail / 2, z * d / 2] }) }
const throwPillow = (p, m, x, y, z, s, { yaw = 0, lean = -.32, roll = 0, t = .15, seed = 3, tone = 1, cord = 0, h = s } = {}) => { const g = pillow(s, h, t, { seed, pipe: cord }), o = { at: [x, y + h / 2 * cos(lean) - .01, z], rot: [lean, yaw, roll], tone }; p.add(g, m, o); if (g.cord) p.add(g.cord, m, { ...o, tone: .8 }) }
// A back you can look at: a thin panel set into a frame, 22 mm deep in all. z is the outer face.
export const framedBack = (p, m, w, h, y, z, tone = .86) => { p.add(rbox(w - .04, h - .04, .008, { r: .002 }), m, { at: [0, y, z + .019], tone: tone * .88 }); for (const s of [-1, 1]) { p.add(rbox(.045, h, .022, { r: .004 }), m, { at: [s * (w / 2 - .0225), y, z + .011], tone }); p.add(rbox(w - .088, .045, .022, { r: .004 }), m, { at: [0, y + s * (h / 2 - .0225), z + .011], tone, grain: 0 }) } p.add(rbox(.045, h - .088, .018, { r: .004 }), m, { at: [0, y, z + .013], tone }) }
const wrapPath = (w, d, r, n, front) => { const a = [], x = w / 2, z = -d / 2; a.push([-x, 0, front], [-x, 0, front * .5 + (z + r) * .5], [-x, 0, z + r]); for (let i = 1; i < 6; i++) { const t = i / 6 * PI / 2; a.push([-x + r - r * cos(t), 0, z + r - r * sin(t)]) } a.push([-x + r, 0, z], [0, 0, z], [x - r, 0, z]); for (let i = 1; i < 6; i++) { const t = i / 6 * PI / 2; a.push([x - r + r * sin(t), 0, z + r - r * cos(t)]) } a.push([x, 0, z + r], [x, 0, front * .5 + (z + r) * .5], [x, 0, front]); return curve(a, n) }
export const book = (p, m, x, y, z, t, h, d, lean, tone) => { const at = (dx, dy) => [x + cos(lean) * dx - sin(lean) * dy, y + sin(lean) * dx + cos(lean) * dy, z], o = { rot: [0, 0, lean], tone, shade: true }; for (const s of [-1, 1]) p.add(box(.003, h, d), m, { ...o, at: at(s * (t / 2 - .0015), h / 2) }); p.add(box(t, h, .003), m, { ...o, at: [at(0, h / 2)[0], at(0, h / 2)[1], z + d / 2 - .0015] }); p.add(box(t - .006, h - .008, d - .008), m, { ...o, at: at(0, h / 2 - .001), tone: '#f4eedf' }) }
export const books = (p, m, x0, x1, y, z, maxH, maxD, seed, { lean = true } = {}) => { const R = rng(seed); let x = x0, c = Math.floor(R() * 10); while (x < x1 - .02) { const t = .018 + R() * .026, h = maxH * (.66 + R() * .3), d = maxD * (.72 + R() * .22); if (x + t > x1) break; book(p, m, x + t / 2, y, z + maxD / 2 - d / 2 - .005, t, h, d, 0, BOOKS[c % 10]); x += t + .001; c += R() < .35 ? 0 : 1 + Math.floor(R() * 3) } if (lean && x + .07 < x1 + .06) { const h = maxH * .74; book(p, m, x + .018 + h * sin(.2) , y + .002, z + .01, .024, h, maxD * .8, .2, BOOKS[(c + 3) % 10]) } }
export const stack = (p, m, x, y, z, n, seed) => { const R = rng(seed); for (let i = 0; i < n; i++) { const t = .02 + R() * .014, w = .2 + R() * .05, d = .15 + R() * .03; p.add(rbox(w, t, d, { r: .002, seg: 1, cell: 1 }), m, { at: [x, y + t / 2, z], rot: [0, (R() - .5) * .35, 0], tone: BOOKS[Math.floor(R() * 10)] }); y += t } return y }
export const vase = (p, m, x, y, z, k, tone, kind = 0) => { const P = [[[0, 0], [.045, 0], [.075, .07], [.06, .14], [.028, .18], [.034, .22], [.029, .22], [.022, .18], [0, .17]], [[0, 0], [.05, 0], [.055, .1], [.05, .2], [.043, .2], [.045, .04], [0, .03]], [[0, 0], [.03, 0], [.09, .06], [.1, .075], [.095, .075], [.03, .02], [0, .018]]][kind]; p.add(lathe(P.map(([a, b]) => [a * k, b * k]), { seg: 24, r: .02 * k }), m, { at: [x, y, z], tone }) }
export const basket = (p, m, x, y, z, w, h, d, tone) => { p.add(rbox(w, h, d, { r: .018, seg: 3, cell: .1 }), m, { at: [x, y + h / 2, z], tone }); p.add(rbox(w * .3, .018, .012, { r: .006 }), m, { at: [x, y + h * .72, z + d / 2 + .003], tone: .35 }) }
const pots = (p, m, soil, prof, tone) => { p.add(lathe(prof), m, { tone }); const top = prof.at(-1)[1] > .02 ? prof.at(-1) : prof.at(-2); p.add(displace(lathe([[0, 0], [top[0] + .004, 0], [top[0] + .004, .012], [top[0] * .5, .02], [0, .022]], { seg: 24 }), (v) => .004 * noise(v.x * 40, v.y * 40, v.z * 40)), soil, { at: [0, top[1] - .012, 0] }) }

// ---------- sofas ----------
piece('SF-101', 'Low lounge sofa, plum', 'sofa', 890, '#7a4357', ['cosy', 'dark', 'lounge'], () => {
  const p = new Piece(1), f = p.mat('fabric', 'weave', '#7a4357', { main: true }), a = p.mat('accent', 'weave', '#c98f7a'), w = p.mat('base', 'wood', '#3a2a22')
  p.add(rbox(2.02, .06, .82), w, { at: [0, .03, 0] })
  p.add(cushion(2.2, .2, .96, { r: .045, crown: .004, pinch: .004, seed: 2, cell: .08 }), f, { at: [0, .155, 0] })
  p.both((s) => p.add(cushion(.23, .36, .97, { r: .085, crown: .012, seed: 5 + s, cell: .06 }), f, { at: [s * .985, .37, 0] }))
  p.add(cushion(1.76, .46, .25, { r: .09, crown: .01, seed: 9, cell: .08 }), f, { at: [0, .43, -.36] })
  p.both((s) => { const g = cushion(.862, .2, .74, { r: .06, crown: .03, seed: 11 + s }); p.add(g, f, { at: [s * .434, .345, .11] }); for (const q of [1, -1]) p.add(g.pipe(q, .0045), f, { at: [s * .434, .345, .11], tone: .82 })
    p.add(spin(cushion(.84, .36, .19, { r: .085, crown: .02, belly: .025, seed: 15 + s }), -.2), f, { at: [s * .432, .565, -.185], rot: [0, s * -.02, 0] }) })
  throwPillow(p, a, -.66, .435, .03, .4, { yaw: .42, lean: -.62, seed: 2 }); throwPillow(p, a, .68, .435, .03, .36, { yaw: -.45, lean: -.62, seed: 6, tone: '#f6e6d4' })
  return p })
piece('SF-102', 'Slim two-seater, oat', 'sofa', 540, '#d3c5ad', ['light', 'compact', 'natural'], () => {
  const p = new Piece(2), f = p.mat('fabric', 'weave', '#d3c5ad', { main: true }), w = p.mat('frame', 'wood', OAK), a = p.mat('accent', 'weave', '#6f8577')
  // open oak frame: rounded arm loops, rails, tapered legs
  p.both((s) => { const x = s * .795; p.add(sweep(curve([[x, .6, -.33], [x, .612, -.1], [x, .608, .16], [x, .585, .36]], 14), () => ell(.055, .026, 12, 3.2), { up: [0, 1, 0], round: .01 }), w); p.add(rod([x, .59, .3], [x, 0, .37], .017, .012), w); p.add(rod([x, .6, -.28], [x, 0, -.37], .018, .012), w); p.add(rbox(.024, .05, .62), w, { at: [x, .27, .005] }) })
  for (const z of [-.3, .31]) p.add(rbox(1.6, .055, .026), w, { at: [0, .27, z] })
  for (let i = 0; i < 9; i++) p.add(rbox(.024, .4, .014, { r: .005 }), w, { at: [-.68 + i * .17, .52, -.375], rot: [-.17, 0, 0] }); p.add(sweep(curve([[-.8, .7, -.41], [0, .7, -.425], [.8, .7, -.41]], 12), () => ell(.026, .055, 12, 3), { up: [0, 1, 0], round: .01 }), w)
  p.both((s) => { const g = cushion(.755, .15, .7, { r: .045, crown: .02, seed: 21 + s }); p.add(g, f, { at: [s * .38, .365, .02] }); for (const q of [1, -1]) p.add(g.pipe(q, .004), f, { at: [s * .38, .365, .02], tone: .84 })
    const b = cushion(.745, .4, .15, { r: .06, crown: .012, belly: .02, seed: 25 + s }); deform(b, (v) => { const k = Math.exp(-(hypot((abs(v.x) - .18), v.y - .02) ** 2) / .0016); if (v.z > 0) v.z -= .035 * k }); p.add(b, f, { at: [s * .38, .61, -.255], rot: [-.19, 0, 0] }); for (const q of [-1, 1]) p.add(lathe([[0, 0], [.012, 0], [.011, .005], [0, .007]], { seg: 10, r: .002 }), f, { at: [s * .38 + q * .18, .632, -.206], rot: [PI / 2 - .19, 0, 0], tone: .7 }) })
  throwPillow(p, a, -.5, .43, .01, .38, { yaw: .3, lean: -.5, seed: 4 })
  return p })
piece('SF-103', 'Three-seater, slate', 'sofa', 720, '#66757f', ['modern', 'social', 'lounge'], () => {
  const p = new Piece(3), f = p.mat('fabric', 'weave', '#66757f', { main: true }), w = p.mat('legs', 'walnut', WALNUT), a = p.mat('accent', 'weave', '#e8dfcf'), k = p.mat('throw', 'boucle', '#c9974a')
  p.add(cushion(2.0, .2, .86, { r: .03, crown: .003, pinch: .002, seed: 1, cell: .09 }), f, { at: [0, .22, 0] })
  for (const x of [-.92, .92]) for (const z of [-.36, .36]) p.add(rod([x, .13, z], [x * 1.012, 0, z * 1.04], .026, .016), w)
  p.both((s) => { const g = cushion(.17, .46, .9, { r: .06, crown: .01, seed: 30 + s, cell: .06 }); p.add(g, f, { at: [s * .94, .36, 0] }) })
  p.add(cushion(1.72, .56, .19, { r: .07, crown: .01, seed: 33, cell: .09 }), f, { at: [0, .47, -.35] })
  for (const i of [-1, 0, 1]) { const g = cushion(.565, .17, .7, { r: .05, crown: .026, seed: 36 + i }); p.add(g, f, { at: [i * .568, .4, .08] }); for (const q of [1, -1]) p.add(g.pipe(q, .0045), f, { at: [i * .568, .4, .08], tone: .8 })
    const b = cushion(.56, .4, .17, { r: .065, crown: .022, belly: .03, seed: 41 + i * 3 }), o = { at: [i * .567, .625, -.195], rot: [-.22, 0, 0] }; p.add(b, f, o) }
  throwPillow(p, a, -.62, .48, .05, .38, { yaw: .3, lean: -.56, seed: 8 })
  const arm = { at: [.94, .36, 0], size: [.2, .5, .92], r: .06 }; const seat = { at: [.568, .4, .08], size: [.565, .23, .7], r: .05 }; p.add(drape(.36, 1.02, (u, v) => V(.94 + (v - .52) * 1.02, .64 - .1 * abs(v - .52), .1 + (.5 - u) * .36 + .03 * sin(v * 7)), [{ ...arm, size: [.19, .485, .92] }, seat], { cell: .03, th: .011, puff: .003, steps: 260, seed: 4, stiff: .12, grip: .9, pin: (u, v) => abs(v - .52) < .05 }), k)
  return p })
piece('SF-104', 'Channelled curved sofa, rust', 'sofa', 980, '#b0603a', ['warm', 'cosy', 'lounge'], () => {
  const p = new Piece(4), f = p.mat('fabric', 'weave', '#b0603a', { main: true, roughness: .85 }), w = p.mat('base', 'walnut', '#5a3a28')
  p.add(slab(rrect(1.86, .72, .3, 8, 6), .07, { r: .006 }), w)
  const seat = slab(rrect(1.8, .8, .3, 9, 14), .33, { edge: [[.03, 0], [.008, .06], [0, .15], [0, .4], [-.006, .62], [0, .8], [.012, .9], [.034, .97], [.07, 1]] }); p.add(displace(seat, (v, n) => .012 * smooth(.2, .33, v.y) * (1 - (v.x / .9) ** 4) * (1 - (v.z / .42) ** 4) + .003 * noise(v.x * 6, v.y * 6, v.z * 6)), f, { at: [0, .07, .06] })
  // one long padded back, wrapped round both ends and stitched into channels
  const n = 330, path = wrapPath(1.88, .76, .33, n, .3); let len = 0; path.forEach((q, i) => { if (i) len += q.distanceTo(path[i - 1]) }); const ch = 43
  p.add(sweep(path, (t) => { const e = smooth(0, .16, min(t, 1 - t)), h = .5 + .13 * e, g = abs(sin(PI * t * ch)) ** .55, k = 1 - .055 * (1 - g); return ell(.2 * k, h - .012 * (1 - g), 26, 3.1, 0, .08 + h / 2) }, { up: [0, 1, 0], round: .06 }), f)
  p.both((s) => throwPillow(p, f, s * .56, .4, -.12, .4, { yaw: -s * .3, lean: -.35, seed: 5 + s, tone: s > 0 ? '#ffd9b8' : .82 }))
  return p })

// ---------- armchairs ----------
piece('AC-201', 'Shell armchair, mustard', 'armchair', 260, '#cf9d38', ['warm', 'reading', 'modern'], () => {
  const p = new Piece(5), f = p.mat('fabric', 'weave', '#cf9d38', { main: true }), w = p.mat('legs', 'walnut', WALNUT)
  const path = wrapPath(.66, .62, .29, 90, .24)
  p.add(sweep(path, (t) => { const b = smooth(.12, .5, min(t, 1 - t) * 1.05), h = .24 + .29 * b, lean = .05 + .06 * b; return ell(.062, h, 22, 2.6, 0, 0).map(([x, y]) => { const k = (y + h / 2) / h; return [-x - lean * k * k * 1.1, .26 + y + h / 2] }) }, { up: [0, 1, 0], round: .028 }), f)
  p.add(slab(rrect(.6, .6, .24, 7, 4), .1, { edge: [[.09, 0], [.03, .3], [.004, .7], [0, 1]] }), f, { at: [0, .22, -.03], tone: .92 })
  const c = slab(rrect(.55, .58, .2, 8, 6), .13, { edge: [[.03, 0], [.01, .1], [0, .3], [-.004, .5], [0, .72], [.014, .88], [.04, .97], [.07, 1]] }); p.add(displace(c, (v) => .022 * smooth(.06, .13, v.y) * (1 - (v.x / .29) ** 2) * (1 - (v.z / .3) ** 2)), f, { at: [0, .31, .02] })
  p.add(tube(curve([...rrect(.555, .585, .2, 5, 2)].map(([x, z]) => [x, .407, z + .02]), 44, true), .0045, { closed: true, radial: 5 }), f, { tone: .8 })
  taperLegs(p, w, .3, .28, .27, { r0: .019, r1: .01, splay: .1 })
  return p })
piece('AC-202', 'Boucle swivel chair', 'armchair', 340, '#e9e2d5', ['light', 'cosy', 'reading'], () => {
  const p = new Piece(6), f = p.mat('fabric', 'boucle', '#e9e2d5', { main: true }), m = p.mat('base', 'metal', BRASS)
  p.add(lathe([[0, 0], [.27, 0], [.27, .014], [.05, .022], [.04, .07], [0, .07]], { seg: 44 }), m)
  p.add(lathe([[0, 0], [.3, 0], [.345, .05], [.35, .18], [.3, .2], [0, .2]], { seg: 60, r: .03 }), f, { at: [0, .06, 0] })
  const path = Array.from({ length: 64 }, (_, i) => { const a = -PI * .5 + (i / 63 - .5) * PI * 1.42; return V(.315 * cos(a), 0, .315 * sin(a)) })
  p.add(sweep(path, (t) => { const b = smooth(.05, .5, min(t, 1 - t)), h = .4 + .15 * b; return ell(.165, h, 30, 2.7, 0, .19 + h / 2) }, { up: [0, 1, 0], round: .075 }), f)
  const seat = [[0, 0], [.262, 0], [.284, .022], [.288, .075], [.276, .112], [.2, .134], [0, .142]]; p.add(lathe(seat, { seg: 60, r: .018 }), f, { at: [0, .272, .06] }); for (const [r, y] of [[.2815, .1], [.281, .016]]) p.add(tube(Array.from({ length: 60 }, (_, i) => [r * cos(i / 30 * PI), .272 + y, .06 + r * sin(i / 30 * PI)]), .0075, { closed: true, radial: 7 }), f, { tone: .8 })
  throwPillow(p, f, 0, .405, -.1, .36, { lean: -.3, t: .14, seed: 3, tone: .84, h: .28 })
  return p })
piece('AC-203', 'Leather club chair', 'armchair', 420, '#83502f', ['dark', 'cosy', 'lounge'], () => {
  const p = new Piece(7), f = p.mat('leather', 'leather', '#83502f', { main: true }), w = p.mat('legs', 'walnut', '#3d2a20')
  for (const x of [-.31, .31]) for (const z of [-.32, .32]) p.add(rod([x, .1, z], [x, 0, z], .024, .017), w)
  p.add(cushion(.76, .2, .78, { r: .03, crown: .002, pinch: .002, crease: .001, seed: 1, cell: .08 }), f, { at: [0, .19, 0] })
  p.both((s) => { const a = cushion(.11, .43, .81, { r: .052, crown: .004, belly: .004, pinch: .003, crease: .0012, seed: 50 + s, cell: .05, seg: 5 }); p.add(a, f, { at: [s * .345, .355, 0] }) })
  p.add(cushion(.6, .56, .19, { r: .08, crown: .012, crease: .0015, seed: 55 }), f, { at: [0, .51, -.315], rot: [-.1, 0, 0] })
  const g = cushion(.57, .17, .62, { r: .055, crown: .032, crease: .0024, seed: 58, cell: .03 }); p.add(g, f, { at: [0, .36, .1] }); for (const q of [1, -1]) p.add(g.pipe(q, .0045), f, { at: [0, .36, .1], tone: .72 })
  const b = cushion(.55, .36, .14, { r: .06, crown: .016, belly: .03, crease: .0022, seed: 61, cell: .03 }); p.add(b, f, { at: [0, .59, -.185], rot: [-.2, 0, 0] })
  return p })

// ---------- chairs ----------
piece('CH-301', 'Oak dining chair', 'chair', 85, '#c79a68', ['natural', 'dining', 'light'], () => {
  const p = new Piece(8), w = p.mat('frame', 'wood', OAK, { main: true }), f = p.mat('seat', 'weave', '#ece3d2')
  p.both((s) => { p.add(rod([s * .185, .43, .185], [s * .2, 0, .21], .017, .011), w); p.add(sweep(curve([[s * .19, 0, -.235], [s * .178, .22, -.2], [s * .175, .44, -.18], [s * .185, .62, -.2], [s * .197, .725, -.222]], 20), (t) => { const r = .024 + .012 * sin(PI * min(1, t * 1.15)); return ell(r, r, 12) }, { round: .006 }), w); p.add(rod([s * .185, .27, .19], [s * .178, .27, -.19], .009), w) })
  p.add(rbox(.36, .05, .02), w, { at: [0, .405, .185] }); p.add(rbox(.34, .05, .02), w, { at: [0, .405, -.175] }); p.both((s) => p.add(rbox(.02, .05, .35), w, { at: [s * .18, .405, .005] }))
  p.add(displace(slab(rrect(.43, .41, .07, 6, 6), .045, { edge: [[.02, 0], [.004, .15], [0, .4], [.004, .72], [.02, .95], [.05, 1]] }), (v) => .012 * smooth(.02, .045, v.y) * (1 - (v.x / .22) ** 2) * (1 - (v.z / .21) ** 2)), f, { at: [0, .425, .01] })
  p.add(sweep(curve([[-.225, .73, -.19], [-.12, .74, -.262], [0, .742, -.282], [.12, .74, -.262], [.225, .73, -.19]], 28), (t) => { const h = .06 + .055 * sin(PI * t); return ell(.022, h, 14, 3) }, { up: [0, 1, 0], round: .011 }), w)
  return p })
piece('CH-302', 'Black metal chair', 'chair', 65, '#34363a', ['modern', 'dining', 'dark'], () => {
  const p = new Piece(9), m = p.mat('frame', 'metal', '#34363a', { main: true }), r = .0105
  p.both((s) => { p.add(tube(curve([[s * .2, 0, .23], [s * .19, .25, .205], [s * .185, .42, .19], [s * .183, .443, .16], [s * .18, .445, 0], [s * .178, .445, -.12]], 26), r, { radial: 10 }), m); p.add(tube(curve([[s * .2, 0, -.245], [s * .185, .3, -.19], [s * .178, .46, -.165], [s * .172, .64, -.19], [s * .165, .775, -.225], [s * .13, .8, -.235], [0, .802, -.238]], 34), r, { radial: 10 }), m); p.add(rod([s * .193, .24, .205], [s * .188, .24, -.205], .006), m) })
  p.add(rod([-.19, .24, -.2], [.19, .24, -.2], .006), m)
  p.add(deform(slab(rrect(.42, .41, .09, 7, 6), .014, { r: .006 }), (v) => { const q = (v.x / .21) ** 2 + (v.z / .2) ** 2; v.y -= .016 * (1 - min(1, q)); if (v.z > .1) v.y -= .5 * (v.z - .1) ** 2 * 2 }), m, { at: [0, .458, .005] })
  p.add(sweep(curve([[-.17, .665, -.2], [-.09, .67, -.232], [0, .672, -.243], [.09, .67, -.232], [.17, .665, -.2]], 22), () => ell(.012, .13, 16, 4), { up: [0, 1, 0], round: .006 }), m)
  return p })
piece('CH-303', 'Desk chair, grey', 'chair', 180, '#7f868c', ['work', 'modern'], () => {
  const p = new Piece(10), f = p.mat('fabric', 'weave', '#7f868c', { main: true }), m = p.mat('frame', 'metal', '#35373b')
  for (let i = 0; i < 5; i++) { const a = i / 5 * 2 * PI + PI / 2, c = cos(a), s = sin(a); p.add(sweep(curve([[.02 * c, .105, .02 * s], [.14 * c, .1, .14 * s], [.27 * c, .072, .27 * s]], 8), (t) => ell(.046 - .018 * t, .034 - .012 * t, 10, 3), { up: [0, 1, 0], round: .008 }), m); p.both((q) => p.add(spin(lathe([[0, -.009], [.022, -.009], [.027, -.004], [.027, .004], [.022, .009], [0, .009]], { seg: 16, r: .003 }), 0, 0, PI / 2), m, { at: [.27 * c - q * .013 * s, .027, .27 * s + q * .013 * c], rot: [0, -a + PI / 2, 0], tone: .55 })); p.add(rod([.27 * c, .03, .27 * s], [.27 * c, .07, .27 * s], .008), m) }
  p.add(lathe([[0, .08], [.035, .08], [.035, .19], [.026, .2], [.02, .2], [.02, .39], [.05, .4], [0, .41]], { seg: 20 }), m); p.add(rbox(.2, .03, .26, { r: .01 }), m, { at: [0, .405, 0] })
  const g = displace(slab(rrect(.5, .48, .14, 8, 6), .075, { edge: [[.04, 0], [.01, .1], [0, .35], [0, .6], [.01, .85], [.04, 1]] }), (v) => .012 * smooth(.04, .075, v.y) * (1 - (v.x / .25) ** 2)); deform(g, (v) => { if (v.z > .12) v.y -= 1.6 * (v.z - .12) ** 2; v.y += .25 * v.x * v.x }); p.add(g, f, { at: [0, .418, .03] })
  const b = cushion(.46, .46, .06, { r: .028, crown: 0, belly: .006, pinch: .05, crease: .002, seed: 70, cell: .04 }); deform(b, (v) => { v.z += 1.0 * v.x * v.x - .1 * (v.y + .05) ** 2 + .03 * Math.exp(-((v.y + .1) ** 2) / .01) }); p.add(b, f, { at: [0, .73, -.245], rot: [-.09, 0, 0] })
  p.add(sweep(curve([[0, .4, -.1], [0, .4, -.24], [0, .45, -.295], [0, .72, -.292]], 18), () => ell(.055, .016, 10, 3), { round: .006 }), m)
  p.both((s) => { p.add(tube(curve([[s * .1, .405, 0], [s * .25, .405, 0], [s * .285, .44, 0], [s * .288, .62, 0]], 18), .011), m); p.add(rbox(.07, .026, .25, { r: .012, seg: 3 }), m, { at: [s * .285, .632, .01], tone: .8 }) })
  return p })

// ---------- coffee tables ----------
piece('CT-401', 'Pebble coffee table, walnut', 'coffee table', 210, '#7a5138', ['dark', 'warm', 'lounge'], () => {
  const p = new Piece(11), w = p.mat('wood', 'walnut', WALNUT, { main: true })
  const o = superell(1.06, .62, 2.35, 64).map(([x, z]) => [x * (1 + .06 * z), z * (1 + .16 * x)])
  p.add(slab(o, .036, { edge: [[.05, 0], [.03, .12], [.012, .35], [0, .68], [.001, .86], [.006, 1]] }), w, { at: [0, .345, 0] })
  for (const [x, z] of [[-.33, .14], [-.3, -.17], [.34, 0]]) p.add(sweep(curve([[x * .86, .35, z * .8], [x, .18, z], [x * 1.12, 0, z * 1.12]], 8), (t) => ell(.075 - .032 * t, .05 - .02 * t, 14, 2.4), { round: .006 }), w)
  return p })
piece('CT-402', 'Small oak coffee table', 'coffee table', 130, '#c79a68', ['light', 'compact', 'natural'], () => {
  const p = new Piece(12), w = p.mat('wood', 'wood', OAK, { main: true }), b = p.mat('objects', 'paint', '#ffffff')
  p.add(slab(rrect(.8, .5, .06), .024, { r: .008 }), w, { at: [0, .376, 0] }); p.add(slab(rrect(.7, .4, .04), .016, { r: .005 }), w, { at: [0, .15, 0] })
  p.both((s) => { for (const z of [-1, 1]) p.add(rod([s * .345, .378, z * .195], [s * .365, 0, z * .215], .018, .012), w); p.add(rbox(.018, .04, .36), w, { at: [s * .345, .352, 0] }) }); for (const z of [-1, 1]) p.add(rbox(.66, .04, .018), w, { at: [0, .352, z * .195] })
  const y = stack(p, b, -.16, .166, .02, 3, 4); vase(p, b, .18, .166, 0, .9, '#e7ddcb', 2)
  return p })
piece('CT-403', 'Glass and steel coffee table', 'coffee table', 190, '#9fb2b8', ['modern', 'light'], () => {
  const p = new Piece(13), m = p.mat('frame', 'metal', '#3a3d41'), g = p.mat('glass', 'glass', '#bcd6d6', { main: true }), s2 = p.mat('shelf', 'wood', '#4a3a30')
  const ring = (y, w, d) => p.add(tube(curve(rrect(w, d, .05, 5, 5).map(([x, z]) => [x, y, z]), 72, true), .009, { closed: true, radial: 8 }), m)
  ring(.342, .98, .53); ring(.12, .98, .53); for (const x of [-1, 1]) for (const z of [-1, 1]) p.add(rod([x * .474, 0, z * .249], [x * .474, .345, z * .249], .009), m)
  p.add(slab(rrect(1, .55, .06), .01, { r: .003 }), g, { at: [0, .35, 0] }); p.add(slab(rrect(.965, .515, .045), .014, { r: .004 }), s2, { at: [0, .122, 0] })
  return p })

// ---------- dining tables ----------
piece('DT-501', 'Oak table for four', 'dining table', 380, '#c79a68', ['natural', 'dining', 'social'], () => {
  const p = new Piece(14), w = p.mat('wood', 'wood', OAK, { main: true })
  p.add(slab(rrect(1.3, .8, .09, 8, 8), .03, { edge: [[.028, 0], [.016, .22], [.003, .62], [0, .8], [.004, 1]] }), w, { at: [0, .71, 0], grain: 0 })
  taperLegs(p, w, 1.06, .56, .712, { r0: .03, r1: .015, splay: .045 }); for (const z of [-1, 1]) p.add(rbox(1.04, .06, .022), w, { at: [0, .68, z * .28] }); p.both((s) => p.add(rbox(.022, .06, .55), w, { at: [s * .53, .68, 0] }))
  return p })
piece('DT-502', 'Table for six, walnut', 'dining table', 620, '#7a5138', ['dark', 'dining', 'social'], () => {
  const p = new Piece(15), w = p.mat('wood', 'walnut', WALNUT, { main: true })
  p.add(slab(superell(1.8, .92, 4.2, 80), .036, { edge: [[.05, 0], [.028, .2], [.006, .62], [0, .82], [.005, 1]] }), w, { at: [0, .714, 0], grain: 0 })
  p.both((s) => { p.both((z) => p.add(sweep(curve([[s * .52, .715, z * .13], [s * .55, .36, z * .19], [s * .6, 0, z * .33]], 10), (t) => ell(.06 - .014 * t, .05 - .014 * t, 14, 2.6), { round: .006 }), w)); p.add(rbox(.07, .03, .5, { r: .01 }), w, { at: [s * .525, .7, 0] }) }); p.add(sweep(curve([[-.55, .34, 0], [0, .37, 0], [.55, .34, 0]], 12), () => ell(.03, .055, 12, 3), { up: [0, 1, 0], round: .01 }), w); p.both((s) => p.add(rbox(.045, .05, .4, { r: .012 }), w, { at: [s * .55, .34, 0] }))
  return p })
piece('DT-503', 'Cafe table for two', 'dining table', 160, '#ece8e0', ['compact', 'light', 'dining'], () => {
  const p = new Piece(16), t = p.mat('top', 'gloss', '#ece8e0', { main: true }), m = p.mat('base', 'metal', '#34363a')
  p.add(lathe([[0, 0], [.33, 0], [.365, .01], [.375, .022], [.37, .03], [0, .03]], { seg: 64, r: .006 }), t, { at: [0, .71, 0] })
  p.add(lathe([[0, 0], [.235, 0], [.235, .01], [.16, .022, .05], [.034, .05, .04], [.021, .16, .05], [.019, .5, .05], [.03, .66, .03], [.13, .7], [.13, .71], [0, .71]], { seg: 44 }), m)
  return p })

// ---------- desks ----------
piece('DK-601', 'Compact desk, ash', 'desk', 220, '#dcc7a4', ['work', 'compact', 'light'], () => {
  const p = new Piece(17), w = p.mat('wood', 'ash', ASH, { main: true }), m = p.mat('trim', 'metal', BRASS)
  p.add(slab(rrect(1.1, .55, .035), .022, { r: .007 }), w, { at: [0, .718, 0], grain: 0 }); p.add(rbox(1.0, .11, .47), w, { at: [0, .665, -.005], tone: .96, grain: 0 }); p.both((s) => { p.add(rbox(.488, .088, .014, { r: .004 }), w, { at: [s * .249, .665, .234], grain: 0 }); p.add(lathe([[0, 0], [.006, 0], [.007, .012], [.013, .02], [.009, .026], [0, .027]], { seg: 14, r: .002 }), m, { at: [s * .249, .665, .24], rot: [PI / 2, 0, 0] }) })
  taperLegs(p, w, .9, .38, .615, { r0: .021, r1: .012, splay: .055 })
  return p })
piece('DK-602', 'Wide desk, black and oak', 'desk', 390, '#c79a68', ['work', 'modern'], () => {
  const p = new Piece(18), w = p.mat('wood', 'wood', OAK, { main: true }), m = p.mat('frame', 'metal', '#2f3135')
  p.add(slab(rrect(1.5, .7, .03), .028, { r: .006 }), w, { at: [0, .712, 0], grain: 0 })
  const t = .032; for (const z of [-1, 1]) { p.add(rbox(t, .712, t, { r: .003 }), m, { at: [-.7, .356, z * .3] }) } p.add(rbox(t, t, .57, { r: .003 }), m, { at: [-.7, .016, 0] }); p.add(rbox(t, t, .57, { r: .003 }), m, { at: [-.7, .694, 0] }); p.add(rbox(1.0, .035, .02, { r: .003 }), m, { at: [-.2, .69, -.28] })
  p.add(rbox(.42, .66, .6, { r: .005 }), m, { at: [.5, .382, 0] }); p.add(rbox(.38, .055, .54, { r: .002 }), m, { at: [.5, .0275, 0], tone: .5 }); [[.6, .19], [.4, .19], [.17, .25]].forEach(([y, h]) => { p.add(rbox(.408, h, .018, { r: .004 }), w, { at: [.5, y + .005, .305], grain: 0 }); p.add(rbox(.13, .012, .014, { r: .004 }), m, { at: [.5, y + h / 2 - .025, .318] }) })
  return p })

// ---------- shelves ----------
piece('SH-701', 'Tall open shelf, oak', 'shelf', 240, '#c79a68', ['natural', 'light', 'reading'], () => {
  const p = new Piece(19), w = p.mat('wood', 'wood', OAK, { main: true }), b = p.mat('objects', 'paint', '#ffffff'), g = p.mat('leaf', 'leaf', '#6d8f5e')
  const ys = [.1, .47, .84, 1.21, 1.58]; p.both((s) => { for (const z of [-1, 1]) p.add(rod([s * .38, 0, z * .135], [s * .38, 1.9, z * .135], .014, .014), w); for (const y of [...ys, 1.86]) p.add(rod([s * .38, y - .012, -.13], [s * .38, y - .012, .13], .009), w) })
  for (const y of ys) p.add(slab(rrect(.79, .3, .015), .02, { r: .005 }), w, { at: [0, y, 0], grain: 0 }); for (const y of ys.slice(1)) p.add(rod([-.38, y + .06, -.135], [.38, y + .06, -.135], .006), w)
  const t = ys.map((y) => y + .02)
  p.both((s) => basket(p, b, s * .175, t[0], .0, .32, .24, .26, '#cdb48a')); books(p, b, -.35, .08, t[1], 0, .28, .23, 3); vase(p, b, .24, t[1], .02, 1, '#c98463', 0)
  stack(p, b, -.2, t[2], .01, 4, 8); vase(p, b, -.2, t[2] + .12, .01, .55, '#f3ede1', 2); books(p, b, .06, .35, t[2], 0, .26, .22, 11, { lean: false })
  books(p, b, -.35, -.02, t[3], 0, .27, .22, 19); vase(p, b, .2, t[3], 0, 1.15, '#47656b', 1); vase(p, b, .06 + .02, t[3], .04, .6, '#efe6d6', 0)
  vase(p, b, -.19, t[4], 0, .9, '#efe9dd', 1); const R = rng(5); for (let i = 0; i < 26; i++) { const a = R() * 2 * PI, l = .09 + R() * .06; p.add(leaf(l, .045, { droop: .5 + R() * .5, n: 4 }), g, { at: [-.19 + .03 * cos(a), t[4] + .16 + R() * .06, .03 * sin(a)], rot: [-.9 + R() * .9, a, 0], tone: .8 + R() * .2 }) }
  stack(p, b, .17, t[4], 0, 3, 14)
  return p })
piece('SH-702', 'Wide bookcase, black', 'shelf', 360, '#3a3a3f', ['dark', 'modern', 'reading'], () => {
  const p = new Piece(20), w = p.mat('case', 'wood', '#3a3a3f', { main: true, roughness: .62 }), b = p.mat('objects', 'paint', '#ffffff'), T = .022, W = 1.2, H = 1.85, D = .34
  p.both((s) => p.add(rbox(T, H, D, { r: .003 }), w, { at: [s * (W - T) / 2, H / 2, 0] })); framedBack(p, w, W - 2 * T + .004, H - .006, H / 2, -D / 2 + .001, .92)
  const ys = [.06, .42, .78, 1.12, 1.46, H - T]; ys.forEach((y) => p.add(rbox(W - 2 * T + .002, T, D - .034, { r: .003 }), w, { at: [0, y + T / 2, .011], grain: 0 })); p.add(rbox(W - 2 * T, .06, .016, { r: .002 }), w, { at: [0, .03, D / 2 - .03] })
  const div = [[-.18], [.2], [-.2, .22], [.05], [-.24]]; const cells = []; for (let i = 0; i < 5; i++) { const y0 = ys[i] + T, h = ys[i + 1] - y0, xs = [-W / 2 + T, ...div[i], W / 2 - T]; div[i].forEach((x) => p.add(rbox(T * .8, h + .002, D - .042, { r: .002 }), w, { at: [x, y0 + h / 2, .011] })); for (let k = 0; k < xs.length - 1; k++) cells.push([xs[k] + .012, xs[k + 1] - .012, y0, h]) }
  const put = { b: ([a, c, y, h], s) => books(p, b, a, a + (c - a) * .74, y, .02, h * .92, .24, s), f: ([a, c, y, h], s) => books(p, b, a, c, y, .02, h * .92, .24, s, { lean: false }), k: ([a, c, y, h], t) => basket(p, b, (a + c) / 2, y, .0, (c - a) * .94, h * .72, .28, t), s: ([a, c, y], s) => { const yy = stack(p, b, (a + c) / 2, y, .02, 4, s); vase(p, b, (a + c) / 2, yy, .02, .5, '#e9dcc4', 2) }, v: ([a, c, y], t, kind, k) => vase(p, b, (a + c) / 2, y, 0, k, t, kind) }
  put.k(cells[0], '#8e9d95'); put.f(cells[1], 5); put.b(cells[2], 21); put.k(cells[3], '#c9b48f'); put.v(cells[4], '#d98a5c', 0, 1.1); put.b(cells[5], 32); put.s(cells[6], 9); put.f(cells[7], 44); put.v(cells[8], '#f1e9db', 1, 1.2); put.s(cells[9], 23); put.b(cells[10], 55)
  return p })

// ---------- sideboards ----------
piece('SB-801', 'Low media unit, walnut', 'sideboard', 330, '#7a5138', ['dark', 'lounge', 'warm'], () => {
  const p = new Piece(21), w = p.mat('wood', 'walnut', WALNUT, { main: true }), m = p.mat('legs', 'metal', '#2f3034'), W = 1.6, D = .42
  p.add(rbox(W, .022, D, { r: .005 }), w, { at: [0, .469, 0], grain: 0 }); p.add(rbox(W, .022, D, { r: .005 }), w, { at: [0, .151, 0], grain: 0 }); p.both((s) => p.add(rbox(.022, .3, D, { r: .004 }), w, { at: [s * (W - .022) / 2, .31, 0], grain: 2 })); framedBack(p, w, W - .042, .298, .31, -D / 2 + .002); p.both((s) => p.add(rbox(.02, .3, D - .05), w, { at: [s * .265, .31, .008] }))
  // slatted sliding fronts either side of an open bay
  p.both((s) => { p.add(rbox(.5, .29, .01), w, { at: [s * .53, .31, D / 2 - .035], tone: .45 }); for (let i = 0; i < 21; i++) p.add(rbox(.015, .292, .016, { r: .004, seg: 1, cell: .15 }), w, { at: [s * .53 + (i - 10) * .0242, .31, D / 2 - .022], grain: 1, tone: .9 + .1 * ((i * 7) % 5) / 4 }) }); p.add(rbox(.51, .016, D - .06), w, { at: [0, .315, -.01], grain: 0 })
  p.both((s) => { for (const z of [-1, 1]) p.add(rod([s * .66, .142, z * .15], [s * .7, 0, z * .17], .011, .008), m) }); p.add(rbox(.34, .05, .22, { r: .008 }), m, { at: [0, .35, .02], tone: .7 })
  return p })
piece('SB-802', 'White sideboard', 'sideboard', 280, '#f1ede6', ['light', 'modern', 'dining'], () => {
  const p = new Piece(22), c = p.mat('case', 'paint', '#f1ede6', { main: true }), w = p.mat('wood', 'wood', OAK), m = p.mat('trim', 'metal', BRASS), W = 1.4, D = .4
  p.add(slab(rrect(W, D, .02), .022, { r: .006 }), w, { at: [0, .728, 0], grain: 0 }); p.add(rbox(W - .02, .55, D - .045, { r: .004 }), c, { at: [0, .455, .002], tone: .93 }); framedBack(p, c, W - .02, .55, .455, -D / 2 + .004, .97); for (let i = 0; i < 4; i++) { const x = (i - 1.5) * .342; p.add(rbox(.336, .532, .018, { r: .004 }), c, { at: [x, .455, D / 2 - .014] }); p.add(rbox(.25, .446, .012, { r: .005 }), c, { at: [x, .455, D / 2 - .004] }); p.add(rod([x + (i % 2 ? -1 : 1) * .148, .43, D / 2 + .008], [x + (i % 2 ? -1 : 1) * .148, .52, D / 2 + .008], .0045), m) }
  p.both((s) => { for (const z of [-1, 1]) p.add(rod([s * .6, .185, z * .13], [s * .635, 0, z * .15], .018, .011), w) }); p.add(rbox(1.24, .03, .28), w, { at: [0, .172, 0], grain: 0 })
  return p })

// ---------- beds ----------
// Evens out a hanging hem: walks round the bed from one side, over the foot corner, to the middle of the foot, finds how low the
// cloth reaches at each step, and stretches the drop so it ends at `to`. Corners included, which gravity alone leaves in a point.
function evenHem(g, hw, front, top, to, seed) {
  const R = .3, w = hw - .12, f = front - .12, step = .095, off = 40, key = (x, z) => (z < f ? z - f : abs(x) < w ? R * PI / 2 + w - abs(x) : R * Math.atan2(z - f, abs(x) - w)), low = [new Map(), new Map()], a = g.attributes.position
  const each = (fn) => { for (let i = 0; i < a.count; i++) { const x = a.getX(i), y = a.getY(i), z = a.getZ(i); if (y < top - .05 && (abs(x) > w || z > f)) fn(i, y, x < 0 ? 0 : 1, key(x, z) / step + off) } }
  each((i, y, s, k) => { k = Math.round(k); low[s].set(k, min(low[s].get(k) ?? 9, y)) })
  const runs = low.map((m) => { const ks = [...m.keys()], lo = min(...ks), hi = max(...ks); let v = Array.from({ length: hi - lo + 1 }, (_, i) => m.get(lo + i)); v = v.map((q, i) => q ?? v.slice(0, i).reverse().find((t) => t != null)); return [lo, v.map((q, i) => (v[max(0, i - 1)] + 2 * q + v[min(v.length - 1, i + 1)]) / 4)] })
  each((i, y, s, k) => { const [lo, v] = runs[s], t = clamp(k - lo, 0, v.length - 1), j = min(Math.floor(t), v.length - 2), h = v[j] + (v[j + 1] - v[j]) * (t - j), end = to + .004 * noise(k * .4, seed, s); a.setY(i, top - .05 - (top - .05 - y) * (top - .05 - end) / (top - .05 - h)) })
}
export const bedding = (p, { w, l, y, z = 0, duvet, sheet, thr, seed = 1, fold = .34, pillows, throwAt = .5, throwL = .5, over = .27, quilt = 0, block }) => {
  // y = mattress top. Mattress, then a duvet that really falls over the edges, a turned-back cuff and a throw.
  const mat = { at: [0, y - .11, z], size: [w, .22, l], r: .05 }; p.add(cushion(w, .22, l, { r: .05, crown: .006, pinch: .004, crease: .002, seed, cell: .12 }), sheet, { at: mat.at })
  // Cloth hangs from one block as wide as the frame, so nothing pokes through it.
  const [bw, bz] = block, back = z - l / 2 + .52, front = bz, len = front - back + over, solid = (g, top) => { const f = front + g, r = z - l / 2 - .2; return { at: [0, (y + top) / 2 + .04, (f + r) / 2], size: [bw + 2 * g, y + top - .08, f - r], r: .055 } }
  // Foot corners are cut so the cloth is a little shorter there than along the hems: it turns the corner in one round fold.
  const W0 = bw + 2 * over, reach = (q) => { if (q <= 0) return over; let a = 0, b = over; for (let i = 0; i < 24; i++) { const m = (a + b) / 2, f = Math.atan2(q, m); hypot(m, q) < over * (1 - .06 * Math.sin(2 * f) ** 2) ? (a = m) : (b = m) } return a }
  // Gravity leaves a pinched point at a foot corner. There each bit of cloth goes where its place in the flat sheet puts it instead:
  // the same way round the corner, and as far down as it was out from the edge.
  const corner = (x0, z0, p) => { const ax = abs(x0), dx = ax - bw / 2, dz = z0 - front, cx = dx + .1, cz = dz + .1; if (cx <= 0 || cz <= 0) return
    const d = dx > 0 && dz > 0 ? hypot(dx, dz) : max(dx, dz), a = Math.atan2(cz, cx), s2 = sin(2 * a), k = smooth(0, .55, s2) * smooth(-.07, -.01, d); if (!k) return
    const e = max(0, d + .06), f = min(e / .06, PI / 2), t = clamp(d / over, 0, 1), R = .06 + .02 * s2 + .06 * sin(f) + s2 * t * (.03 + .012 * sin(a * 7 + seed)), Y = y + .03, to = [Math.sign(x0) * (bw / 2 - .1 + R * cos(a)), f < PI / 2 ? Y - .06 * (1 - cos(f)) : Y - .06 - (Y - .14) * (e - .06 * PI / 2) / (over - .034), front - .1 + R * sin(a)]
    for (let c = 0; c < 3; c++) p[c] += (to[c] - p[c]) * k }
  const D = drape(W0, len, (u, v) => V((u - .5) * (bw + 2 * reach(back + v * len - front)), y + .05 + .008 * sin(u * 30), back + v * len), [solid(0, 0)], { cell: .042, th: .03, puff: .014, seed, quilt, stiff: .2, steps: 260, pin: (u, v) => v < .03 && abs(u - .5) < .38, floor: .02, grip: .3, tuck: [bw / 2 + .035, front + .035], shaped: true, after: corner }); for (let i = 0; i < 3; i++) evenHem(D, bw / 2, front, y, .062, seed); p.add(D, duvet)
  const on = { top: (x, zz) => (abs(x) < bw / 2 - .05 && zz < front - .06 ? D.top(x, zz) : null) }, cuffW = bw + 2 * min(over, .25) - .03
  p.add(drape(cuffW, fold, (u, v) => V((u - .5) * cuffW, y + .08, back - .015 + v * fold), [solid(.036, .034)], { tuck: [bw / 2 + .06, 9], cell: .042, th: .018, puff: .005, seed: seed + 3, stiff: .2, steps: 220, on, grip: .3, pin: (u, v) => abs(u - .5) < .3 }), sheet)
  if (thr) p.add(drape(cuffW, throwL, (u, v) => V((u - .5) * cuffW, y + .085, front - throwAt - throwL / 2 + v * throwL + .05 * (u - .5)), [solid(.052, .034)], { tuck: [bw / 2 + .078, 9], cell: .036, th: .012, puff: .003, seed: seed + 8, stiff: .12, steps: 220, on, grip: .3, pin: (u, v) => abs(u - .5) < .3 }), thr)
  for (const [m, x, yy, zz, s, h, t, lean, yaw, sd, tone, cord] of pillows) throwPillow(p, m, x, y + yy, z - l / 2 + zz, s, { h, t, lean, yaw, seed: sd, tone, cord }) }
piece('BD-901', 'Upholstered queen bed', 'bed', 780, '#a79aa0', ['cosy', 'modern'], () => {
  const p = new Piece(23), f = p.mat('fabric', 'weave', '#a79aa0', { main: true }), s = p.mat('linen', 'weave', LINEN), d = p.mat('duvet', 'weave', '#dcd3cb'), t = p.mat('throw', 'boucle', '#7a4357'), w = p.mat('legs', 'walnut', '#4a3327')
  p.add(cushion(1.62, .24, 2.0, { r: .04, crown: .003, pinch: .002, seed: 2, cell: .1 }), f, { at: [0, .22, .05] }); p.both((q) => { for (const z of [-.8, .9]) p.add(rod([q * .7, .11, z], [q * .7, 0, z], .026, .019), w) })
  for (let i = 0; i < 7; i++) p.add(cushion(.236, .96, .115, { r: .05, crown: .006, belly: .012, pinch: .003, crease: .003, seed: 80 + i, cell: .07 }), f, { at: [(i - 3) * .2305, .57, -.99] })
  bedding(p, { w: 1.54, l: 1.94, y: .5, z: .07, block: [1.63, 1.06], over: .43, duvet: d, sheet: s, thr: t, seed: 1, pillows: [[s, -.38, 0, .19, .66, .44, .17, -.42, .03, 1, .97], [s, .38, 0, .19, .66, .44, .17, -.42, -.04, 2, .97], [f, -.33, .0, .37, .56, .38, .16, -.5, .08, 3, 1, .004], [f, .35, 0, .37, .56, .38, .16, -.5, -.06, 4, 1, .004]] })
  return p })
piece('BD-902', 'Oak platform bed, full', 'bed', 520, '#c79a68', ['natural', 'light', 'compact'], () => {
  const p = new Piece(24), w = p.mat('wood', 'wood', OAK, { main: true }), s = p.mat('linen', 'weave', LINEN), d = p.mat('duvet', 'weave', '#a9bcae'), t = p.mat('throw', 'boucle', '#d8c39a')
  p.both((q) => { p.add(rbox(.03, .13, 1.94, { r: .008 }), w, { at: [q * .7, .255, .02] }); p.add(rod([q * .66, .2, .9], [q * .68, 0, .93], .026, .017), w); p.add(sweep(curve([[q * .68, 0, -.95], [q * .68, .4, -.945], [q * .68, .84, -.985]], 14), (k) => { const r = .046 - .012 * k; return ell(r, r, 12) }, { round: .008 }), w) }); p.add(rbox(1.4, .13, .03, { r: .008 }), w, { at: [0, .255, .985] }); p.add(rbox(1.36, .03, 1.9), w, { at: [0, .24, .02], tone: .8 })
  p.add(sweep(curve([[-.68, .8, -.98], [0, .81, -.995], [.68, .8, -.98]], 18), () => ell(.03, .075, 14, 3), { up: [0, 1, 0], round: .01 }), w); p.add(rbox(1.34, .05, .024), w, { at: [0, .4, -.948] }); for (let i = 0; i < 15; i++) p.add(rod([-.62 + i * .0886, .41, -.948], [-.62 + i * .0886, .79, -.985], .0085, .0085, { radial: 8, n: 3 }), w)
  bedding(p, { w: 1.34, l: 1.88, y: .46, z: .03, block: [1.44, 1.005], duvet: d, sheet: s, thr: t, seed: 5, over: .4, pillows: [[s, -.33, 0, .19, .6, .42, .16, -.4, .05, 5, 1], [s, .33, 0, .2, .6, .42, .16, -.44, -.03, 6, 1], [d, 0, .0, .36, .46, .34, .15, -.5, .05, 9, 1, .004]] })
  return p })
piece('BD-903', 'Curved linen bed, king', 'bed', 960, '#c8b79f', ['light', 'cosy', 'natural'], () => {
  const p = new Piece(25), f = p.mat('fabric', 'boucle', '#c8b79f', { main: true }), s = p.mat('linen', 'weave', '#f4efe6'), d = p.mat('duvet', 'weave', '#f0e9dc'), t = p.mat('throw', 'weave', '#b0603a'), w = p.mat('base', 'walnut', '#4a3327')
  p.add(slab(rrect(1.6, 1.8, .1), .07), w, { at: [0, 0, .06] })
  p.add(displace(slab(rrect(1.84, 2.06, .2, 8, 8), .25, { edge: [[.03, 0], [.006, .1], [0, .3], [0, .7], [.008, .9], [.03, 1]] }), (v) => .003 * noise(v.x * 6, v.y * 6, v.z * 6)), f, { at: [0, .07, .04] })
  p.add(displace(sweep(curve([[-1.0, 0, -.55], [-.99, 0, -.78], [-.88, 0, -.95], [-.6, 0, -1.03], [0, 0, -1.05], [.6, 0, -1.03], [.88, 0, -.95], [.99, 0, -.78], [1.0, 0, -.55]], 90), (k) => { const b = smooth(0, .34, min(k, 1 - k)), h = .42 + .5 * b; return ell(.13, h, 24, 3, 0, .07 + h / 2) }, { up: [0, 1, 0], round: .06 }), (v) => .003 * noise(v.x * 7, v.y * 7, v.z * 7)), f)
  bedding(p, { w: 1.74, l: 1.94, y: .47, z: .08, block: [1.86, 1.08], duvet: d, sheet: s, thr: t, seed: 9, over: .41, throwL: .62, throwAt: .42, quilt: .16, pillows: [[s, -.44, 0, .18, .72, .46, .18, -.4, .04, 11, 1], [s, .44, 0, .18, .72, .46, .18, -.4, -.05, 12, 1], [f, -.36, 0, .37, .5, .46, .17, -.46, .12, 13, .95], [f, .38, 0, .37, .5, .46, .17, -.46, -.1, 14, .95], [t, .02, 0, .52, .56, .3, .14, -.55, .03, 15, 1, .004]] })
  return p })

// ---------- nightstand ----------
piece('NS-951', 'Round side table, burgundy', 'nightstand', 75, '#8c3f46', ['warm', 'compact', 'modern'], () => {
  const p = new Piece(26), g = p.mat('lacquer', 'gloss', '#8c3f46', { main: true })
  p.add(lathe([[0, .474], [.2, .474], [.2, .5], [.21, .5], [.21, .455], [.195, .448], [.035, .44, .03], [.028, .3, .06], [.05, .12, .1], [.13, .018, .05], [.15, .012], [.15, 0], [0, 0]].reverse(), { seg: 56, r: .004 }), g)
  return p })

// ---------- lamps ----------
piece('LP-111', 'Arc floor lamp', 'lamp', 145, '#34363a', ['modern', 'lounge', 'dark'], () => {
  const p = new Piece(27), m = p.mat('metal', 'metal', '#34363a', { main: true }), b = p.mat('marble', 'gloss', '#e8e4dd'), g = p.mat('glow', 'paper', '#fff0d2', { light: 'lamp' })
  p.add(lathe([[0, 0], [.15, 0], [.15, .05], [0, .05]], { seg: 48, r: .008 }), b, { at: [0, 0, -.36] })
  p.add(tube(curve([[0, .04, -.36], [0, .7, -.4], [0, 1.25, -.34], [0, 1.62, -.14], [0, 1.76, .12], [0, 1.72, .3], [0, 1.6, .36]], 60), .011, { radial: 10 }), m)
  // opal glass globe hanging from a small cap, so the light shows from above too
  p.add(lathe([[0, -.128], ...Array.from({ length: 17 }, (_, i) => { const a = (i + 1) / 18 * PI; return [.128 * sin(a), -.128 * cos(a)] }), [0, .128]], { seg: 40, r: 0 }), g, { at: [0, 1.46, .36], shade: false }); p.add(lathe([[0, .1], [.062, .1], [.058, .125], [.02, .14], [.011, .16], [0, .16]], { seg: 28 }), m, { at: [0, 1.46, .36] })
  return p })
piece('LP-112', 'Paper shade floor lamp', 'lamp', 70, '#c79a68', ['warm', 'cosy', 'light', 'reading', 'natural'], () => {
  const p = new Piece(28), w = p.mat('wood', 'wood', OAK, { main: true }), g = p.mat('glow', 'paper', '#eed9b4', { glow: .28, light: 'lamp' })
  for (let i = 0; i < 3; i++) { const a = i / 3 * 2 * PI + PI / 2; p.add(rod([.03 * cos(a), .98, .03 * sin(a)], [.21 * cos(a), 0, .21 * sin(a)], .013, .009), w) } p.add(lathe([[0, .95], [.045, .95], [.045, .985], [0, .985]], { seg: 24 }), w)
  p.add(lathe([[0, 1.0], [.1, 1.0], ...Array.from({ length: 73 }, (_, i) => { const t = i / 72; return [(.2 - .035 * t) * (.86 + .14 * sin(PI * clamp(t * .94 + .03, 0, 1)) ** .4) + .007 * abs(sin(PI * i / 4)), 1.0 + .43 * t] }), [.08, 1.43], [0, 1.43]], { seg: 32, r: 0 }), g, { shade: false }); p.add(rod([0, 1.42, 0], [0, 1.45, 0], .008), w)
  return p })
// Polished metal needs a room to mirror and the app has none, so a soft window, its dark edges and the floor are painted in by direction.
const polish = (_, [x, y, z]) => { const a = Math.atan2(x, z), g = (at, w) => Math.exp(-((((a - at + 9.4248) % 6.2832 - 3.1416) / w) ** 2)), side = Math.sqrt(Math.max(0, 1 - y * y)); return .46 + .36 * smooth(-.2, 1, y) + side * (.6 * g(-.55, .3) + .3 * g(1.3, .22) + .4 * g(2.7, .35) - .14 * g(.35, .35)) }
piece('LP-113', 'Brass reading lamp', 'lamp', 120, '#b48f57', ['reading', 'warm', 'compact'], () => {
  const p = new Piece(29), m = p.mat('metal', 'metal', '#e2ae52', { main: true, roughness: .24, metalness: .5, paint: polish }), g = p.mat('glow', 'paper', '#fff0d2', { light: 'lamp' })
  p.add(lathe([[0, 0], [.13, 0], [.13, .014], [.02, .024], [0, .024]], { seg: 44 }), m, { at: [0, 0, -.1] }); p.add(rod([0, .02, -.1], [0, 1.38, -.1], .01, .01, { radial: 16 }), m); p.add(lathe([[0, -.026], [.017, -.026], [.017, .026], [0, .026]], { seg: 18 }), m, { at: [0, 1.26, -.1] })
  p.add(tube([[0, 1.26, -.13], [0, 1.27, 0], [0, 1.28, .12], [0, 1.284, .17]], .0075), m); const sh = lathe([[0, .15], [.026, .15], [.034, .138], [.05, .09, .03], [.132, 0], [.127, 0], [.045, .083, .03], [.03, .13], [0, .134]], { seg: 44, r: .003 }); p.add(sh, m, { at: [0, 1.165, .22], rot: [-.35, 0, 0] }); p.add(lathe([[0, 0], [.034, .012], [.044, .044], [.02, .09], [0, .095]], { seg: 20, r: .012 }), g, { at: [0, 1.157, .222], rot: [-.35, 0, 0], shade: false })
  return p })

// ---------- rugs ----------
// Pattern is woven in: every patch is its own geometry, so edges stay crisp at any zoom.
const rug = (p, m, w, d, h, xs, zs, tone, { fringe = 0, seed = 1, bound } = {}) => {
  const wob = (g) => deform(g, (v) => { v.y += v.y > 0 ? .0012 * noise(v.x * 9 + seed, 0, v.z * 9) : 0; const e = .004 * noise(v.x * 1.7, seed, v.z * 1.7); v.x += e; v.z += e })
  p.add(wob(rbox(w - h, h * .8, d - h, { r: h * .2, seg: 1, cell: .12 })), m, { at: [0, h * .4, 0], tone: tone(-1, -1), shade: false })
  // bound edge: a rounded roll all the way round, a touch prouder than the weave
  p.add(wob(sweep(curve(rrect(w - h * 1.3, d - h * 1.3, .025, 4, 14).map(([x, z]) => [x, 0, z]), 150, true), () => ell(h * 1.3, h, 10, 2.3), { closed: true, up: [0, 1, 0] })), m, { at: [0, h / 2, 0], tone: bound || tone(-1, -1), shade: false })
  const T = new Map(), tri = (c, ...q) => { if (!T.has(c)) T.set(c, []); T.get(c).push(q) }, X = (i) => (xs[i] - .5) * (w - .03), Z = (j) => (zs[j] - .5) * (d - .03), y = h * .8
  for (let j = 0; j < zs.length - 1; j++) for (let i = 0; i < xs.length - 1;) { const t = tone(i, j); let k = i + 1; while (k < xs.length - 1 && k - i < 6 && tone(k, j) === t) k++; const a = V(X(i), y, Z(j)), b = V(X(i), y, Z(j + 1)), c = V(X(k), y, Z(j + 1)), e = V(X(k), y, Z(j)); tri(t, a, b, c); tri(t, a, c, e); i = k }
  for (const [c, l] of T) { const g = box(1, 1, 1); g.setIndex(null); g.setAttribute('position', new (g.attributes.position.constructor)(l.flat().flatMap((v) => { const e = .004 * noise(v.x * 1.7, seed, v.z * 1.7); return [v.x + e, v.y + h * .1 + .0012 * noise(v.x * 9 + seed, 0, v.z * 9), v.z + e] }), 3)); p.add(g, m, { tone: c, shade: false, grain: 0 }) }
  if (fringe) p.both((s) => { const n = Math.round(d / .017), R = rng(seed + s); for (let i = 0; i <= n; i++) { const z = (i / n - .5) * (d - .02); const l = fringe * (.85 + R() * .15); p.add(rod([s * (w / 2 - .006), h * .42, z], [s * (w / 2 - .006 + l), .004, z + (R() - .5) * .014], .0034, .0044, { radial: 5, n: 1, round: 0 }), m, { tone: i % 2 ? '#f2e9d6' : '#ddcfb4', shade: false }) } }) }
const lines = (a, n) => Array.from({ length: n + 1 }, (_, i) => a + (1 - 2 * a) * i / n)
piece('RG-121', 'Wool rug, berry', 'rug', 230, '#8a3f52', ['cosy', 'dark', 'warm', 'lounge'], () => {
  const p = new Piece(30), m = p.mat('wool', 'pile', '#ffffff', { main: true }), A = '#8a3f52', B = '#e6cdb9', C = '#6d2f42'
  const xs = [0, .035, .045, .07, .08, ...lines(.12, 16), .92, .93, .955, .965, 1], zs = [0, .05, .064, .1, .114, ...lines(.17, 12), .886, .9, .936, .95, 1], k = (i, n) => min(i, n - 1 - i), n = xs.length - 1, q = zs.length - 1
  rug(p, m, 2.4, 1.7, .018, xs, zs, (i, j) => { if (i < 0) return A; const e = min(k(i, n), k(j, q)); return e === 1 || e === 3 ? B : e === 2 ? C : A }, { seed: 2 })
  return p })
piece('RG-122', 'Flatweave rug, sand', 'rug', 140, '#dccbab', ['light', 'natural', 'compact'], () => {
  const p = new Piece(31), m = p.mat('cotton', 'flatweave', '#ffffff', { main: true }), A = '#e2d3b6', B = '#b98d62', C = '#7d8a78', nx = 62, nz = 42, xs = lines(0, nx), zs = lines(0, nz)
  rug(p, m, 1.9, 1.4, .013, xs, zs, (i, j) => { if (i < 0) return A; const edge = min(i, nx - 1 - i); if (edge < 3) return edge === 1 ? C : A; const u = (i - 3) % 14, v = j % 14, q = abs(u - 6.5) + abs(v - 6.5); return q < 2 ? B : q < 4 ? A : q < 6 ? C : q < 7.5 ? A : q > 11 ? B : A }, { fringe: .06, seed: 5, bound: C })
  return p })
piece('RG-123', 'Striped rug, blue', 'rug', 185, '#56759c', ['modern', 'social'], () => {
  const p = new Piece(32), m = p.mat('wool', 'flatweave', '#ffffff', { main: true }), A = '#56759c', B = '#f0eadd', w = [3, 1, 1, 1, 4, 1.4, .6, 1.4, 4, 1, 1, 1, 5, 1, 1, 1, 4, 1.4, .6, 1.4, 4, 1, 1, 1, 3], s = w.reduce((a, b) => a + b); let t = 0; const xs = [0, ...w.map((v) => (t += v) / s)]
  rug(p, m, 2.2, 1.6, .015, xs, lines(0, 14), (i) => (i < 0 ? A : i === 6 || i === 18 ? '#c98a4b' : i % 2 ? B : A), { fringe: .06, seed: 9, bound: '#46618a' })
  return p })

// ---------- tv ----------
piece('TV-131', '55-inch TV', 'tv', 480, '#1d1f23', ['lounge', 'modern'], () => {
  const p = new Piece(33), m = p.mat('body', 'metal', '#26282c', { main: true }), s = p.mat('glow', 'gloss', '#33485e', { roughness: .07, light: 'screen' }), c = p.mat('shell', 'metal', '#50545c', { roughness: .5 }), b = p.mat('bezel', 'metal', '#4a4d54'), W = 1.23, H = .71, y = .405, e = .013
  p.add(rbox(W, H, .024, { r: .004 }), m, { at: [0, y, -.004] })
  // the back shows whenever the TV faces away: a stepped shell with vents, a socket bay and the neck running into it
  const back = (w, h, th, r, z, yy, tone) => p.add(deform(slab(rrect(w, h, r, 6, 6), th, { edge: [[0, 0], [.004, .35], [.02, .85], [.03, 1]] }), (v) => v.set(v.x, v.z, -v.y)), c, { at: [0, yy, z], tone }); back(1.02, .52, .024, .07, -.015, y - .02, 1); back(.62, .3, .018, .05, -.038, y - .08, .9)
  for (let i = 0; i < 17; i++) p.add(rbox(.034, .006, .004, { r: .001, seg: 1 }), m, { at: [(i - 8) * .048, y + .17, -.0395], tone: .5 }); p.add(rbox(.2, .07, .004, { r: .001, seg: 1 }), m, { at: [.18, y - .06, -.0565], tone: .55 }); for (let i = 0; i < 4; i++) p.add(rbox(.026, .013, .004, { r: .001, seg: 1 }), c, { at: [.12 + i * .04, y - .06, -.0585], tone: 1 })
  // bezel stands 7 mm proud of the glass
  p.both((q) => { p.add(rbox(e, H, .02, { r: .003 }), b, { at: [q * (W - e) / 2, y, .009] }); p.add(rbox(W - 2 * e + .002, e, .02, { r: .003 }), b, { at: [0, y + q * (H - e) / 2, .009] }) })
  p.add(rbox(W - 2 * e + .002, H - 2 * e + .002, .002, { r: .001, seg: 1, cell: .06 }), s, { at: [0, y, .011], shade: false, picture: true, paint: ([x, yy]) => .4 + .6 * smooth(.02, .5, (yy - y) * .9 - x * .55 + .1) * (1 - .55 * smooth(.42, .5, (yy - y) * .9 - x * .55 + .1)) })
  // one solid centre foot and a broad neck, nothing else under the screen
  p.add(slab(rrect(.56, .23, .045), .016, { r: .006 }), c, { tone: .95 }); p.add(deform(rbox(.3, .2, .03, { r: .008, seg: 3 }), (v) => { v.x *= 1 - .9 * (v.y + .1) }), c, { at: [0, .105, -.034], tone: .95 })
  return p })

// ---------- plants ----------
piece('PL-141', 'Rubber plant in pot', 'plant', 55, '#3f6b45', ['natural', 'light', 'cosy'], () => {
  const p = new Piece(34), g = p.mat('leaf', 'leaf', '#4b7a4c', { main: true, roughness: .32 }), c = p.mat('pot', 'ceramic', '#d9cfc0'), s = p.mat('soil', 'paint', '#4a382c'), R = rng(12)
  pots(p, c, s, [[0, 0], [.115, 0], [.15, .03], [.165, .25], [.165, .28], [.15, .28], [.148, .24]])
  for (const [bx, bz, top, k] of [[0, 0, 1.24, 20], [.05, .02, 1.0, 16], [-.05, .03, .82, 13]]) { const st = curve([[bx, .24, bz], [bx * 1.8, top * .55, bz * 2], [bx * 2.4, top, bz * 2.4 + .02]], 14); p.add(tube(st, (t) => .009 - .005 * t, { radial: 7 }), s, { tone: '#c9a98a' })
    for (let i = 0; i < k; i++) { const t = .3 + .7 * i / (k - 1), q = st[Math.round(t * 14)], a = i * 2.4 + bx * 40, l = (.27 - .1 * t) * (.85 + R() * .3), up = -.35 - .7 * t * t - R() * .2; p.add(leaf(l, l * .62, { droop: .38, fold: .12, n: 7, tip: 1.12 }), g, { at: [q.x + .01 * sin(a), q.y, q.z + .01 * cos(a)], rot: [up, a, 0].map((v) => v), tone: .72 + R() * .28 }) } p.add(leaf(.1, .018, { droop: 0, fold: .5, n: 4 }), g, { at: [st[14].x, st[14].y, st[14].z], rot: [-1.45, 0, 0], tone: '#c98a6a' }) }
  return p })
piece('PL-142', 'Small olive tree', 'plant', 95, '#75845b', ['natural', 'light', 'social'], () => {
  const p = new Piece(35), g = p.mat('leaf', 'leaf', '#8b9a72', { main: true, roughness: .6 }), b = p.mat('bark', 'wood', '#8d7760'), c = p.mat('pot', 'ceramic', '#c47d58'), s = p.mat('soil', 'paint', '#4a382c'), R = rng(77)
  pots(p, c, s, [[0, 0], [.12, 0], [.13, .02], [.17, .27], [.185, .27], [.185, .315], [.165, .315], [.16, .27]])
  const tips = [], grow = (a, dir, len, r, depth) => { const m = a.clone().addScaledVector(dir, len * .5).add(V((R() - .5) * len * .25, 0, (R() - .5) * len * .25)), e = a.clone().addScaledVector(dir, len), path = curve([a, m, e], 7); p.add(tube(depth > 1 ? [path[0], path[3], path[7]] : path, (t) => r * (1 - .4 * t), { radial: depth > 1 ? 4 : 7 }), b); tips.push([path, depth]); if (depth < 3) for (let i = 0; i < (depth ? 3 : 5); i++) { const an = i * 2.4 + R() * .5 + depth, d = dir.clone().multiplyScalar(.5).add(V(cos(an) * .75, .35 + R() * .3, sin(an) * .75)).normalize(); grow(path[4 + (i % 4)], d, len * (depth ? .62 : .42) * (.8 + R() * .4), r * .5, depth + 1) } }
  grow(V(0, .27, 0), V(.03, 1, .02).normalize(), .78, .017, 0)
  for (const [path, dep] of tips) if (dep) for (let i = 0; i < 5 + dep * 4; i++) { const q = path[1 + Math.floor(R() * 7)], a = R() * 2 * PI, l = .058 + R() * .034; p.add(leaf(l, .021, { droop: .1, fold: .2, n: 2 }), g, { at: [q.x, q.y, q.z], rot: [-.9 + R() * 1.3, a, 0], tone: R() < .3 ? '#d9dcc0' : .7 + R() * .3 }) }
  return p })
