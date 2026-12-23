// Material and light for the landing film (brief 18): the phone as metal and glass, the moonlight you can see in the air, the lamps as they strike, and the grain.
// Everything here is drawn into the same half-float picture as the house, before house.js's own finish (bloom, tone curve), so a value over 1 glows by itself and three.js's
// post-processing files are not needed. Nothing here is on when the house rests: that picture is house.js's alone.
import { THREE } from '../house.js';
const mix = (a, b, u) => a + (b - a) * u, add = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending };

// ---------- the studio the phone is lit in: a dark room, a tall window in front of it, a big cool light on its left and a big warm lamp on its right ----------
// r: where a ray goes after it leaves the surface; x right, y up, z towards the viewer. soft: how rough the surface is
const STUDIO = `
  float box(vec3 r, vec3 c, vec2 h, float soft, out vec2 q){ float t = dot(r, c); vec3 u = normalize(vec3(c.z, 0., -c.x)), v = cross(c, u); q = vec2(dot(r, u), dot(r, v)) / max(t, .001); vec2 e = smoothstep(h + soft, h - soft, abs(q)); return e.x * e.y * step(.02, t); }
  vec3 studio(vec3 r, float soft, float side){ vec2 q; float f = .5 + .5 * r.y; // side: how much of the two big side lights this surface shows. The flat of the glass shows little, or it would turn into a coloured card
    vec3 c = mix(vec3(.012, .016, .04), vec3(.05, .075, .17), f * f);
    vec3 k = normalize(vec3(.06, .26, 1.)); float w = box(r, k, vec2(9.), .01, q); q.x += q.y * .42; vec2 e = smoothstep(vec2(.15, .27) + .03 + soft, vec2(.15, .27) - .03 - soft, abs(q)), m = smoothstep(vec2(.004), vec2(.03 + soft), abs(q + vec2(.0, .02)));
    c += vec3(.5, .7, 1.) * 5.2 * w * e.x * e.y * mix(.12, 1., m.x * m.y) * (.75 + 1.1 * q.y);                         // the window, leaning, with its bars: this is the light that crosses the glass as the phone turns
    c += vec3(.36, .56, 1.) * 2.6 * side * box(r, normalize(vec3(-1., .22, .16)), vec2(1.1, 1.3), .5 + soft, q);       // the night on its left
    c += vec3(1., .5, .16) * 4.6 * side * box(r, normalize(vec3(1., .1, .06)), vec2(1., .95), .5 + soft, q);           // a warm lamp on its right
    c += vec3(.75, .85, 1.) * 2.2 * side * box(r, normalize(vec3(-.15, 1., .2)), vec2(1.4, .5), .4 + soft, q);         // a strip above
    return c; }`;

