// The scan film (docs/design/15-landing.md, section 5): a phone sweeps the living room, the measurement appears as dots, edges
// and boxes, and that measurement becomes the lit house. It drives a view from house.js exactly as build.js does: one clock,
// at(t) puts everything where it is t ms in, only transforms, uniforms and lamp levels change, no geometry is made while it runs.
// What it adds to the scene is three draws: the dots (one Points), the measured edges and boxes (one Mesh), the phone (one Group).
// Brief 17 (docs/design/17-landing-2.md) adds: rest() and wake() so the same film can be run again by the scroll bar without being made again; the
// phone's two matcaps, the moonlight on the floor, the cloud that breathes, lamps that strike, dust in the new light; and onLight(), which tells
// the page how much of the house is lit so the headline can be lit by it. Every picture has a stand-in drawn here (17-assets.md).
import { THREE } from '../house.js';
import { makePhone, makeMoon, makeStrikes, makeGrain } from './light.js';
const C = window.Core, clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mix = (a, b, u) => a + (b - a) * u, rad = Math.PI / 180;
const INK = '#f4ead9', WIDE = .07;

// Times in ms. One table, so the spec and the code say the same thing.
export const T = {
  rise: 0, riseMs: 900,          // the phone comes up into the frame
  wake: 380,                     // its screen comes on
  look: 640,                     // it finds what is already in front of it, nearest first, before it has turned at all
  anti: 900, antiMs: 350,        // it draws back, against the sweep
  sweep: 1250, sweepMs: 3600,    // the sweep, left to right
  over: 4850, overMs: 450,       // it runs 4 degrees past the end and comes back
  snap: 5000,                    // the cloud snaps to planes, the edges straighten
  tags: [5150, 5380, 5610],      // the three sizes
  lower: 5750, lowerMs: 650,     // the phone goes down and out
  pull: 6400, pullMs: 4000,      // the one camera move
  line: 6500, lineMs: 300, lineGap: 150, // room outlines, the scanned room first, then outwards
  floorMs: 300,
  walls: 8700, wallsMs: 500, wallsStep: 150,
  things: 9350, thingsMs: 1450, thing: 360,
  dark: 10900,                   // one beat with nothing moving
  lights: 11200, lamp: 1000, lampGap: 165, lastLamp: 1500, lastHold: 320, // 18: far enough apart to be seen one by one
  upper: 8040, upperMs: 420, upperGap: 90, // 18: a floor above is laid once the camera is far enough back to hold all of it: its slab spreads from the middle, then its rooms are drawn. It came down from 5 m up before, cut by the top edge and by the button there
  end: 0,                        // filled in below: the last lamp at full
};

const bez = (x1, y1, x2, y2) => (t) => { if (t <= 0) return 0; if (t >= 1) return 1; let u = t; for (let k = 0; k < 6; k++) { const x = 3 * (1 - u) * (1 - u) * u * x1 + 3 * (1 - u) * u * u * x2 + u * u * u - t, dx = 3 * (1 - u) * (1 - u) * x1 + 6 * (1 - u) * u * (x2 - x1) + 3 * u * u * (1 - x2); if (Math.abs(dx) < 1e-6) break; u -= x / dx; } return 3 * (1 - u) * (1 - u) * u * y1 + 3 * (1 - u) * u * u * y2 + u * u * u; };
const bezGlide = bez(.16, 1, .3, 1);
const E = { glide: bez(.16, 1, .3, 1), pop: bez(.2, .9, .3, 1.18), snap: bez(.34, 1.56, .64, 1), lamp: (u) => bezGlide(u) * (1 + .2 * (1 - u) * Math.min(1, u * 5)), strike: (u) => { if (u <= 0) return 0; if (u >= 1) return 1; if (u < .13) return .16 * Math.min(1, u / .04); const k = (u - .13) / .87, up = Math.min(1, k / .07); return .16 + .84 * up + 1.9 * up * Math.exp(-4.4 * k) * (1 - k); }, travel: bez(.45, 0, .15, 1), pan: bez(.38, 0, .56, 1), fall: bez(.5, 0, 1, .6), lin: (u) => u };

// A room's outline as short cream strips in drawing order (the same picture as build.js draws; how much shows is a draw range).
function outline(poly, ink) {
  const pos = [], es = C.edges(poly), sum = es.reduce((s, e) => s + e.len, 0), h = WIDE / 2;
  for (const e of es) {
    const n = Math.max(1, Math.round(e.len / sum * 160)), x0 = -h, len = e.len + WIDE, P = (q, o) => pos.push(e.a[0] + e.u[0] * q + e.n[0] * o, .02, e.a[1] + e.u[1] * q + e.n[1] * o);
    for (let k = 0; k < n; k++) { const a = x0 + len * k / n, b = x0 + len * (k + 1) / n; P(a, -h); P(b, h); P(b, -h); P(a, -h); P(a, h); P(b, h); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); const m = new THREE.Mesh(g, ink); m.renderOrder = 4; m.userData.count = pos.length / 3; return m;
}
// a number that is the same every time: the film must look the same on every play
const rng = (seed) => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };

// ---------- the pictures the film lights with: each has a stand-in drawn here, so a missing file changes the finish and nothing else ----------
const canvasTex = (w, h, draw, srgb = true) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
export const noiseTexture = () => canvasTex(256, 256, (x, w) => { const r = rng(7), g = Array.from({ length: 64 * 64 }, () => r()), im = x.createImageData(w, w); // three octaves of value noise, each a whole number of cells wide, so it tiles
  for (let j = 0; j < w; j++) for (let i = 0; i < w; i++) { let v = 0, a = .58; for (const per of [8, 16, 32]) { const u = i / w * per, q = j / w * per, i0 = Math.floor(u), j0 = Math.floor(q), i1 = (i0 + 1) % per, j1 = (j0 + 1) % per, fu = u - i0, fq = q - j0, su = fu * fu * (3 - 2 * fu), sq = fq * fq * (3 - 2 * fq); v += a * mix(mix(g[j0 * 64 + i0], g[j0 * 64 + i1], su), mix(g[j1 * 64 + i0], g[j1 * 64 + i1], su), sq); a *= .5; } const k = (j * w + i) * 4; im.data[k] = im.data[k + 1] = im.data[k + 2] = clamp(v) * 255; im.data[k + 3] = 255; }
  x.putImageData(im, 0, 0); }, false);