// The body: one outline swept round a rounded side, from the glass at the front to the back, every normal true, so a light runs along the edge in one line and never breaks into facets.
function sweep(w, h, r, d, rim) { // rim: how round the side is
  const ring = [], per = 14; for (const [sx, sy, a0] of [[1, 1, 0], [-1, 1, 90], [-1, -1, 180], [1, -1, 270]]) for (let k = 0; k <= per; k++) { const a = (a0 + 90 * k / per) * Math.PI / 180; ring.push([sx * (w / 2 - r) + Math.cos(a) * (r - rim), sy * (h / 2 - r) + Math.sin(a) * (r - rim), Math.cos(a), Math.sin(a)]); }
  const prof = []; for (let k = 0; k <= 12; k++) { const a = mix(90, 0, k / 12) * Math.PI / 180; prof.push([a, d / 2 - rim]); } for (let k = 0; k <= 8; k++) { const a = mix(0, -90, k / 8) * Math.PI / 180; prof.push([a, -d / 2 + rim]); }
  const pos = [], nor = [], ang = [], ix = [], n = ring.length;
  for (const [a, z] of prof) for (const [x, y, nx, ny] of ring) { const c = Math.cos(a), s = Math.sin(a); pos.push(x + nx * rim * c, y + ny * rim * c, z + rim * s); nor.push(nx * c, ny * c, s); ang.push(a); }
  for (let j = 0; j < prof.length - 1; j++) for (let i = 0; i < n; i++) { const a = j * n + i, b = j * n + (i + 1) % n, c = a + n, e = b + n; ix.push(a, c, b, b, c, e); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('aA', new THREE.Float32BufferAttribute(ang, 1)); g.setIndex(ix); return g;
}
export const slab = (w, h, r) => { const s = new THREE.Shape(), q = (x, y, a, b) => s.absarc(x, y, r, a, b, false); s.moveTo(w / 2, -h / 2 + r); q(w / 2 - r, h / 2 - r, 0, Math.PI / 2); q(-w / 2 + r, h / 2 - r, Math.PI / 2, Math.PI); q(-w / 2 + r, -h / 2 + r, Math.PI, Math.PI * 1.5); q(w / 2 - r, -h / 2 + r, Math.PI * 1.5, Math.PI * 2); const g = new THREE.ShapeGeometry(s, 12), p = g.attributes.position, uv = g.attributes.uv; for (let k = 0; k < p.count; k++) uv.setXY(k, p.getX(k) / w + .5, p.getY(k) / h + .5); return g; };

const EYE = 'varying vec3 vN, vP; varying vec2 vUv; void main(){ vUv = uv; vN = normalize(normalMatrix * normal); vec4 p = modelViewMatrix * vec4(position, 1.); vP = p.xyz; gl_Position = projectionMatrix * p; }';
// picture: what the phone sees. Returns the pieces the film moves: the screen's level, the light it gives, and how the glass is set
export function makePhone({ PW, PH, PD, picture }) {
  const g = new THREE.Group(), R = .0115, RIM = .0037, uOn = { value: 0 }, uSeen = { value: 0 }, face = PD / 2;
  const body = new THREE.Mesh(sweep(PW, PH, R, PD, RIM), new THREE.ShaderMaterial({
    vertexShader: 'attribute float aA; varying vec3 vN, vP; varying float vA; void main(){ vA = aA; vN = normalize(normalMatrix * normal); vec4 p = modelViewMatrix * vec4(position, 1.); vP = p.xyz; gl_Position = projectionMatrix * p; }',
    fragmentShader: `varying vec3 vN, vP; varying float vA; ${STUDIO} void main(){ vec3 n = normalize(vN), v = normalize(vP), r = reflect(v, n); float f = pow(1. - clamp(-dot(v, n), 0., 1.), 5.);
      vec3 metal = studio(r, .1, 1.) * mix(vec3(.56, .55, .56), vec3(1.), f), glass = studio(r, 0., 1.) * (.05 + .95 * f) + vec3(.002, .003, .006); // titanium to where the glass begins, then the glass's own rounded edge
      metal *= smoothstep(-.02, .3, -dot(v, n)); float k = smoothstep(.98, 1.0, vA), seam = smoothstep(.03, .0, abs(vA - .97)); vec3 c = mix(metal, glass, k) * (1. - .85 * seam); gl_FragColor = vec4(c, 1.); }` }));
  const lid = new THREE.Mesh(slab(PW - 2 * RIM + .0004, PH - 2 * RIM + .0004, R - RIM + .0002), new THREE.MeshBasicMaterial({ color: '#010206' })); lid.position.z = face + .00002;
  const SW = PW - .0068, SH = PH - .0068, screen = new THREE.Mesh(slab(SW, SH, .0078), new THREE.ShaderMaterial({ uniforms: { t: { value: picture }, uOn },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: 'uniform sampler2D t; uniform float uOn; varying vec2 vUv; void main(){ vec2 e = abs(vUv - .5) * 2.; vec3 c = texture2D(t, vUv).rgb; float edge = 1. - .5 * pow(max(e.x, e.y), 6.); gl_FragColor = vec4(c * uOn * edge + vec3(.0012, .002, .0055) * uOn, 1.); }' })); screen.position.z = face + .0002;
  // the glass over all of it: only what it reflects. The normal bends towards the rim, as the edge of a sheet of glass does, so the window slides, stretches and leaves
  const gw = PW - 2 * RIM + .0004, gh = PH - 2 * RIM + .0004, sheen = new THREE.Mesh(slab(gw, gh, R - RIM + .0002), new THREE.ShaderMaterial({ ...add, vertexShader: EYE,
    fragmentShader: `varying vec3 vN, vP; varying vec2 vUv; ${STUDIO} void main(){ vec2 e = (vUv - .5) * 2., b = e * vec2(.05, .07) + sign(e) * pow(abs(e), vec2(18., 34.)) * .34; vec3 n = normalize(vN + vec3(b, 0.)), v = normalize(vP), r = reflect(v, n);
      float f = .045 + .955 * pow(1. - clamp(-dot(v, n), 0., 1.), 5.); float rim = max(pow(abs(e.x), 14.), pow(abs(e.y), 30.)); gl_FragColor = vec4(studio(r, 0., mix(.022, .85, rim)) * f, 1.); }` })); sheen.position.z = face + .0007; sheen.renderOrder = 9;
  // two keys on its right side: two short bars that catch the lamp
  for (const [y, len] of [[.03, .017], [-.002, .009]]) { const key = new THREE.Mesh(sweep(.0016, len, .0008, .0032, .0006), body.material); key.position.set(PW / 2 + .0002, y, -.0004); g.add(key); }
  // behind it: the dark it puts on the cloud, and the light its screen throws round it. One picture, laid just behind the slab
  const aura = new THREE.Mesh(new THREE.PlaneGeometry(PW * 5, PH * 2.9), new THREE.ShaderMaterial({ uniforms: { uOn, uSeen, half2: { value: new THREE.Vector2(PW / 2, PH / 2) }, size: { value: new THREE.Vector2(PW * 5, PH * 2.9) } }, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `uniform float uOn, uSeen; uniform vec2 half2, size; varying vec2 vUv; float d(vec2 p, vec2 h, float r){ vec2 q = abs(p) - h + r; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r; }
      void main(){ vec2 p = (vUv - .5) * size, m = vUv * (1. - vUv) * 4.; float in2 = smoothstep(0., .5, m.x) * smoothstep(0., .5, m.y), s = d(p + vec2(.0, .012), half2, .012), a = .82 * exp(-pow(max(s + .004, 0.) / .02, 2.) * 1.2), h = d(p, half2, .012);
        vec3 glow = vec3(.3, .5, 1.) * (.05 + .1 * uSeen) * exp(-max(h, 0.) / .017) * uOn * .42; gl_FragColor = vec4(glow * in2, a * in2); }` })); aura.position.z = -PD; aura.renderOrder = 7.5;
  g.add(body, lid, screen, sheen, aura); g.userData = { uOn, uSeen, SW, SH, face }; return g;
}

// ---------- moonlight: a window's light in the air of a dark room, and where it lands ----------
// Where a point of the room is in the window's light: a, b across and up the window (-1 to 1 is glass), s how far the light has come. All three are straight lines along a ray, so the ray's way through the light is found once and then walked
const PANES = `uniform vec3 W, U, N, L; uniform vec2 half2; uniform float uK, uT, uDpr;
  vec3 at3(vec3 p){ float s = dot(p - W, N) / dot(L, N); vec3 q = p - L * s; return vec3(dot(q - W, U) / half2.x, (q.y - W.y) / half2.y, s); }
  float panes(vec2 ab, float soft){ vec2 e = smoothstep(vec2(1. + soft), vec2(1. - soft), abs(ab)), m = smoothstep(vec2(.03), vec2(.05 + soft * .9), abs(ab)); return e.x * e.y * mix(1., m.x * m.y, .9); }
  float beam(vec3 q){ float w = .035 + q.z * .02, up = smoothstep(-.92 - w, -.92 + w, q.y) * smoothstep(-.12 + w, -.12 - w, q.y); return up * (smoothstep(.1 - w, .1 + w, q.x) * smoothstep(.62 + w, .62 - w, q.x) + .3 * smoothstep(-.8 - w, -.8 + w, q.x) * smoothstep(-.35 + w, -.35 - w, q.x)) * exp(-q.z * .3); }`; // beam (19): what of it shows in the air. All of the window's light made a bank of fog behind the phone; this is one clear-edged blade from its lower half to the floor, and a faint second beside it
// w: { p: [x, y, z] the middle of the window, u, n, half: [w, h], dir: the way the light goes }. Group coordinates, the floor at 0
export function makeMoon({ w, haze, u: shared, rand }) {
  const g = new THREE.Group(), U = { W: { value: w.p }, U: { value: w.u }, N: { value: w.n }, L: { value: w.dir }, half2: { value: new THREE.Vector2(...w.half) }, uK: { value: 0 }, uT: shared.uT, uDpr: shared.uDpr, uHaze: { value: haze }, cam: { value: new THREE.Vector3() }, uSpot: { value: new THREE.Vector4(0, 0, 0, 1) } };
  const reach = (y) => (w.p.y + w.half[1] * y) / -w.dir.y, corner = (x, y, s) => new THREE.Vector3().copy(w.p).addScaledVector(w.u, x * w.half[0] * 1.12).add(new THREE.Vector3(0, y * w.half[1] * 1.12, 0)).addScaledVector(w.dir, s);
  // the volume: from the window to the floor, drawn from its far faces, so the phone in front of it still covers it
  const cs = [[-1, -1], [1, -1], [1, 1], [-1, 1]], v0 = [...cs.map(([x, y]) => corner(x, y, .02)), ...cs.map(([x, y]) => corner(x, y, Math.max(.05, reach(y * 1.12) - .01)))], vol = new THREE.BufferGeometry(); vol.setAttribute('position', new THREE.Float32BufferAttribute(v0.flatMap((v) => [v.x, v.y, v.z]), 3)); vol.setIndex([0, 1, 2, 0, 2, 3, 4, 6, 5, 4, 7, 6, 0, 5, 1, 0, 4, 5, 1, 6, 2, 1, 5, 6, 2, 7, 3, 2, 6, 7, 3, 4, 0, 3, 7, 4]);
  const flip = () => { const e = v0, n = new THREE.Vector3().subVectors(e[1], e[0]).cross(new THREE.Vector3().subVectors(e[2], e[0])); return n.dot(w.dir) > 0; };
  const shaft = new THREE.Mesh(vol, new THREE.ShaderMaterial({ ...add, uniforms: U, side: flip() ? THREE.FrontSide : THREE.BackSide,
    vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `${PANES} uniform sampler2D uHaze; uniform vec3 cam; varying vec3 vP;
      void main(){ vec3 d = vP - cam; float len = length(d); d /= len; vec3 a = at3(cam), b = at3(cam + d) - a; float t0 = .05, t1 = len;
        for (int k = 0; k < 2; k++) { float o = k == 0 ? a.x : a.y, e = k == 0 ? b.x : b.y, p = (-1.1 - o) / e, q = (1.1 - o) / e; t0 = max(t0, min(p, q)); t1 = min(t1, max(p, q)); } { float p = -a.z / b.z; if (b.z > 0.) t0 = max(t0, p); else t1 = min(t1, p); }
        if (t1 <= t0) discard; float j = fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy / uDpr), vec2(.06711056, .00583715))) + floor(uT * 24.) * .618), dt = (t1 - t0) / 10., sum = 0.;
        for (int k = 0; k < 10; k++) { float t = t0 + (float(k) + j) * dt; vec3 p = cam + d * t, q = a + b * t; float h = texture2D(uHaze, p.xz * .16 + vec2(p.y * .21 + uT * .012, p.y * -.13 - uT * .009)).r, h2 = texture2D(uHaze, p.zy * .45 + vec2(uT * -.02, uT * .013)).r; sum += beam(q) * (.55 + .5 * h + .35 * h2); }
        gl_FragColor = vec4(vec3(.36, .56, 1.) * sum * dt * uK, 1.); }` })); shaft.renderOrder = 4.5; shaft.frustumCulled = false;
  // where it lands: the same panes on the floor, and beside them the light of the phone's own screen (uSpot: where, how strong, how wide)
  const land = new THREE.Mesh(new THREE.PlaneGeometry(16, 16).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ ...add, uniforms: U,
    vertexShader: 'varying vec3 vP; void main(){ vP = (modelMatrix * vec4(position, 1.)).xyz - (modelMatrix * vec4(0., 0., 0., 1.)).xyz + POS; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }'.replace('POS', `vec3(${w.p.x.toFixed(3)}, .006, ${w.p.z.toFixed(3)})`),
    fragmentShader: `${PANES} uniform sampler2D uHaze; uniform vec4 uSpot; varying vec3 vP; void main(){ vec3 q = at3(vP); float m = q.z > 0. ? panes(q.xy, .1 + q.z * .035) : 0., h = texture2D(uHaze, vP.xz * .3 + uT * .006).r, s = length((vP.xz - uSpot.xy) / uSpot.w);
      gl_FragColor = vec4(vec3(.3, .48, 1.) * m * (.35 + .5 * h) * uK * 1.9 + vec3(.2, .36, 1.) * uSpot.z * exp(-s * s * 1.6), 1.); }` })); land.position.set(w.p.x, .006, w.p.z); land.renderOrder = 4;
  const aim = (r, s, camera) => { U.cam.value.setFromMatrixPosition(camera.matrixWorld); shaft.worldToLocal(U.cam.value); }; shaft.onBeforeRender = aim;
  // dust in it: it drifts, and is seen only where the light is
  const n = 250, dp = [], dm = []; for (let k = 0; k < n; k++) { const r = rand(), x = r < .8 ? .12 + .6 * r : -.8 + 2.25 * (r - .8), y = -.92 + .8 * rand(), s = rand() * reach(y); const p = corner(x * .9, y * .9, s); dp.push(p.x, p.y, p.z); dm.push(rand(), .0016 + .0105 * Math.pow(rand(), 5), rand(), 0); }
  const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.Float32BufferAttribute(dp, 3)); dg.setAttribute('aM', new THREE.Float32BufferAttribute(dm, 4));
  const dust = new THREE.Points(dg, new THREE.ShaderMaterial({ ...add, uniforms: { ...U, uPx: shared.uPx }, vertexShader: `${PANES} uniform float uPx; attribute vec4 aM; varying float vA; void main(){ float s = aM.x * 6.2832; vec3 p = position + vec3(sin(s + uT * .23), sin(s * 2.3 + uT * .31) * .6 - uT * .012, cos(s * 1.7 + uT * .19)) * .12; vec3 q = at3(p); vec4 mv = modelViewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * mv;
      float z = -mv.z, coc = abs(1. / z - 1. / 3.6) * .016 * uPx, px = aM.y * uPx / z, least = 1.05 * uDpr, big = max(px, least) + coc; gl_PointSize = min(big, 26. * uDpr); vA = min(1., 1.6 * beam(q)) * step(0., q.z) * step(0., p.y) * uK * (.35 + .65 * pow(.5 + .5 * sin(s * 5. + uT * (.8 + aM.z)), 2.)) * pow(max(px, least) / big, 1.5) * 17. * min(1., px / least + .25); }`,
    fragmentShader: 'varying float vA; void main(){ float d = length(gl_PointCoord - .5); if (d > .5 || vA < .002) discard; gl_FragColor = vec4(vec3(.62, .78, 1.) * exp(-d * d * 14.) * smoothstep(.5, .35, d) * vA, 1.); }' })); dust.frustumCulled = false; dust.renderOrder = 6;
  g.add(shaft, land, dust); g.userData = { U, level: (k) => { U.uK.value = k; g.visible = k > .002 || U.uSpot.value.z > .002; shaft.visible = dust.visible = k > .002; } }; return g;
}

// ---------- a lamp strikes: a hard bright core, a bloom that opens and settles, and a breath of lit air above and below the shade ----------
// lamps: [{ at: Vector3, colour: Color, t0: seconds, power }], in one floor's own coordinates
export function makeStrikes(lamps, { u: shared, haze }) {
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = lamps.length;
  g.setAttribute('aC', new THREE.InstancedBufferAttribute(new Float32Array(lamps.flatMap((l) => [l.at.x, l.at.y, l.at.z, l.t0])), 4)); g.setAttribute('aK', new THREE.InstancedBufferAttribute(new Float32Array(lamps.flatMap((l) => [l.colour.r, l.colour.g, l.colour.b, l.power])), 4));
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...add, uniforms: { uT: shared.uT, uEnd: shared.uEnd, uHaze: { value: haze } },
    vertexShader: `uniform float uT; attribute vec4 aC, aK; varying vec2 vQ; varying vec4 vK; varying float vAge, vS; void main(){ vQ = position.xy; vK = aK; vAge = uT - aC.w; vS = fract(aC.x * 3.7 + aC.z * 1.9); float open = 1.5 + .7 * (1. - exp(-max(vAge, 0.) * 5.)); vec4 mv = modelViewMatrix * vec4(aC.xyz, 1.); mv.xy += position.xy * open; mv.z += .55; gl_Position = vAge < 0. || vAge > 2.2 ? vec4(2., 2., 2., 1.) : projectionMatrix * mv; }`,
    fragmentShader: `uniform sampler2D uHaze; uniform float uT, uEnd; varying vec2 vQ; varying vec4 vK; varying float vAge, vS; void main(){ float r = length(vQ); if (r > 1.) discard; float edge = (1. - r) * (1. - r), up = smoothstep(0., .07, vAge), hit = up * exp(-max(vAge - .07, 0.) * 5.2), air = up * exp(-vAge * 1.9);
      vec3 c = vK.rgb, hot = mix(c, vec3(1., .93, .8), .55); float h = texture2D(uHaze, vQ * .22 + vec2(vS, vS * 1.7 + uT * .05)).r;
      float streak = exp(-abs(vQ.y) * 70.) * exp(-abs(vQ.x) * 5.); float cone = exp(-pow(abs(vQ.x) / (.09 + .5 * abs(vQ.y)), 2.) * 1.6) * smoothstep(.0, .12, abs(vQ.y)) * exp(-abs(vQ.y) * 2.6);
      vec3 o = hot * (16. * exp(-r * r * 260.) + 2.6 * streak) * hit + c * (3.4 * exp(-r * 7.) + .5 * exp(-r * 2.6)) * hit + c * cone * (.15 + 1.5 * h * h) * .8 * air;
      gl_FragColor = vec4(o * edge * vK.a * (1. - smoothstep(uEnd - .45, uEnd - .05, uT)), 1.); }` })); m.frustumCulled = false; m.renderOrder = 12; return m;
}

// ---------- grain: the film's own, over the canvas, still while the film is held ----------
export function makeGrain(shared) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: { uT: shared.uT, uDpr: shared.uDpr, uK: { value: 1 } }, transparent: true, depthWrite: false, depthTest: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
    vertexShader: 'void main(){ gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: `uniform float uT, uDpr, uK; float hash(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
      void main(){ float f = floor(uT * 24.); vec2 p = gl_FragCoord.xy / uDpr, o = vec2(hash(vec2(f, 3.1)), hash(vec2(f, 7.7))) * 511.; float a = hash(floor(p * 2. + o)) * 1.2 + hash(floor(p * 1.1 + o * 1.3 + 17.)) * .8 - 1.; gl_FragColor = vec4(vec3(.92, 1., 1.16) * a * uK, 0.); }` })); m.frustumCulled = false; m.renderOrder = 30; return m;
}