// v: a view from house.js that has started asleep, every lamp still at full. say(text): the caption. tags: an element for the three sizes.
export function createFilm(v, { say = () => {}, tags = null, inset = () => ({ left: 0, right: 0, top: 0, bottom: 0 }), phone: withPhone = true, room: roomName = 'Living room', tex = {}, onLight = () => {} } = {}) {
  const haze = tex.haze || noiseTexture(); haze.wrapS = haze.wrapT = THREE.MirroredRepeatWrapping; const made = [haze]; // tex: { haze }, or nothing
  const floors = v.floors, all = floors.flatMap((f) => f.rooms.map((r) => ({ f, r }))), bb = C.bounds(C.roomsOf(v.house)), cx = (bb.x0 + bb.x1) / 2, cz = (bb.z0 + bb.z1) / 2;
  const here = all.find(({ r }) => r.room.name === roomName) || all[0], R = here.r, room = R.room, F = here.f, rand = rng(15);
  const G = new THREE.Group(); G.position.set(-cx, F.baseY, -cz); v.scene.add(G); // house coordinates, on the scanned room's floor
  const camera = v.camera, view = v.view, narrow = () => v.renderer.domElement.clientWidth < 720;

  // ---------- where the phone stands, and the sweep ----------
  const es = C.edges(room.poly), b = C.bounds([room]);
  const near = [b.x0, b.z0], far = [b.x1, b.z1]; // the showroom's camera looks from -x, -z: the near corner is the open one
  const P = new THREE.Vector3(near[0] + .45, 1.32, near[1] + .35); // the phone, at chest height, a step inside the room
  const azOf = (x, z) => Math.atan2(x - P.x, z - P.z) / rad; // 0 looks along +z, 90 along +x
  const A0 = 101, A1 = -11, LEAD = 24; // LEAD: how far ahead of where it points it already sees; less and less, so the last corner is found as it stops
  // the sweep, from the wall on the left of the picture to the wall on its right
  const sweepAt = (t) => { // where the phone points, in degrees, t ms in
    if (t <= T.anti) return A0;
    if (t <= T.sweep) return A0 + 6 * Math.sin(Math.PI / 2 * E.glide((t - T.anti) / T.antiMs));
    if (t <= T.over) return mix(A0 + 6, A1 - 4, E.pan((t - T.sweep) / T.sweepMs));
    return mix(A1 - 4, A1, E.glide((t - T.over) / T.overMs));
  };
  const table = Array.from({ length: 361 }, (_, k) => sweepAt(T.sweep + T.sweepMs * k / 360) - LEAD * (1 - k / 360));
  const seenAt = (a) => { let lo = 0, hi = 360; if (a >= table[0]) return T.sweep; if (a <= table[360]) return T.over; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (table[m] > a) lo = m; else hi = m; } return T.sweep + T.sweepMs * (lo + (table[lo] - a) / Math.max(1e-6, table[lo] - table[hi])) / 360; };
  const when = (x, y, z) => { // when a point is found. Further and higher is a moment later: the cloud has depth. What is in view as the screen comes on is found first, spreading out from the phone
    const a = azOf(x, z), d = Math.hypot(x - P.x, z - P.z); return (a >= A0 - LEAD ? Math.min(T.look + d * 170, seenAt(a) + 500) : seenAt(a) + d * 28) + (y - 1.2) * 40; };

  // ---------- what the room is made of ----------
  const pieces = R.pieces.filter((p) => p.visible && !p.userData.fitting), order = [...pieces].sort((p, q) => when(p.userData.item.x, 0, p.userData.item.z) - when(q.userData.item.x, 0, q.userData.item.z));
  const scanned = (e) => { const m = [e.a[0] + e.u[0] * e.len / 2, e.a[1] + e.u[1] * e.len / 2]; return e.n[0] * (P.x - m[0]) + e.n[1] * (P.z - m[1]) > 0 && Math.hypot(m[0] - P.x, m[1] - P.z) > 2.4; }; // the two far walls: the sweep sees their inner faces
  const farWalls = es.map((e, k) => ({ e, k })).filter(({ e }) => scanned(e));

  // the pieces' own moments in the build, so each cloud can turn into its piece
  const things = floors.flatMap((f) => f.rooms.flatMap((r) => r.pieces.filter((p) => p.visible).map((p) => ({ p, r })))), mine = things.filter((o) => o.r === R).sort((a, c) => order.indexOf(a.p) - order.indexOf(c.p)), rest = things.filter((o) => o.r !== R);
  const dropList = [...mine, ...rest], gap = Math.min(45, (T.thingsMs - T.thing) / Math.max(1, dropList.length - 1)), dropAt = new Map(dropList.map((o, n) => [o.p, T.things + n * gap]));
  const glow = [...floors].reverse().flatMap((f) => f.rooms).filter((r) => r !== R), lastAt = T.lights + glow.length * T.lampGap + T.lastHold; T.end = lastAt + T.lastLamp;

  // ---------- the dots ----------
  const pos = [], nor = [], par = [], land = [], S = .078; // one dot every 7.8 cm on a plane: a grid, as a depth sensor throws one
  const dot = (x, y, z, nx, ny, nz, t, noise, kind, gone) => { pos.push(x, y, z); nor.push(nx, ny, nz); par.push(t / 1000, noise, rand(), kind); land.push(gone / 1000); };
  const lineAt = T.line; // the scanned room's floor fills right after its outline is drawn
  for (let x = b.x0 + S / 2; x < b.x1; x += S) for (let z = b.z0 + S / 2; z < b.z1; z += S) { // the floor, where the phone can see it
    const px = x + (rand() - .5) * S * .3, pz = z + (rand() - .5) * S * .3, a = azOf(px, pz); if (a > A0 + 1 || a < A1 - 1 || !C.inside([px, pz], room.poly)) continue;
    dot(px, .012, pz, 0, 1, 0, when(px, 0, pz), (rand() - .5) * .05, 0, lineAt + T.lineMs + 120 + rand() * 160);
  }
  for (const { e, k } of farWalls) { // the two far walls, with holes where the windows and the openings are
    const holes = room.openings.filter((o) => o.edge === k);
    for (let q = S / 2; q < e.len; q += S) for (let y = S / 2; y < room.height; y += S) {
      const qq = q + (rand() - .5) * S * .3, yy = y + (rand() - .5) * S * .3; if (holes.some((o) => qq > o.start && qq < o.start + o.width && yy > (o.y || 0) && yy < (o.y || 0) + o.h)) continue; // glass sends nothing back
      const x = e.a[0] + e.u[0] * qq, z = e.a[1] + e.u[1] * qq; dot(x, yy, z, e.n[0], 0, e.n[1], when(x, yy, z), (rand() - .5) * .09, 1, T.walls + yy / room.height * 380);
    }
  }
  { // the furniture: dots on the faces the phone can see, taken from the real models
    v.scene.updateMatrixWorld(true); const A = new THREE.Vector3(), B = new THREE.Vector3(), Cc = new THREE.Vector3(), n = new THREE.Vector3(), q = new THREE.Vector3(), ab = new THREE.Vector3(), ac = new THREE.Vector3();
    for (const p of pieces) {
      const i = p.userData.item, tris = []; let area = 0;
      p.traverse((o) => { if (!o.isMesh || !o.geometry.attributes.position) return; const g = o.geometry, at = g.attributes.position, ix = g.index, N = ix ? ix.count : at.count;
        for (let k = 0; k < N; k += 3) { const [ia, ib, ic] = ix ? [ix.getX(k), ix.getX(k + 1), ix.getX(k + 2)] : [k, k + 1, k + 2]; A.fromBufferAttribute(at, ia).applyMatrix4(o.matrixWorld); B.fromBufferAttribute(at, ib).applyMatrix4(o.matrixWorld); Cc.fromBufferAttribute(at, ic).applyMatrix4(o.matrixWorld);
          n.crossVectors(ab.subVectors(B, A), ac.subVectors(Cc, A)); const ar = n.length() / 2; if (ar < 1e-7) continue; n.normalize(); area += ar; tris.push([A.clone(), B.clone(), Cc.clone(), n.clone(), area]); } });
      if (!tris.length) continue; const count = Math.round(clamp(area * 520, 320, 2600)), gone = dropAt.get(p) ?? T.things;
      for (let k = 0; k < count * 2.2; k++) { // more are tried than kept: faces turned from the phone send nothing back
        const pick = rand() * area; let lo = 0, hi = tris.length - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (tris[m][4] < pick) lo = m + 1; else hi = m; } const [a, bq, c, nn] = tris[lo]; let r1 = rand(), r2 = rand(); if (r1 + r2 > 1) { r1 = 1 - r1; r2 = 1 - r2; }
        q.copy(a).addScaledVector(ab.subVectors(bq, a), r1).addScaledVector(ac.subVectors(c, a), r2); const x = q.x + cx, y = q.y - F.baseY, z = q.z + cz;
        if (nn.x * (P.x - x) + nn.y * (P.y - y) + nn.z * (P.z - z) < .05 && i.type !== 'rug' && i.type !== 'plant') continue;
        dot(x, y + (i.type === 'rug' ? .01 : 0), z, nn.x, nn.y, nn.z, when(x, y, z) + 60, (rand() - .5) * .018, 2, gone + 40 + rand() * 120);
      }
    }
  }
  const dotGeo = new THREE.BufferGeometry(); dotGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); dotGeo.setAttribute('aN', new THREE.Float32BufferAttribute(nor, 3)); dotGeo.setAttribute('aP', new THREE.Float32BufferAttribute(par, 4)); dotGeo.setAttribute('aL', new THREE.Float32BufferAttribute(land, 1));
  const U = { uT: { value: 0 }, uSnap: { value: T.snap / 1000 }, uPx: { value: 1000 }, uDpr: { value: 1 }, uDim: { value: 1 }, uBig: { value: 1 }, uSoft: { value: 1 }, uHand: { value: new THREE.Vector4(0, 0, 0, 1) }, uInk: { value: new THREE.Color(INK).multiplyScalar(1.5) }, uGone: { value: 1 }, uHaze: { value: haze }, uEnd: { value: 99 } };
  const dotMat = new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `uniform float uT, uSnap, uPx, uDpr, uDim, uBig, uSoft; uniform vec4 uHand; uniform sampler2D uHaze; attribute vec3 aN; attribute vec4 aP; attribute float aL; varying float vHot, vA, vKind, vBlur, vGlow;
      void main(){
        float age = uT - aP.x, k = clamp((uT - uSnap - aP.z * .22) / .3, 0., 1.), s = 1. - pow(1. - k, 3.), back = sin(k * 3.14159) * .35 * (1. - k); // to the plane, a little past it, and home
        vec3 p = position + aN * aP.y * (aP.w > 1.5 ? 1. : 1. - s - back);
        vec4 mv = modelViewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * mv;
        vHot = exp(-max(age, 0.) / .3);
        float px = .0115 * uBig * (1. + 1.05 * vHot / uBig) * clamp(age / .1, 0., 1.) * uPx / -mv.z, least = 1.15 * uDpr;
        float z = -mv.z, near = 1. / z - 1. / 2.9, blur = uSoft * (near > 0. ? near * .02 : -near * .004) * uPx, big = max(px, least) + blur; gl_PointSize = min(big, 44. * uDpr); vBlur = blur / big; // 18: the room has depth: what is near is large and soft, what is far is small and dim
        vA = (age < 0. ? 0. : 1.) * (1. - smoothstep(aL, aL + .2, uT)) * min(1., px / least) * mix(1., uDim, 1. - vHot); vKind = aP.w; vA *= pow(1. - vBlur, .9) * mix(1., clamp(1.55 * exp(-max(z - 1.6, 0.) * .27), .22, 1.5), uSoft);
        vec2 off = (gl_Position.xy / gl_Position.w - uHand.xy) * vec2(uHand.w, 1.); vGlow = uHand.z * exp(-dot(off, off) * 5.); // the phone's screen lights the dots round it
        float air = texture2D(uHaze, (position.xz + position.y * .37) * .11 + vec2(uT * .017, uT * -.011)).r; vA *= mix(1., .5 + 1.05 * air, 1. - vHot); // the cloud breathes: a slow tide of brightness moves through the settled dots
      }`,
    fragmentShader: `varying float vHot, vA, vKind, vBlur, vGlow; void main(){ float d = length(gl_PointCoord - .5); if (d > .5 || vA < .002) discard; float a = smoothstep(.5, mix(.3, .12, vBlur), d) * vA;
      vec3 cool = vKind > 1.5 ? vec3(.5, .66, 1.) * .8 : vec3(.2, .4, 1.) * .62, hot = vec3(1., .93, .84) * 1.7; gl_FragColor = vec4((mix(cool, hot, vHot * vHot) + vec3(.34, .5, .9) * vGlow) * a, 1.); }` });
  const dots = new THREE.Points(dotGeo, dotMat); dots.frustumCulled = false; dots.renderOrder = 6; dots.layers.enable(1); G.add(dots);

  // ---------- moonlight through the room's own window: you see it in the air and on the floor, so the dark room has a depth before a dot is found (light.js) ----------
  let moon = null; { const w = farWalls.flatMap(({ e, k }) => room.openings.filter((o) => o.edge === k && o.type === 'window').map((o) => ({ e, o }))).sort((a, c) => c.o.width - a.o.width)[0];
    if (w) { const q = w.o.start + w.o.width / 2, y = (w.o.y || 0) + w.o.h / 2, n = new THREE.Vector3(w.e.n[0], 0, w.e.n[1]), u = new THREE.Vector3(w.e.u[0], 0, w.e.u[1]); moon = makeMoon({ haze, u: U, rand, w: { p: new THREE.Vector3(w.e.a[0] + w.e.u[0] * q, y, w.e.a[1] + w.e.u[1] * q), u, n, half: [w.o.width / 2, w.o.h / 2], dir: new THREE.Vector3().addScaledVector(n, 1.9).addScaledVector(u, .55).add(new THREE.Vector3(0, -y, 0)).normalize() } }); G.add(moon); moon.children[1].layers.enable(1); } }
  const grain = makeGrain(U); G.add(grain);

  // ---------- the measured edges, and the boxes round the furniture: thin square beams, one mesh ----------
  const bp = [], bc = [], bs = [], bj = [], bi = []; let jn = 0;
  // a beam from a to b, w thick. t0: when its start shows; t1: its end. centre: what a box grows from. snapT: when it closes. gone: when it fades. jag: how far it wanders before the snap
  const beam = (a, bq, w, t0, t1, centre, snapT, gone, jag = 0) => {
    const d = new THREE.Vector3().subVectors(bq, a), len = d.length(); d.normalize(); const up = Math.abs(d.y) > .9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0), s = new THREE.Vector3().crossVectors(d, up).normalize(), u2 = new THREE.Vector3().crossVectors(s, d), n = Math.max(1, Math.ceil(len / .3)), base = bp.length / 3;
    for (let k = 0; k <= n; k++) { const q = k / n, c = new THREE.Vector3().copy(a).addScaledVector(d, len * q + (k === 0 ? -w / 2 : k === n ? w / 2 : 0)), j = jag ? jn + k : -1;
      for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const p = c.clone().addScaledVector(s, sx * w / 2).addScaledVector(u2, sy * w / 2); bp.push(p.x, p.y, p.z); bc.push(centre.x, centre.y, centre.z); bs.push(mix(t0, t1, q) / 1000, snapT / 1000, gone / 1000, jag); bj.push(j, s.x, s.y + u2.y * .0, s.z); } }
    jn += n + 1;
    for (let k = 0; k < n; k++) for (let f = 0; f < 4; f++) { const a0 = base + k * 4 + f, a1 = base + k * 4 + (f + 1) % 4, b0 = a0 + 4, b1 = a1 + 4; bi.push(a0, a1, b1, a0, b1, b0); }
  };
  const V = (x, y, z) => new THREE.Vector3(x, y, z), W = .0085, tags3 = [], mark = { lines: [], boxes: [] }, longest = farWalls.reduce((a, c) => (c.e.len > a.e.len ? c : a)).e;
  for (const { e, k } of farWalls) { // each far wall: its foot, its top, its two ends, and a frame round every window and opening
    const at = (q, y) => V(e.a[0] + e.u[0] * q, y, e.a[1] + e.u[1] * q), tq = (q, y) => when(e.a[0] + e.u[0] * q, y, e.a[1] + e.u[1] * q) + 170, flip = tq(0, 0) > tq(e.len, 0), a = flip ? e.len : 0, c = flip ? 0 : e.len, gone = T.walls + 80, H = room.height;
    beam(at(a, .012), at(c, .012), W, tq(a, 0), tq(c, 0), at(a, 0), T.snap, gone, .045); beam(at(a, H), at(c, H), W, tq(a, H), tq(c, H), at(a, 0), T.snap, gone, .06);
    mark.lines.push([tq(a, 0), Math.abs(tq(c, 0) - tq(a, 0))], [tq(a, H), Math.abs(tq(c, H) - tq(a, H))]);
    for (const q of [0, e.len]) beam(at(q, 0), at(q, H), W, tq(q, 0), tq(q, 0) + 260, at(q, 0), T.snap, gone, .035);
    for (const o of room.openings.filter((o) => o.edge === k)) { const y0 = o.y || 0, y1 = y0 + o.h, q0 = flip ? o.start + o.width : o.start, q1 = flip ? o.start : o.start + o.width, t = tq((q0 + q1) / 2, y0) + 120; mark.lines.push([t, y0 > .05 ? 600 : 440]);
      beam(at(q0, y0), at(q0, y1), W * .8, t, t + 140, at(q0, y0), T.snap, gone, .02); beam(at(q0, y1), at(q1, y1), W * .8, t + 140, t + 300, at(q0, y0), T.snap, gone, .02); beam(at(q1, y1), at(q1, y0), W * .8, t + 300, t + 440, at(q0, y0), T.snap, gone, .02); if (y0 > .05) beam(at(q1, y0), at(q0, y0), W * .8, t + 440, t + 600, at(q0, y0), T.snap, gone, .02);
      if (o.type === 'window' && e !== longest) tags3[1] ??= { kind: 'window', at: at((q0 + q1) / 2, y1 + .14), text: `Window · ${o.width.toFixed(2)} × ${o.h.toFixed(2)} m` }; }
    if (e === longest) tags3[0] = { kind: 'wall', at: at(e.len * .42, H + .16), text: `Wall · ${e.len.toFixed(2)} × ${H.toFixed(2)} m` };
  }
  for (const p of order) { // a box round each piece: its foot is drawn, the corners go up, the top closes, and it snaps to size
    if (['rug', 'tv'].includes(p.userData.item.type) || p.userData.item.sku) continue; const i = p.userData.item, // the file's own furniture: RoomPlan names sofas, chairs, tables and storage, not lamps or plants, and what the showroom added was never scanned
      y0 = (p.userData.lift || 0), h = Math.max(.02, i.h), c = Math.cos(i.rot || 0), s = Math.sin(i.rot || 0), at = (lx, lz, y) => V(i.x + lx * c + lz * s, y, i.z - lx * s + lz * c);
    const cs = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sx, sz]) => [sx * i.w / 2, sz * i.d / 2]), k0 = cs.map(([lx, lz]) => at(lx, lz, 0)).reduce((best, q, n, l) => (q.distanceTo(P) < l[best].distanceTo(P) ? n : best), 0), ring = [0, 1, 2, 3].map((n) => cs[(k0 + n) % 4]);
    const t0 = when(i.x, 0, i.z) + 240, centre = at(0, 0, y0 + h / 2), gone = (dropAt.get(p) ?? T.things) + 160, w = W * .7, closed = t0 + 780; mark.boxes.push([closed, i.w * i.d * h, clamp((A0 - azOf(i.x, i.z)) / (A0 - A1)) * 2 - 1]);
    ring.forEach((q, n) => { const r = ring[(n + 1) % 4]; beam(at(q[0], q[1], y0 + .012), at(r[0], r[1], y0 + .012), w, t0 + n * 90, t0 + (n + 1) * 90, centre, closed, gone); });
    ring.forEach((q) => beam(at(q[0], q[1], y0), at(q[0], q[1], y0 + h), w, t0 + 360, t0 + 520, centre, closed, gone)); ring.forEach((q, n) => { const r = ring[(n + 1) % 4]; beam(at(q[0], q[1], y0 + h), at(r[0], r[1], y0 + h), w, t0 + 520 + n * 65, t0 + 520 + (n + 1) * 65, centre, closed, gone); });
    if (i.type === 'sofa') tags3[2] = ({ kind: 'piece', at: at(0, 0, y0 + h + .16), text: `${i.name || 'Sofa'} · ${i.w.toFixed(2)} × ${i.d.toFixed(2)} m` });
  }
  const beamGeo = new THREE.BufferGeometry(); beamGeo.setAttribute('position', new THREE.Float32BufferAttribute(bp, 3)); beamGeo.setAttribute('aC', new THREE.Float32BufferAttribute(bc, 3)); beamGeo.setAttribute('aS', new THREE.Float32BufferAttribute(bs, 4)); beamGeo.setAttribute('aJ', new THREE.Float32BufferAttribute(bj, 4)); beamGeo.setIndex(bi);
  const beamMat = new THREE.ShaderMaterial({ uniforms: U, transparent: true,
    vertexShader: `uniform float uT, uSnap; attribute vec3 aC; attribute vec4 aS, aJ; varying float vAge, vGone, vFlash;
      float hash(float n){ return fract(sin(n * 12.9898) * 43758.5453); }
      void main(){
        float k = clamp((uT - aS.y) / .26, 0., 1.), s = 1. - pow(1. - k, 3.), back = sin(k * 3.14159) * .5 * (1. - k), open = 1. - s - back; // 1 before the snap, a little under 0 just after it, then 0
        vec3 p = position;
        if (aS.w > 0.) p += vec3(aJ.y, 0., aJ.w) * (hash(aJ.x) - .5) * 2. * aS.w * open + vec3(0., (hash(aJ.x + 7.) - .5) * aS.w * open, 0.); // an edge wanders with the cloud until it snaps straight
        else p = aC + (p - aC) * (1. + .09 * open); // a box is drawn 9 percent large and closes onto the piece
        vAge = uT - aS.x; vGone = 1. - smoothstep(aS.z, aS.z + .24, uT); vFlash = exp(-max(uT - aS.y, 0.) / .22) * step(aS.y, uT);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.);
      }`,
    fragmentShader: `uniform vec3 uInk; uniform float uGone; varying float vAge, vGone, vFlash; void main(){ if (vAge < 0. || vGone < .004) discard; float head = exp(-vAge / .16); gl_FragColor = vec4(uInk * (.5 + 1.9 * head + 1.3 * vFlash), vGone * uGone); }` });
  const beams = new THREE.Mesh(beamGeo, beamMat); beams.frustumCulled = false; beams.renderOrder = 7; beams.layers.enable(1); G.add(beams);

  // ---------- the phone: our own slab, held in front of the camera, with what it sees on its screen ----------
  let hand = new THREE.Group(), finder = null, eye = null; const PW = .0735, PH = .1515, PD = .0094, FW = 384, FH = 792, wasNear = camera.near, wasFov = camera.fov;
  if (withPhone) {
    finder = new THREE.WebGLRenderTarget(FW, FH, { samples: 4 }); eye = new THREE.PerspectiveCamera(66, FW / FH, .1, 40); eye.layers.set(1); hand = makePhone({ PW, PH, PD, picture: finder.texture }); const { SW, SH, face } = hand.userData;
    // what a scanner draws over its picture: four corners, and a line that fills as the room is found
    const marks = [], bar = (x0, y0, x1, y1) => marks.push(x0, y0, 0, x1, y0, 0, x1, y1, 0, x0, y0, 0, x1, y1, 0, x0, y1, 0), X = SW / 2 - .0062, Y = SH / 2 - .0105, L = .0095, t2 = .0009;
    for (const sx of [-1, 1]) for (const [sy, lift] of [[-1, .008], [1, 0]]) { const x = sx * X, y = sy * Y + lift, [xa, xb] = sx > 0 ? [x - L, x] : [x, x + L], [ya, yb] = sy > 0 ? [y - L, y] : [y, y + L]; bar(xa, sy > 0 ? y - t2 : y, xb, sy > 0 ? y : y + t2); bar(sx > 0 ? x - t2 : x, ya, sx > 0 ? x : x + t2, yb); }
    const flat = (list) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(list, 3)); return g; }, over = (g, o) => { const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: new THREE.Color(INK), transparent: true, opacity: o, depthWrite: false, side: THREE.DoubleSide })); m.position.z = face + .0005; m.renderOrder = 8; return m; };
    const corners = over(flat(marks), 1), track = over(new THREE.PlaneGeometry(2 * X, .0011), .28), fill = over(new THREE.PlaneGeometry(2 * X, .0011).translate(X, 0, 0), 1); track.position.y = fill.position.y = -Y + .0015; fill.position.x = -X; fill.position.z += .0001; Object.assign(hand.userData, { corners, track, fill }); hand.add(corners, track, fill);
    hand.visible = false; v.scene.add(camera); camera.add(hand);
  }
  // the light of its screen on the floor: under where the phone is seen, wherever the camera stands
  const lampRay = new THREE.Vector3(), lampAt = new THREE.Vector3(); if (moon && withPhone) moon.children[1].onBeforeRender = (r, sc, cam) => { const s = moon.userData.U.uSpot.value; if (cam !== camera || !hand.visible) { s.z = 0; return; } lampAt.setFromMatrixPosition(camera.matrixWorld); lampRay.copy(hand.position).add(new THREE.Vector3(0, -PH * .66, 0)).applyMatrix4(camera.matrixWorld).sub(lampAt).normalize(); if (lampRay.y > -.05) { s.z = 0; return; } const d = Math.min(9, (G.position.y - lampAt.y) / lampRay.y); s.set(lampAt.x + lampRay.x * d - G.position.x, lampAt.z + lampRay.z * d - G.position.z, hand.userData.uOn.value * .034, .3 * d); };
  // what the phone sees is drawn into its screen just before the picture that shows it, so a held frame is whole too
  const eyeDir = new THREE.Vector3(), wasDraw = v.onDraw;
  const drawFinder = () => { if (!finder || !hand.visible || clock < T.wake) return; /* its screen is still off */ const r = v.renderer, a = (12 + (sweepAt(clock - 140) - A1) * .6) * rad, was = v.scene.background; eye.position.set(P.x - cx, F.baseY + P.y, P.z - cz); eyeDir.set(Math.sin(a), -.2, Math.cos(a)); eye.lookAt(eye.position.x + eyeDir.x, eye.position.y + eyeDir.y, eye.position.z + eyeDir.z); eye.updateMatrixWorld();
    v.scene.background = finderNight; const px = U.uPx.value; U.uPx.value = FH / (2 * Math.tan(33 * rad)); U.uBig.value = 1.9; U.uSoft.value = 0; const glowed = U.uHand.value.z; U.uHand.value.z = 0; r.setRenderTarget(finder); r.render(v.scene, eye); r.setRenderTarget(null); v.scene.background = was; U.uPx.value = px; U.uBig.value = 1; U.uSoft.value = 1; U.uHand.value.z = glowed; };
  const finderNight = new THREE.Color('#04060d');

  // ---------- the sizes: three small labels, real numbers from the file ----------
  const tagEls = tags ? tags3.filter(Boolean).map((g, n) => { const el = document.createElement('span'); el.className = 'size'; el.textContent = g.text; el.dataset.kind = g.kind; tags.append(el); return { ...g, el, n, w: new THREE.Vector3() }; }) : [];
  const placeTags = () => { const c = v.renderer.domElement, w = c.clientWidth, h = c.clientHeight, i = inset(); for (const g of tagEls) { const on = clock >= T.tags[g.n] && clock < T.pull + 200 && !(narrow() && g.kind !== 'piece'); g.el.classList.toggle('on', on); if (!on) continue; g.w.copy(g.at).add(G.position).project(camera); g.half ??= g.el.offsetWidth / 2;
    const x = clamp((g.w.x + 1) / 2 * w, i.left + g.half + 10, w - i.right - g.half - 10), y = clamp((1 - g.w.y) / 2 * h, i.top + 34, h - i.bottom - 8); g.el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`; } };
  v.onDraw = () => { wasDraw?.(); placeTags(); };

  // ---------- the house's own parts, as build.js moves them ----------
  const parts = [], add = (at, ms, ease, set) => parts.push({ at, ms, ease, set, v: -2 });
  const ink = new THREE.MeshBasicMaterial({ color: new THREE.Color(INK).multiplyScalar(1.5), transparent: true, depthWrite: false, side: THREE.DoubleSide });
  const dist = (r) => Math.hypot(r.centre[0] - R.centre[0], r.centre[1] - R.centre[1]) + (all.find((o) => o.r === r).f === F ? 0 : 6), byNear = all.map((o) => o.r).sort((a, c) => dist(a) - dist(c));
  const lines = byNear.map((r) => { const m = outline(r.room.poly, ink); all.find((o) => o.r === r).f.group.add(m); return m; });
  const above = (r) => floors.indexOf(all.find((o) => o.r === r).f) - floors.indexOf(F); const roomAt = []; let nHere = 0, nUp = 0;
  byNear.forEach((r, n) => { const line = lines[n], c = r.centre, at = above(r) > 0 ? T.upper + 140 + nUp++ * T.upperGap : T.line + nHere++ * T.lineGap; roomAt.push(at);
    add(at, T.lineMs, E.lin, (u) => { line.visible = u > 0; line.geometry.setDrawRange(0, Math.floor(u * line.userData.count / 6) * 6); });
    add(at + T.lineMs - 60, T.floorMs, E.glide, (u) => { r.mesh.visible = u > 0; r.mesh.scale.set(Math.max(.001, u), 1, Math.max(.001, u)); r.mesh.position.set(c[0] * (1 - u), 0, c[1] * (1 - u)); }); });
  floors.forEach((f, k) => add(T.walls + k * T.wallsStep, T.wallsMs, E.pop, (u) => { for (const m of [f.wallMesh, f.glassMesh]) { m.visible = u > 0; m.scale.y = Math.max(.001, u); } }));
  add(T.walls, 650, E.lin, (u) => { ink.opacity = 1 - u; });
  if (v.strings) add(T.walls + 300, 320, E.glide, (u) => { v.strings.visible = u > .01; v.strings.material.opacity = v.stringsOn * u; });
  for (const { p } of dropList) { const y = p.position.y, at = dropAt.get(p); // down from 0.35 m, a little small, and it lands with a give
    add(at, T.thing, E.pop, (u) => { p.visible = u > 0; p.position.y = y + .35 * (1 - u); const s = .6 + .4 * u; p.scale.set(s, s, s); });
    add(at + T.thing - 40, 260, E.lin, (u) => { if (!p.visible) return; const q = u <= 0 || u >= 1 ? 0 : u < .25 ? u / .25 : 1 - E.snap((u - .25) / .75); p.scale.set(1 + .045 * q, 1 - .07 * q, 1 + .045 * q); }); }
  floors.forEach((f, k) => { if (k <= floors.indexOf(F)) return; const y = f.group.position.y, slab = f.group.children.find((o) => o.isMesh && o.material === v.mats.slab), at = T.upper + (k - floors.indexOf(F) - 1) * 160;
    add(at, T.upperMs, E.glide, (u) => { f.group.visible = u > 0; slab?.scale.set(Math.max(.001, u), Math.max(.001, u), Math.max(.001, u)); }); add(at, 900, E.travel, (u) => { f.group.position.y = y + .25 * (1 - u); }); }); // until then the room is under the open night, with no shadow in it that nobody can explain
  // a lamp strikes: a first glimmer, a held breath, then far past full, and it settles to exactly the level the house rests at. How much of the house is lit is kept for the page (onLight)
  const lv = new Float32Array(glow.length + 1);
  glow.forEach((r, n) => add(T.lights + n * T.lampGap, T.lamp, E.strike, (u) => { lv[n] = u; v.level(r.room.id, u); }));
  add(lastAt, T.lastLamp, E.strike, (u) => { lv[glow.length] = u; v.level(R.room.id, u); }); // the room that was scanned lights last
  // dust in the new light: a breath of motes round each lamp as it strikes, gone before the film rests. One Points a floor, in that floor's own coordinates
  const motes = []; { const struck = new Map(glow.map((r, n) => [r, T.lights + n * T.lampGap])); struck.set(R, lastAt); U.uEnd.value = T.end / 1000;
    const moteMat = new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `uniform float uT, uPx, uDpr, uEnd; attribute vec3 aO, aC; attribute vec4 aM; varying float vA; varying vec3 vC;
        void main(){ float age = uT - aM.x, s = aM.y * 6.2832;
          vec3 p = position + aO * (.5 + .5 * (1. - exp(-age * 1.5))) + vec3(sin(s + uT * .9), 0., cos(s * 1.7 + uT * .7)) * .05 + vec3(0., .1 * age, 0.);
          vec4 mv = modelViewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * mv; float px = aM.z * uPx / -mv.z, least = 1.5 * uDpr; gl_PointSize = max(px, least);
          vA = step(0., age) * smoothstep(0., .16, age) * (1. - smoothstep(.9, 2.4, age)) * (1. - smoothstep(uEnd - .7, uEnd - .05, uT)) / (1. + dot(aO, aO) * 3.) * (.5 + .5 * sin(s * 3. + uT * 4.)) * min(1., px / least + .45); vC = aC; }`,
      fragmentShader: 'varying float vA; varying vec3 vC; void main(){ float d = length(gl_PointCoord - .5); if (d > .5 || vA < .004) discard; gl_FragColor = vec4(vC * smoothstep(.5, .1, d) * vA * 3.6, 1.); }' });
    for (const f of floors) { const mp = [], mo = [], mm = [], mc = [], here3 = []; for (const r of f.rooms) for (const p of r.pieces) { if (!p.visible) continue; for (const s of p.userData.sources) { if (s.kind !== 'lamp') continue; const a = s.point.userData.at, n = Math.round(44 * Math.min(1.4, s.power || 1)); here3.push({ at: a, colour: s.colour, t0: struck.get(r) / 1000 + .11, power: r === R ? 1.15 : .9 });
          for (let k = 0; k < n; k++) { const th = rand() * 6.2832, ph = Math.acos(2 * rand() - 1), rr = .12 + .62 * Math.cbrt(rand()); mp.push(a.x, a.y, a.z); mo.push(rr * Math.sin(ph) * Math.cos(th), rr * Math.cos(ph) * .7 - .1, rr * Math.sin(ph) * Math.sin(th)); mm.push((struck.get(r) + 90 + rand() * 260) / 1000, rand(), .03 + .045 * rand() * rand(), 0); mc.push(s.colour.r, s.colour.g, s.colour.b); } } }
      if (!mp.length) continue; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(mp, 3)); g.setAttribute('aO', new THREE.Float32BufferAttribute(mo, 3)); g.setAttribute('aM', new THREE.Float32BufferAttribute(mm, 4)); g.setAttribute('aC', new THREE.Float32BufferAttribute(mc, 3));
      const m = new THREE.Points(g, moteMat); m.frustumCulled = false; m.renderOrder = 6; m.visible = false; f.group.add(m); motes.push(m); const k3 = makeStrikes(here3, { u: U, haze }); k3.visible = false; f.group.add(k3); motes.push(k3); } motes.mat = moteMat; }

  // ---------- the camera: inside the room behind the phone, then one move out and up to the house view ----------
  const endPose = { az: view.az, el: view.el, dist: view.dist, target: view.target.clone(), pan: view.pan.clone() };
  const look = new THREE.Vector3(mix(near[0], far[0], .6) - cx, F.baseY + .98, mix(near[1], far[1], .62) - cz), stand = new THREE.Vector3(near[0] - 1.25 - cx, F.baseY + 1.62, near[1] - 1.1 - cz); // what it looks at, and where it stands: at the open corner, at eye height
  const d0 = stand.clone().sub(look), POV = { az: Math.atan2(d0.x, d0.z) / rad, el: Math.asin(d0.y / d0.length()) / rad, dist: d0.length() }, right = new THREE.Vector3(Math.cos(POV.az * rad), 0, -Math.sin(POV.az * rad));
  POV.az = endPose.az + ((((POV.az - endPose.az) % 360) + 540) % 360 - 180);
  const fovIn = () => (narrow() ? 49 : 42), tmp = new THREE.Vector3(), back = { az: 0, el: 0, k: 0, at: 0 }; // back: how far the visitor had turned the house when the scroll bar took the film up again; it eases out in 450 ms
  function cameraAt(t) {
    const u = clamp((t - T.pull) / T.pullMs), e = E.travel(u), follow = (mix(A0, A1, .5) - sweepAt(t - 240)) / 56, push = E.pan(clamp((t - T.sweep) / (T.pull - T.sweep))); // it turns after the phone, a quarter second late, and leans in while the room is found
    const f0 = fovIn(), fov = 2 * Math.atan(Math.tan(f0 * rad / 2) * Math.pow(Math.tan(wasFov * rad / 2) / Math.tan(f0 * rad / 2), e)) / rad;
    tmp.copy(look).addScaledVector(right, follow * (narrow() ? .32 : .5) * (1 - e)); view.target.lerpVectors(tmp, endPose.target, e);
    const drift = 1 - E.pan(clamp((t - T.pull) / (T.end - T.pull))); // the move does not stop dead: a last slow turn carries on under the lamps and comes to rest with the light
    view.az = mix(POV.az + follow * 3.2, endPose.az + 7 * drift, e); view.el = mix(POV.el - .8 * push, endPose.el, e); view.dist = (POV.dist - .42 * push) * Math.pow(endPose.dist * (1 + .05 * drift) / (POV.dist - .42), e); view.pan.copy(endPose.pan).multiplyScalar(e);
    if (back.k > 0) { const now = performance.now(); back.k = Math.max(0, back.k - (now - back.at) / 450); back.at = now; const e2 = E.glide(1 - back.k); view.az += back.az * (1 - e2); view.el += back.el * (1 - e2); }
    const near = t < T.lower + T.lowerMs + 40 ? .1 : wasNear; if (camera.fov !== fov || camera.near !== near) { camera.fov = fov; camera.near = near; camera.updateProjectionMatrix(); }
    U.uPx.value = v.renderer.domElement.height / (2 * Math.tan(fov * rad / 2)); U.uDpr.value = v.renderer.getPixelRatio();
  }
  function phoneAt(t) {
    if (!withPhone) return; const on = t < T.lower + T.lowerMs; hand.visible = on; if (!on) return;
    const up = E.pop(clamp((t - T.rise) / T.riseMs)), down = E.fall(clamp((t - T.lower) / T.lowerMs)), a = sweepAt(t), turn = (mix(A0, A1, .5) - a) / 56, n = narrow(), f = fovIn();
    const c = v.renderer.domElement, i = inset(), freeH = clamp((c.clientHeight - i.top - i.bottom) / c.clientHeight, .3, 1), freeW = clamp((c.clientWidth - i.left - i.right) / c.clientWidth, .3, 1), z = (n ? -.52 : -.56) / Math.max(.72, Math.sqrt(freeH)), halfH = Math.abs(z) * Math.tan(f * rad / 2), halfW = halfH * camera.aspect, sway = Math.sin(t / 1000 * 2.7) * .0022 + Math.sin(t / 1000 * 1.7 + 1) * .0016;
    hand.position.set(clamp(turn, -1.1, 1.1) * Math.min(halfW * freeW * .34, .1), -halfH * freeH * (n ? .3 : .44) - (1 - up) * halfH * 1.6 - down * halfH * 1.9 + sway, z);
    hand.rotation.set(-.2 + .05 * Math.sin(t / 1000 * 1.3) * up - .5 * down + .35 * (1 - up), -turn * .42, turn * -.05 + sway * 6, 'YXZ');
    const wake = clamp((t - T.wake) / 380); hand.userData.uOn.value = .1 + 2.3 * E.glide(wake); const m = hand.userData, found = clamp((t - T.look) / (T.snap - T.look)), near = clamp((t - T.snap) / 260); m.uSeen.value = found; U.uHand.value.set(hand.position.x / halfW * Math.abs(z) / Math.abs(hand.position.z), hand.position.y / halfH, .75 * E.glide(wake) * (1 - down), camera.aspect);
    m.corners.material.opacity = E.glide(clamp((t - T.wake - 120) / 300)); m.corners.scale.setScalar(1.12 - .12 * E.pop(clamp((t - T.wake - 120) / 360)) - .05 * Math.sin(Math.PI * near)); // the corners close in as it finds its picture, and once more at the snap
    m.track.material.opacity = .28 * m.corners.material.opacity; m.fill.material.opacity = m.corners.material.opacity; m.fill.scale.x = Math.max(.001, E.pan(found));
  }

  // ---------- the clock ----------
  let clock = 0, over = false, dead = false, held = null, said = '', drawable = true, litWas = -1;
  const caption = (t) => (t < T.sweep ? 'Hold up your iPhone' : t < T.snap ? 'LiDAR measures as it turns' : t < T.pull ? 'Walls, windows and every piece, in metres' : t < T.walls ? 'Room by room, the whole house' : t < T.things ? 'The walls go up' : t < T.dark ? 'The furniture moves in' : 'Lights on');
  const beat = (t) => (t < T.snap ? 0 : t < T.pull ? 1 : t < T.dark ? 2 : 3);
  function at(t) {
    clock = t = clamp(t, 0, T.end); if (t < T.dark + 60) v.renderer.shadowMap.needsUpdate = true;
    for (const p of parts) { const u = t <= p.at ? 0 : t >= p.at + p.ms ? 1 : p.ease((t - p.at) / p.ms); if (u !== p.v) { p.v = u; p.set(u); } }
    U.uT.value = t / 1000; U.uDim.value = mix(1, .5, clamp((t - T.snap) / 500)); U.uGone.value = 1;
    if (moon) moon.userData.level(.14 * E.glide(clamp((t - 240) / 760)) * (1 - clamp((t - T.pull) / 900)));
    grain.material.uniforms.uK.value = mix(.0034, .0017, clamp((t - T.pull) / 2000)) * (1 - clamp((t - T.end + 900) / 800)) * clamp((t - 240) / 260); grain.visible = t > 240 && t < T.end - 100; /* a graphics chip that was asleep draws its first quarter of a second slowly: nothing is asked of it there that the fading still would hide */ if (t >= T.lower + T.lowerMs) U.uHand.value.z = 0;
    const lightsOn = t > T.lights; for (const m of motes) m.visible = lightsOn && t < T.end;
    { let sum = 0; for (let k = 0; k < glow.length; k++) sum += Math.min(1, lv[k]); const lit = glow.length ? .62 * sum / glow.length + .38 * Math.min(1, lv[glow.length]) : Math.min(1, lv[0]); let flash = 0; for (let k = 0; k <= glow.length; k++) { const age = (t - (k < glow.length ? T.lights + k * T.lampGap : lastAt) - 110) / 1000; if (age > 0) flash += (k < glow.length ? .3 : .75) * Math.min(1, age / .07) * Math.exp(-age * 3.4); } flash = Math.min(1, flash) * (1 - clamp((t - T.end + 500) / 450)); const both = lit + flash * 9; if (both !== litWas) { litWas = both; onLight(lit, flash); } }
    cameraAt(t); phoneAt(t); if (drawable) drawFinder(); const c = caption(t); if (c !== said) { said = c; say(c, beat(t)); }
  }
  // 17: the film rests without being thrown away: everything it added is hidden (no draw calls), the camera is the showroom's, the house settles. wake() takes it up again
  function toRest() { if (over || dead) return; api.pause(); at(T.end); over = true; G.visible = false; for (const m of lines) m.visible = false; for (const m of motes) m.visible = false; hand.visible = false; for (const g of tagEls) g.el.classList.remove('on');
    camera.fov = wasFov; camera.near = wasNear; camera.updateProjectionMatrix(); view.az = endPose.az; view.el = endPose.el; view.dist = endPose.dist; view.target.copy(endPose.target); view.pan.copy(endPose.pan);
    v.renderer.shadowMap.needsUpdate = true; if (held) v.steer(false); held = null; v.invalidate(); }
  function wake() { if (!over || dead) return; over = false; const d = (((view.az - endPose.az) % 360) + 540) % 360 - 180; Object.assign(back, { az: d, el: view.el - endPose.el, k: Math.abs(d) > .01 ? 1 : 0, at: performance.now() }); G.visible = true; for (const p of parts) p.v = -2; said = ''; }
  function end() { // the film is thrown away: the page is leaving, or a new film is wanted
    if (dead) return; if (!over) toRest(); dead = true; drawable = false; v.onDraw = wasDraw; for (const g of tagEls) g.el.remove(); for (const m of motes) { m.removeFromParent(); m.geometry.dispose(); m.material.dispose(); } G.traverse((o) => { if (o.isMesh || o.isPoints) { o.geometry.dispose(); o.material.dispose(); } }); for (const t of made) t.dispose();
    for (const m of lines) { m.removeFromParent(); m.geometry.dispose(); } ink.dispose(); v.scene.remove(G); dotGeo.dispose(); dotMat.dispose(); beamGeo.dispose(); beamMat.dispose();
    if (withPhone) { camera.remove(hand); v.scene.remove(camera); hand.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } }); finder.dispose(); }
  }
  const api = {
    T, at, end, rest: toRest, wake, get time() { return clock; }, get over() { return over; }, beat, caption,
    // 19: when each thing happens, for the sound (foley.js): the dots found, in order, the lines, the boxes closing, rooms, floors, pieces and lamps
    marks: () => ({ T, dots: Float32Array.from({ length: par.length / 4 }, (_, k) => par[k * 4] * 1000).sort(), ...mark, tags: T.tags, rooms: roomAt.sort((a, c) => a - c), slabs: floors.slice(floors.indexOf(F) + 1).map((_, k) => T.upper + k * 160), things: dropList.map(({ p }) => { const i = p.userData.item; return [dropAt.get(p), i.w * i.d * i.h || .05]; }), lamps: [...glow.map((_, n) => T.lights + n * T.lampGap), lastAt] }),
    counts: { dots: pos.length / 3, beamTris: bi.length / 3, pieces: pieces.length, rooms: all.length },
    // every buffer and shader goes to the graphics card before the first frame, as build.js does
    warm() { at(T.sweep + T.sweepMs * .6); v.liveOnce(); at(T.things + 300); v.liveOnce(); at(T.end - 900); v.liveOnce(); at(0); v.liveOnce(); const gl = v.renderer.getContext(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)); },
    // play from `from` ms to the end, in real time; resolves when it rests, or when pause() stops it
    play(from = clock) {
      if (dead) return Promise.resolve(true); if (over) wake(); api.pause(); held ??= v.steer(true);
      return new Promise((ok) => { let live = true; api.stop = (quiet) => { if (!live) return; live = false; v.halt(); if (quiet && v.hush) v.hush(); else v.invalidate(); ok(false); }; // quiet: out of view, so not even the soft shadows are finished
        at(from);
        v.tween(Math.max(1, T.end - from), (u) => at(from + (T.end - from) * u), { ease: (u) => u, done: () => { live = false; api.stop = null; ok(true); } }); });
    },
    pause(quiet = false) { api.stop?.(quiet); api.stop = null; },
    seek(t) { if (dead) return; if (over) wake(); api.pause(); held ??= v.steer(true); at(t); v.invalidate(); },
    // the end pose is taken again when the window changes shape
    refit() { if (dead) return; if (over) { view.az = endPose.az; view.el = endPose.el; v.fitNow(); endPose.dist = view.dist; endPose.target.copy(view.target); endPose.pan.copy(view.pan); v.invalidate(); return; } const f = camera.fov; camera.fov = wasFov; camera.updateProjectionMatrix(); view.az = endPose.az; view.el = endPose.el; /* 18: the angle it will rest at, not the one the film is passing through */ v.fitNow(); Object.assign(endPose, { az: view.az, el: view.el, dist: view.dist }); endPose.target.copy(view.target); endPose.pan.copy(view.pan); camera.fov = f; at(clock); v.invalidate(); },
  };
  return api;
}

// Frame time of the film: its frames in order, one after another, `rounds` times over. Every frame ends in a pixel read, so its time is everything the processor
// and the graphics card did for it, on performance.now(). The page's own words (labels, hairlines) are moved too.
export async function benchFilm(v, film, n = 360, rounds = 3) {
  const gl = v.renderer.getContext(), px = new Uint8Array(4), read = () => { v.renderer.setRenderTarget(null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); }, ms = []; let calls = 0;
  for (let k = 0; k < rounds; k++) for (let i = 0; i < n; i++) { if (i % 60 === 0) await new Promise((ok) => setTimeout(ok, 20)); read(); const t0 = performance.now(); film.at(film.T.end * i / (n - 1)); v.liveOnce(); v.onDraw?.(); read(); ms.push(performance.now() - t0); calls = Math.max(calls, v.stat.calls); }
  const s = [...ms].sort((a, c) => a - c), at = (q) => +s[Math.floor(q * (s.length - 1))].toFixed(2); return { frames: s.length, median: at(.5), p95: at(.95), worst: at(1), over: +(100 * s.filter((x) => x > 8.3).length / s.length).toFixed(2), calls, px: [v.renderer.domElement.width, v.renderer.domElement.height] };
}
