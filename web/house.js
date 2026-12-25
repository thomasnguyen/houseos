// The house in 3D: a stacked cutaway at night, lit by its own lamps and screens. Look, light and motion: DESIGN.md.
// It draws a house file (through core.js) with the real models, one plain frame while things move, then a short burst of
// jittered frames averaged together when they stop (soft moon, sky occlusion, lamp shadows, anti-aliasing), then nothing.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { finish, tint } from './models/finish.js';
import { shapeFor } from './models/fixtures.js';
export { THREE };

const C = window.Core;
export const STOREY = 2.8;

// ---------- small helpers ----------
const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
const rng = (seed) => { let a = (typeof seed === 'string' ? hash(seed) : seed) || 1; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };
const _c = new THREE.Color();
export const sh = (hex, dl = 0, ds = 0, dh = 0) => '#' + _c.set(hex).offsetHSL(dh, ds, dl).getHexString();
// cubic-bezier easing, same curves as the CSS tokens
export const bezier = (x1, y1, x2, y2) => (t) => {
  if (t <= 0) return 0; if (t >= 1) return 1;
  let u = t; for (let i = 0; i < 6; i++) { const x = 3 * (1 - u) * (1 - u) * u * x1 + 3 * (1 - u) * u * u * x2 + u * u * u - t; const dx = 3 * (1 - u) * (1 - u) * x1 + 6 * (1 - u) * u * (x2 - x1) + 3 * u * u * (1 - x2); if (Math.abs(dx) < 1e-6) break; u -= x / dx; }
  return 3 * (1 - u) * (1 - u) * u * y1 + 3 * (1 - u) * u * u * y2 + u * u * u;
};
export const EASE = { glide: bezier(.16, 1, .3, 1), pop: bezier(.2, .9, .3, 1.18), snap: bezier(.34, 1.56, .64, 1), travel: bezier(.45, 0, .15, 1), stroke: bezier(.3, 0, .7, 1) };

// ---------- lamp light: every lit material in the house goes through lampPatch ----------
// A lamp is a three.js PointLight plus three facts the shader needs: the box of the room it stands in (it lights
// nothing outside that box, so nothing leaks through a wall), the way it points, and how strong its downward pool is
// while things move. Outside wall faces carry lampOut = 1 and never take this light. Light that really leaves a room
// (through a door or a window) arrives only with the shadowed samples of the settle pass.
const MAXL = 48;
const lampU = { lampBox: { value: Array.from({ length: MAXL }, () => new THREE.Vector4()) }, lampAim: { value: Array.from({ length: MAXL }, () => new THREE.Vector4()) }, lampY: { value: Array.from({ length: MAXL }, () => new THREE.Vector3()) }, lampOutFill: { value: new THREE.Color(0, 0, 0) }, moonSoft: { value: new THREE.Vector2() } };
// On the plinth and the ground the settled moon and sky shadows are read at four turned points round the true one: with a
// dozen moon samples alone, light through the windows lands there as combs.
const MOON = /getShadow\( directionalShadowMap\[ i \][^;]*?vDirectionalShadowCoord\[ i \] \)/, softMoon = (c) => c.replace(MOON, (t) => '( ' + [0, 1, 2, 3].map((k) => t.replace('vDirectionalShadowCoord[ i ]', `vDirectionalShadowCoord[ i ] + moonOff( ${k}.0 )`)).join(' + ') + ' ) * .25');
const MOON_OFF = '#include <common>\nuniform vec2 moonSoft;\nvec4 moonOff( float k ) { float a = 6.2832 * ( rand( gl_FragCoord.xy * .01 ) + moonSoft.y + k * .25 ); return vec4( vec2( cos( a ), sin( a ) ) * moonSoft.x * sqrt( ( k + .5 ) * .25 ), 0., 0. ); }';
const LAMP_LOOP = 'getPointLightInfo( pointLight, geometryPosition, directLight );', SPOT_LOOP = 'getSpotLightInfo( spotLight, geometryPosition, directLight );';
// three.js writes the lamp loop out once per lamp. With 19 lamps in 27 materials a first visit spent 4 s compiling; as a loop it is the same light in a fraction of the time.
const LIGHTS = (() => { const src = THREE.ShaderChunk.lights_fragment_begin, a = src.indexOf('#if ( NUM_POINT_LIGHTS > 0 )'), b = src.indexOf('#if ( NUM_SPOT_LIGHTS > 0 )'); return src.slice(0, a) + src.slice(a, b).replace(/#pragma unroll_loop_(start|end)/g, '').replace('UNROLLED_LOOP_INDEX < NUM_POINT_LIGHT_SHADOWS', '0') + src.slice(b); })();
const RE_DIRECT = 'RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );'; // the first one in the chunk is the point lights' loop
export function lampPatch(m, mode = 'in', first) {
  // 'in': lit by the lamps of the room the fragment is in. 'wall': the same, less the faces marked lampOut.
  // 'piece': 'in', plus a floor of light, so the dark back of a shelf is never blacker than the night behind it.
  // 'slab': the same, on faces that look up only (a slab's sides and underside take no lamp light).
  // 'none': never lit by a lamp's point light (its shadowed samples still land: light through a window on the plinth).
  // 'sky': moon and sky only, no lamp light of any kind (the ground).
  // `first` is a hook the material already had (finish.js sets one): it runs before this one, since a clone drops it.
  m.onBeforeCompile = (s, r) => {
    first?.(s, r);
    const noPoints = (c) => c.replace('#if ( NUM_POINT_LIGHTS > 0 ) && defined( RE_Direct )', '#if 0'), noSpots = (c) => c.replace('#if ( NUM_SPOT_LIGHTS > 0 ) && defined( RE_Direct )', '#if 0');
    if (mode === 'none' || mode === 'sky') { s.uniforms.moonSoft = lampU.moonSoft; const c = softMoon(noPoints(THREE.ShaderChunk.lights_fragment_begin)); s.fragmentShader = s.fragmentShader.replace('#include <common>', MOON_OFF).replace('#include <lights_fragment_begin>', mode === 'sky' ? noSpots(c) : c); return; }
    Object.assign(s.uniforms, lampU);
    const out = mode === 'wall' || mode === 'slab';
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vLampPos;${out ? `\n${mode === 'wall' ? 'attribute float lampOut; ' : ''}varying float vLampOut;` : ''}`)
      .replace('#include <project_vertex>', `#include <project_vertex>\nvLampPos = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;${out ? `\nvLampOut = ${mode === 'wall' ? 'lampOut' : '1.0 - step( 0.5, normal.y )'};` : ''}`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vLampPos;${out ? '\nvarying float vLampOut;' : ''}\n#if NUM_POINT_LIGHTS > 0\nuniform vec4 lampBox[ NUM_POINT_LIGHTS ]; uniform vec4 lampAim[ NUM_POINT_LIGHTS ]; uniform vec3 lampY[ NUM_POINT_LIGHTS ];\n#endif${out ? '\nuniform vec3 lampOutFill;' : ''}`)
      .replace('#include <lights_fragment_begin>', LIGHTS.replace(LAMP_LOOP, `${LAMP_LOOP}
		{
			vec4 lb = lampBox[ i ]; vec3 ly = lampY[ i ];
			float inRoom = step( lb.x, vLampPos.x ) * step( vLampPos.x, lb.z ) * step( lb.y, vLampPos.z ) * step( vLampPos.z, lb.w ) * step( ly.x, vLampPos.y ) * step( vLampPos.y, ly.y )${out ? ' * ( 1.0 - step( 0.5, vLampOut ) )' : ''};
			directLight.visible = inRoom > 0.0;
			if ( directLight.visible ) { // a fragment pays only for the lamps of its own room
				vec4 la = lampAim[ i ];
				float ld = max( length( pointLight.position - geometryPosition ), LAMP_NEAR ); // nothing closer than this to a lamp gets brighter: no burnt table tops
				float pool = la.w * smoothstep( ly.z, 1.0, dot( - directLight.direction, la.xyz ) ) * getDistanceAttenuation( ld, pointLight.distance * 1.6, pointLight.decay );
				directLight.color = pointLight.color * ( getDistanceAttenuation( ld, pointLight.distance, pointLight.decay ) + pool );
			}
		}`).replace(RE_DIRECT, `if ( directLight.visible ) ${RE_DIRECT}`).replace(SPOT_LOOP, `${SPOT_LOOP}
		{ float sd = length( spotLight.position - geometryPosition ); directLight.color *= min( 1.0, sd * sd / ( LAMP_NEAR * LAMP_NEAR ) )${out ? ' * ( 1.0 - step( 0.5, vLampOut ) )' : ''}; }`) + (out ? '\n\treflectedLight.indirectDiffuse += vLampOut * lampOutFill * material.diffuseColor; // outside faces never go black, whichever way they are turned' : mode === 'piece' ? '\n\treflectedLight.indirectDiffuse += PIECE_FLOOR + .02 * material.diffuseColor;' : '')).replace('#include <common>', '#include <common>\n#define LAMP_NEAR 0.6\n#define PIECE_FLOOR vec3( .0062, .0052, .0100 )');
  };
  m.customProgramCacheKey = () => 'lamp-' + mode + (first ? '-steady' : '');
  return m;
}

// ---------- painted primitives (y is the BOTTOM of the piece): only the fittings are built by code ----------
const capped = (c, most = .8) => { const m = Math.max(c.r, c.g, c.b); return m > most ? c.multiplyScalar(most / m) : c; }; // no surface is whiter than 0.8 (linear): under a lamp, pure white burns out
function paint(g, hex) {
  if (g.index) g = g.toNonIndexed();
  capped(_c.set(hex));
  const n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = _c.r; a[i * 3 + 1] = _c.g; a[i * 3 + 2] = _c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return g;
}
const place = (g, x, y, z, ry) => { if (ry) g.rotateY(ry); g.translate(x, y, z); return g; };
const B = (w, h, d, x, y, z, hex, ry = 0) => paint(place(new THREE.BoxGeometry(w, h, d), x, y + h / 2, z, ry), hex);
const Cy = (rt, rb, h, x, y, z, hex, seg = 18, sx = 1, sz = 1) => { const g = new THREE.CylinderGeometry(rt, rb, h, seg); g.scale(sx, 1, sz); return paint(place(g, x, y + h / 2, z), hex); };

// ---------- fittings: lights and screens that belong to the house. Local space, front faces +Z, sits on y = 0 ----------
const FITTING = {
  pendant({ h, w }, g) { g.push(Cy(.004, .004, 2.5 - h, 0, h, 0, '#1d1d20', 6), Cy(.03, .05, .04, 0, h - .04, 0, '#1d1d20', 12)); g.glow = { geo: Cy(.07, Math.min(.21, w / 2), .15, 0, h - .19, 0, '#ffffff', 28), at: [0, h - .26, 0] }; g.flat = true; },
  hood({ w, d, h }, g) { g.push(B(w, .1, d, 0, h - .1, 0, '#d9dde0'), B(.26, 2.44 - h, .2, 0, h, -d / 2 + .1, '#d9dde0')); g.glow = { geo: B(w * .72, .012, .1, 0, h - .112, .08, '#ffffff'), at: [0, h - .22, .06] }; g.gloss = true; },
  mirror({ w, h }, g) { g.push(B(w, .72, .02, 0, 1.08, 0, '#9fb4c2'), B(w + .04, .76, .012, 0, 1.06, -.008, '#e9e4da')); g.glow = { geo: B(w * .8, .05, .05, 0, h - .05, .03, '#ffffff'), at: [0, h - .1, .25], dir: [0, -1, .5] }; g.gloss = g.flat = true; },
  'table lamp'({ h }, g) { g.push(Cy(.07, .085, .03, 0, 0, 0, '#b8894f', 20), Cy(.012, .012, h - .2, 0, .03, 0, '#b8894f', 8)); g.glow = { geo: Cy(.1, .14, .19, 0, h - .19, 0, '#ffffff', 28), at: [0, h - .06, 0] }; },
  'bedside lamp'(i, g) { g.push(Cy(.045, .06, .03, 0, 0, 0, '#b8894f', 18), Cy(.012, .012, .16, 0, .03, 0, '#b8894f', 8)); g.glow = { geo: Cy(.085, .12, .15, 0, .17, 0, '#ffffff', 28), at: [0, .2, 0] }; },
  laptop(i, g) { g.push(B(.32, .014, .22, -.05, 0, .04, '#c8ccd0'), B(.32, .2, .012, -.05, .01, -.075, '#2b2f35')); g.glow = { geo: B(.3, .18, .003, -.05, .02, -.068, '#ffffff'), kind: 'laptop', at: [-.05, .12, 0], dir: [0, -.3, 1] }; },
};

// ---------- the pieces: one group per item, holding its real model; `sources` are the lights it carries ----------
// A lamp's point light hangs on the house, not on the piece, so the number of lights never changes and no shader is
// compiled again when a floor leaves the picture.
function addSource(p, { kind = 'lamp', at, dir = [0, -1, 0], colour, power = 1, mesh, back }, theme) {
  const cfg = kind === 'lamp' ? theme.practicals : theme.screens, aim = new THREE.Vector3();
  const point = new THREE.PointLight(colour, cfg.intensity * power, cfg.distance, 2); point.userData.at = new THREE.Vector3();
  const src = { close: p.position.y > .3 && kind !== 'screen', kind, at, dir, aim, colour: new THREE.Color(colour), power, point, base: point.intensity, cfg, dim: 1, mesh, glow: mesh.material.color.clone() };
  if (back) { src.back = new THREE.PointLight(cfg.back.color, cfg.back.intensity, cfg.back.distance, 2); src.back.userData.at = new THREE.Vector3(); src.backAt = back; src.backBase = src.back.intensity; }
  p.userData.sources.push(src); aimLights(p);
}
// a lamp carries its light: called again whenever its piece has moved
const UP = new THREE.Vector3(0, 1, 0);
function aimLights(p) {
  for (const s of p.userData.sources) { s.aim.set(...s.dir).normalize().applyAxisAngle(UP, p.rotation.y); s.point.userData.at.set(...s.at).applyAxisAngle(UP, p.rotation.y).add(p.position); if (s.back) s.back.userData.at.set(...s.backAt).applyAxisAngle(UP, p.rotation.y).add(p.position); }
}
const seat = (i, y = 0) => { const p = new THREE.Group(); p.position.set(i.x, y, i.z); p.rotation.y = i.rot || 0; p.userData = { item: i, sources: [], glows: [] }; return p; };
function buildFitting(i, mats, theme) {
  const geos = [], p = seat(i, i.lift || 0); FITTING[i.kind](i, geos); const gl = geos.glow, lamp = !gl.kind, S = theme.screens, P = theme.practicals;
  const m = new THREE.Mesh(mergeGeometries(geos, false), geos.gloss ? mats.gloss : mats.matte); m.castShadow = !geos.flat; m.receiveShadow = true;
  const shade = new THREE.Mesh(gl.geo, (lamp ? mats.emit(i.light && i.light !== P.color ? sh(i.light, .18) : P.shade, P.glow) : mats.art(gl.kind, S.glow)).clone()); p.add(m, shade);
  addSource(p, { ...gl, colour: i.light || (lamp ? P.color : S.laptop), power: i.power, mesh: shade }, theme); geos.forEach((g) => g.dispose()); return p;
}

// Loads each model file once, dresses it once, and hands out copies that share their geometry and materials.
function modelShop(catalog, shapes, theme, mats) {
  const gltf = new GLTFLoader(), files = new Map(), dressed = new Map(), bySku = Object.fromEntries(catalog.map((c) => [c.sku, c]));
  const file = (url) => { if (!files.has(url)) { const f = gltf.loadAsync(new URL(url, import.meta.url).href).then((g) => finish(THREE, g.scene)); files.set(url, f); f.catch(() => files.delete(url)); } return files.get(url); };
  // Materials under this light (DESIGN.md, "Real GLB models"): nothing whiter than 0.8, little metal since there is no
  // reflection map, no mirror-smooth faces, no normal maps, and every one lit by the lamps of its own room only.
  function dress(m, repaint) {
    const c = m.clone(), lift = m.userData.lift || 1, glazed = /gloss|enamel|ceramic|glass/.test(m.userData.finish || ''); if (repaint) c.color.set(repaint).multiplyScalar(lift);
    capped(c.color, .8 * lift); c.metalness = Math.min(c.metalness, .3); c.roughness = Math.min(1, Math.max(c.roughness, glazed ? .3 : .45)); c.normalMap = c.aoMap = null; if (c.map) c.map.anisotropy = 4;
    return lampPatch(c, 'piece', m.onBeforeCompile);
  }
  async function piece(i, room) {
    if (i.type === 'rug' && !(i.sku && bySku[i.sku])) return { root: await rug(i), flat: true };
    const sold = i.sku && bySku[i.sku], as = sold && sold.model ? null : shapeFor(i, catalog, shapes, room), url = as ? as.model : sold && sold.model, look = i.sku ? {} : theme.restyle(i, room) || {}, light = as ? as.light : sold && sold.light;
    if (!url) return { root: block(i) };
    const colour = as && as.tint ? look.color || as.tint : null, key = [url, colour, JSON.stringify(look.also || '')].join(); if (!dressed.has(key)) { const made = file(url).then((src) => {
      const root = colour ? tint(src, colour) : src.clone(true), made = new Map();
      root.traverse((o) => { if (!o.isMesh || (light && o.name === light.mesh)) return; if (!made.has(o.material)) made.set(o.material, dress(o.material, look.also?.[o.material.name])); o.material = made.get(o.material); }); return root;
    }); dressed.set(key, made); made.catch(() => dressed.delete(key)); }
    const o = (await dressed.get(key)).clone(true); if (as && as.turn) o.rotation.y = as.turn; if (as && as.flip) o.scale.x *= -1;
    const b = new THREE.Box3().setFromObject(o), s = b.getSize(new THREE.Vector3()), c = b.getCenter(new THREE.Vector3()), k = new THREE.Group(); if (as) s.y = as.h;
    o.position.set(-c.x, -b.min.y, -c.z); k.add(o); k.scale.set(i.w / (s.x || 1), i.h / (s.y || 1), i.d / (s.z || 1));
    return { root: k, light, scale: k.scale, flat: i.type === 'rug' || i.h < .04 };
  }
  // A rug the house already has: a plain woven one at its true size, in its own colour. The catalog's rugs have patterns of their own.
  async function rug({ w, d, color }) {
    // 24 mm thick, a dark border, a pale line and a deep field: without an edge of its own the settled lamp shadows ran straight on from the planks and it read as see-through
    const weave = (await file('models/rg-122.glb')).getObjectByProperty('isMesh', true).material, m = weave.clone(), g = mergeGeometries([B(w, .018, d, 0, .001, 0, sh(color, -.18)), B(w - .16, .003, d - .16, 0, .0185, 0, sh(color, .1)), B(w - .21, .003, d - .21, 0, .021, 0, sh(color, -.1))], false), p = g.attributes.position, uv = g.attributes.uv;
    for (let k = 0; k < p.count; k++) uv.setXY(k, p.getX(k) / 4, p.getZ(k) / 4); g.attributes.normal.array.forEach((_, k, n) => { n[k] = k % 3 === 1 ? 1 : 0; }); m.color.setScalar(weave.userData.lift || 1); m.vertexColors = true; m.normalMap = null; m.roughness = 1; return new THREE.Mesh(g, lampPatch(m, 'in', weave.onBeforeCompile));
  }
  const block = ({ w, d, h, color }) => new THREE.Mesh(B(w, h, d, 0, 0, 0, color), mats.matte); // nothing resembles it, or its model did not load
  return async (i, room, strict) => { try { return await piece(i, room); } catch (e) { if (strict) throw e; // a swap would rather not happen than land a block
    console.warn('Model not loaded, drawing a plain block:', i.name, e.message); return { root: block(i), flat: i.h < .04 }; } };
}
function buildPiece(i, lift, made, mats, theme) {
  const p = seat(i, lift), { root, light, scale, flat } = made; p.add(root); let glow = null;
  root.traverse((o) => { if (!o.isMesh) return; if (light && o.name === light.mesh) { glow = o; o.castShadow = false; return; } o.castShadow = !flat && !o.material.transparent; o.receiveShadow = true; });
  if (!glow) return p; const at = light.at.map((v, k) => v * scale.getComponent(k)), G = theme.glows[light.kind];
  if (light.kind === 'lamp') { glow.material = mats.emit(theme.practicals.shade, theme.practicals.glow).clone(); addSource(p, { at, colour: theme.practicals.color, mesh: glow }, theme); }
  else if (light.kind === 'screen') { // the film frame fills the glass; the light stands a little in front of it, the glow behind sits above the top edge
    const g = glow.geometry = glow.geometry.clone(), b = new THREE.Box3().setFromBufferAttribute(g.attributes.position), s = b.getSize(new THREE.Vector3()), P = g.attributes.position, uv = new Float32Array(P.count * 2);
    for (let k = 0; k < P.count; k++) { uv[k * 2] = (P.getX(k) - b.min.x) / s.x; uv[k * 2 + 1] = (P.getY(k) - b.min.y) / s.y; } g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    { const N = g.attributes.normal, ix = g.index, front = []; for (let k = 0, n = ix ? ix.count : N.count; k < n; k += 3) { const t = [0, 1, 2].map((j) => (ix ? ix.getX(k + j) : k + j)); if (t.every((v) => N.getZ(v) > .5)) front.push(...t); } if (front.length) g.setIndex(front); } // only the glass shines: the panel's edges showed as pink lines from behind
    glow.material = mats.art('screen', theme.screens.glow).clone(); addSource(p, { kind: 'screen', at: [at[0], at[1], at[2] + .12], dir: [0, -.25, 1], back: [0, i.h + .12, 0], colour: theme.screens.color, mesh: glow }, theme);
  } else if (G) { glow.material = new THREE.MeshBasicMaterial({ color: new THREE.Color(G[0]).multiplyScalar(G[1]) }); p.userData.glows.push({ mesh: glow, glow: glow.material.color.clone() }); } // an oven window or a clock: it shines, it lights nothing
  return p;
}

// ---------- textures ----------
function woodTex(base, seed, aniso) {
  const S = 1024, cv = document.createElement('canvas'); cv.width = cv.height = S; const x = cv.getContext('2d'), r = rng(seed), rows = 16, ph = S / rows, bc = new THREE.Color();
  for (let k = 0; k < rows; k++) {
    let px = -r() * S * .4;
    while (px < S) {
      const len = S * (.3 + r() * .38); x.fillStyle = '#' + bc.set(base).offsetHSL((r() - .5) * .014, (r() - .5) * .05, (r() - .5) * .075).getHexString(); x.fillRect(px, k * ph, len, ph);
      x.globalAlpha = .045; for (let g = 0; g < 6; g++) { x.fillStyle = r() > .5 ? '#3a2412' : '#fff6e6'; x.fillRect(px, k * ph + r() * ph, len, 1 + r()); } x.globalAlpha = 1;
      x.fillStyle = 'rgba(58,38,20,.3)'; x.fillRect(px + len - 1, k * ph, 1.6, ph); px += len;
    }
    x.fillStyle = 'rgba(58,38,20,.24)'; x.fillRect(0, k * ph, S, 1.4);
  }
  const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso; t.userData.size = 2.4; return t;
}
function tileTex(base, seed, aniso, grout = 'rgba(120,112,100,.55)') {
  const S = 512, n = 4, cv = document.createElement('canvas'); cv.width = cv.height = S; const x = cv.getContext('2d'), r = rng(seed), bc = new THREE.Color(), s = S / n;
  for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) { x.fillStyle = '#' + bc.set(base).offsetHSL(0, (r() - .5) * .02, (r() - .5) * .035).getHexString(); x.fillRect(a * s, b * s, s, s); }
  x.fillStyle = grout; for (let a = 0; a < n; a++) { x.fillRect(a * s - 1.5, 0, 3, S); x.fillRect(0, a * s - 1.5, S, 3); }
  const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso; t.userData.size = 1.2; return t;
}
function speckTex(base, seed, aniso, amount = .05) {
  const S = 256, cv = document.createElement('canvas'); cv.width = cv.height = S; const x = cv.getContext('2d'), r = rng(seed), bc = new THREE.Color();
  x.fillStyle = base; x.fillRect(0, 0, S, S);
  for (let k = 0; k < 9000; k++) { x.fillStyle = '#' + bc.set(base).offsetHSL(0, 0, (r() - .5) * amount * 2).getHexString(); x.fillRect(r() * S, r() * S, 1.5, 1.5); }
  const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso; t.userData.size = .8; return t;
}
const FINISH = { oak: ['wood', '#cfa878', .62], walnut: ['wood', '#7a5338', .58], ash: ['wood', '#dccdb4', .64], concrete: ['speck', '#b9b6b0', .8], carpet: ['speck', '#c9bfb2', .97], tile: ['tile', '#e6e1d8', .38] };

// ---------- walls ----------
// Walls are cut low towards the camera and stand full height on the far outside edges, so the house keeps a back.
// `small` is a focused room under 8 m2: its walls on the camera side, and the neighbour's half of them, drop to the kerb.
// Also returned: `shade`, the same walls as bare full-height planes with their doors and windows. It is never drawn;
// it only casts shadows while a lamp is being sampled, so lamp light leaves a room through openings and nowhere else.
const wallFacts = (rooms, theme) => rooms.map((r) => { const es = C.edges(r.poly); return { r, es, info: es.map((e) => { const ext = [.25, .5, .75].every((t) => !C.behind(rooms, r, e, e.len * t)), nb = C.behind(rooms, r, e); return { ext, t: ext ? theme.wallT : Math.max(.03, (nb ? nb.gap : .12) / 2) }; }) }; });
// How tall each stretch of wall stands, for one side the camera is on and one focused room.
function wallHeights(facts, theme, cam, small, hung) {
  const plan = new Map(), hide = new Set(), sig = [], rooms = facts.map((f) => f.r), kerb = theme.nearH;
  for (const { r, es, info } of facts) es.forEach((e, k) => {
    const out = [-e.n[0], -e.n[1]], { ext } = info[k];
      const facing = out[0] * cam[0] + out[1] * cam[1], far = ext && facing < -.12;
      let H = far ? r.height : ext ? kerb : theme.cutH, low = null;
      if (small && r === small && facing > .12) H = Math.min(H, kerb);
      else if (small && r !== small && !ext && facing < -.12) { let a = null, b = null; for (let q = .025; q < e.len; q += .05) { const h = C.behind(rooms, r, e, q); if (h && h.room === small && h.gap < .2) { a ??= q - .025; b = q + .025; } } if (a != null) low = [a < .15 ? -1 : a, b > e.len - .15 ? e.len + 1 : b]; }
      // a mirror or a hood goes when the wall it hangs on is cut below it
      const up = (hung?.get(r.id) || []).map((m) => ({ s: (m.x - e.a[0]) * e.u[0] + (m.z - e.a[1]) * e.u[1], off: (m.x - e.a[0]) * e.n[0] + (m.z - e.a[1]) * e.n[1], m })).filter((o) => o.off > -.05 && o.off < .45 && o.s > 0 && o.s < e.len);
      for (const o of up) if (H < o.m.top) hide.add(o.m.i);
      const hAt = (q) => (low && q > low[0] && q < low[1] ? Math.min(H, kerb) : H);
      sig.push(far ? 1 : 0, low ? 2 : 0, H < theme.cutH - .01 && !ext ? 3 : 0);
    plan.set(r.id + k, { cuts: low || [], h: hAt });
  });
  return { plan, hide, sig: sig.join('') + (small ? small.id : '') };
}
// Halfway between two of those, so walls grow and sink instead of popping.
const mixHeights = (a, b, u) => new Map([...b].map(([k, y]) => { const x = a.get(k); return [k, { cuts: [...x.cuts, ...y.cuts], h: (q) => x.h(q) + (y.h(q) - x.h(q)) * u }]; }));
function wallGeometry(facts, theme, styleOf, heights) {
  const pos = [], nor = [], colr = [], outs = [], glass = [], shade = [], col = new THREE.Color(); let flag = 0;
  const quad = (a, b, c, d, n, hex, into = pos, nrm = nor, cl = colr) => {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    const f = (uy * vz - uz * vy) * n[0] + (uz * vx - ux * vz) * n[1] + (ux * vy - uy * vx) * n[2];
    const o = f >= 0 ? [a, b, c, a, c, d] : [a, c, b, a, d, c];
    for (const p of o) { into.push(p[0], p[1], p[2]); nrm.push(n[0], n[1], n[2]); if (cl) { cl.push(col.r, col.g, col.b); outs.push(flag); } }
  };
  const C_ = theme.colors, under = -theme.slabT; // the shade planes reach the slab's underside: stopping at the floor left a 1 cm slit that lamp light fell through
  for (const { r, es, info } of facts) {
    const st = styleOf(r), n = es.length;
    es.forEach((e, k) => {
      const out = [-e.n[0], -e.n[1]], { ext, t } = info[k], pv = es[(k + n - 1) % n], nx = es[(k + 1) % n];
      // a wall runs past each end by the thickness of the wall it meets there, and no further: two rooms on one straight outside wall never overlap
      // A wall between rooms stops 12 mm short of the outside face of the outside wall it meets: flush, its end fought that face and showed as white specks.
      const meet = (j) => (ext || !info[j].ext ? info[j].t : Math.max(0, info[j].t - .012));
      const x0 = e.u[0] * pv.n[0] + e.u[1] * pv.n[1] > 0 ? meet((k + n - 1) % n) : 0, x1 = nx.u[0] * e.n[0] + nx.u[1] * e.n[1] > 0 ? meet((k + 1) % n) : 0;
      const { cuts, h: hAt } = heights.get(r.id + k);
      const P = (q, off, y) => [e.a[0] + e.u[0] * q + out[0] * off, y, e.a[1] + e.u[1] * q + out[1] * off];
      const N3 = (v) => [v[0], 0, v[1]];
      const solid = (s0, s1, y0, y1, face = st.wall, end0 = C_.cap, end1 = C_.cap) => {
        if (s1 - s0 < .005 || y1 - y0 < .005) return;
        if (y0 === 0) y0 = -.03; // sink into the slab so no light leaks under the wall
        flag = 0; col.set(face); const inner = (a, b) => quad(P(a, 0, y0), P(b, 0, y0), P(b, 0, y1), P(a, 0, y1), N3(e.n)), w = st.front; // front: wet paint. New behind an edge that crosses the room, old ahead of it, 10 cm between
        if (!w) inner(s0, s1); else { const g0 = e.a[0] * w.rx + e.a[1] * w.rz, gu = e.u[0] * w.rx + e.u[1] * w.rz, xs = [s0, ...[-.05, .05].map((d) => (w.at + d - g0) / (Math.abs(gu) < 1e-4 ? 1e-4 : gu)).filter((q) => q > s0 + .001 && q < s1 - .001).sort((a, b) => a - b), s1];
          for (let j = 0; j < xs.length - 1; j++) { const n = pos.length; inner(xs[j], xs[j + 1]); for (let q = n; q < pos.length; q += 3) { col.lerpColors(w.was, w.to, Math.min(1, Math.max(0, (w.at - pos[q] * w.rx - pos[q + 2] * w.rz) / .1 + .5))); colr[q] = col.r; colr[q + 1] = col.g; colr[q + 2] = col.b; } } }
        flag = ext ? 1 : 0; col.set(ext ? C_.exterior : C_.cap); quad(P(s0, t, y0), P(s1, t, y0), P(s1, t, y1), P(s0, t, y1), N3(out));
        flag = 0; col.set(C_.cap); quad(P(s0, 0, y1), P(s1, 0, y1), P(s1, t, y1), P(s0, t, y1), [0, 1, 0]);
        if (y0 > .01) quad(P(s0, 0, y0), P(s1, 0, y0), P(s1, t, y0), P(s0, t, y0), [0, -1, 0]);
        flag = ext && end0 === C_.exterior ? 1 : 0; col.set(end0); quad(P(s0, 0, y0), P(s0, t, y0), P(s0, t, y1), P(s0, 0, y1), N3([-e.u[0], -e.u[1]]));
        flag = ext && end1 === C_.exterior ? 1 : 0; col.set(end1); quad(P(s1, 0, y0), P(s1, t, y0), P(s1, t, y1), P(s1, 0, y1), N3(e.u)); flag = 0;
      };
      const run = (s0, s1, e0, e1) => { // a stretch with no opening, split where its height changes
        const xs = [s0, ...cuts.filter((c) => c > s0 + .01 && c < s1 - .01).sort((a, b) => a - b), s1];
        for (let j = 0; j < xs.length - 1; j++) solid(xs[j], xs[j + 1], 0, hAt((xs[j] + xs[j + 1]) / 2), st.wall, j ? C_.cap : e0, j < xs.length - 2 ? C_.cap : e1);
        if (s1 - s0 > .005) shade.push(P(s0, t, under), P(s1, t, under), P(s1, t, r.height), P(s0, t, r.height));
      };
      const bar = (s0, s1, y0, y1) => { // window frame member, slightly proud of both wall faces
        col.set(C_.frame); const a = -.012, b = t + .012;
        quad(P(s0, a, y0), P(s1, a, y0), P(s1, a, y1), P(s0, a, y1), N3(e.n)); quad(P(s0, b, y0), P(s1, b, y0), P(s1, b, y1), P(s0, b, y1), N3(out));
        quad(P(s0, a, y1), P(s1, a, y1), P(s1, b, y1), P(s0, b, y1), [0, 1, 0]); quad(P(s0, a, y0), P(s1, a, y0), P(s1, b, y0), P(s0, b, y0), [0, -1, 0]);
        quad(P(s0, a, y0), P(s0, b, y0), P(s0, b, y1), P(s0, a, y1), N3([-e.u[0], -e.u[1]])); quad(P(s1, a, y0), P(s1, b, y0), P(s1, b, y1), P(s1, a, y1), N3(e.u));
      };
      const endOut = ext ? C_.exterior : C_.cap; let s = -x0, first = true;
      for (const o of r.openings.filter((o) => o.edge === e.i).sort((a, b) => a.start - b.start)) {
        const a = o.start, b = o.start + o.width, Ho = hAt((a + b) / 2); run(s, a, first ? endOut : C_.cap, C_.cap); first = false; s = b;
        if (o.type === 'window') {
          solid(a, b, 0, Math.min(o.y, Ho)); const top = o.y + o.h;
          if (Ho > top + .05) solid(a, b, top, Ho);
          shade.push(P(a, t, under), P(b, t, under), P(b, t, o.y), P(a, t, o.y)); if (r.height > top + .01) shade.push(P(a, t, top), P(b, t, top), P(b, t, r.height), P(a, t, r.height));
          if (Ho > o.y + .12) {
            const y1 = Math.min(Ho, top), fw = .035;
            bar(a, b, o.y, o.y + fw); bar(a, a + fw, o.y + fw, y1); bar(b - fw, b, o.y + fw, y1); bar((a + b) / 2 - fw / 2, (a + b) / 2 + fw / 2, o.y + fw, y1); if (Ho > top) bar(a, b, top - fw, top);
            glass.push(P(a, t / 2, o.y), P(b, t / 2, o.y), P(b, t / 2, y1), P(a, t / 2, y1));
          }
        } else {
          if (Ho > o.h + .05) solid(a, b, o.h, Ho);
          if (r.height > o.h + .01) shade.push(P(a, t, o.h), P(b, t, o.h), P(b, t, r.height), P(a, t, r.height));
          if (o.type === 'door' && theme.doors && !String(o.id).startsWith('copy-')) { // leaf, swung 78 degrees into the room
            const hgt = Math.min(o.h, Ho) - .02, ang = 78 * Math.PI / 180, dx = e.u[0] * Math.cos(ang) + e.n[0] * Math.sin(ang), dz = e.u[1] * Math.cos(ang) + e.n[1] * Math.sin(ang);
            const h0 = P(a + .02, t / 2, 0), nx2 = -dz, nz = dx, th = .02, w = o.width - .04;
            const Q = (along, side, y) => [h0[0] + dx * along + nx2 * side * th, y, h0[2] + dz * along + nz * side * th];
            col.set(C_.door);
            quad(Q(0, 1, 0), Q(w, 1, 0), Q(w, 1, hgt), Q(0, 1, hgt), [nx2, 0, nz]); quad(Q(0, -1, 0), Q(w, -1, 0), Q(w, -1, hgt), Q(0, -1, hgt), [-nx2, 0, -nz]);
            quad(Q(0, -1, hgt), Q(w, -1, hgt), Q(w, 1, hgt), Q(0, 1, hgt), [0, 1, 0]); quad(Q(w, -1, 0), Q(w, 1, 0), Q(w, 1, hgt), Q(w, -1, hgt), [dx, 0, dz]); quad(Q(0, -1, 0), Q(0, 1, 0), Q(0, 1, hgt), Q(0, -1, hgt), [-dx, 0, -dz]);
          }
        }
      }
      run(s, e.len + x1, first ? endOut : C_.cap, endOut);
    });
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(colr, 3)); g.setAttribute('lampOut', new THREE.Float32BufferAttribute(outs, 1));
  const flat = (list) => { const gp = [], gn = []; for (let k = 0; k < list.length; k += 4) { const [a, b, c, d] = list.slice(k, k + 4); for (const p of [a, b, c, a, c, d]) { gp.push(...p); gn.push(0, 1, 0); } } const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(gp, 3)); o.setAttribute('normal', new THREE.Float32BufferAttribute(gn, 3)); return o; };
  return { walls: g, glass: flat(glass), shade: flat(shade) };
}

function floorGeometry(poly, size, sills = []) { // sills: the floor runs on through each doorway, to the middle of the wall
  const pts = poly.map((p) => new THREE.Vector2(p[0], p[1])), tris = THREE.ShapeUtils.triangulateShape(pts, []), pos = [], uv = [], nor = [];
  for (const t of tris) {
    const [a, b, c] = t.map((k) => poly[k]), up = (b[1] - a[1]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[1] - a[1]);
    for (const p of up >= 0 ? [a, b, c] : [a, c, b]) { pos.push(p[0], 0, p[1]); uv.push(p[0] / size, p[1] / size); nor.push(0, 1, 0); }
  }
  for (const [a, b, c, d] of sills) for (const p of [a, b, c, a, c, d]) { pos.push(p[0], 0, p[1]); uv.push(p[0] / size, p[1] / size); nor.push(0, 1, 0); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); return g;
}

// ---------- the view ----------
// house: from core.js, already furnished (Core.furnish / Core.lightUp). inset(focus): the part of the canvas panels cover.
export function createHouseView({ canvas, labelLayer, theme, house, catalog, shapes, inset = () => ({ left: 0, right: 0, top: 0, bottom: 0 }) }) {
  const q = new URLSearchParams(location.search);
  if (theme.gapMany && house.floors.length > 2) theme = { ...theme, gap: theme.gapMany }; // three floors or more stand closer together
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  renderer.debug.checkShaderErrors = q.has('debug'); // asking the driver for each program's log makes it build them one by one: 3 s on a first visit
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.shadowMap.autoUpdate = false;
  renderer.toneMapping = theme.toneMapping; renderer.toneMappingExposure = theme.exposure;
  const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const scene = new THREE.Scene(), stage = new THREE.Group(); scene.add(stage); // everything but the backdrop
  { // backdrop: vertical gradient
    const cv = document.createElement('canvas'); cv.width = 4; cv.height = 256; const x = cv.getContext('2d'), gr = x.createLinearGradient(0, 0, 0, 256);
    theme.bg.forEach((c, k) => gr.addColorStop(k / (theme.bg.length - 1), c)); x.fillStyle = gr; x.fillRect(0, 0, 4, 256);
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; scene.background = t;
  }
  const mats = {
    matte: lampPatch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: theme.rough?.matte ?? .86, metalness: 0 })),
    gloss: lampPatch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: theme.rough?.gloss ?? .32, metalness: 0 })),
    wall: lampPatch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: theme.rough?.wall ?? .94, metalness: 0 }), 'wall'),
    glass: lampPatch(new THREE.MeshStandardMaterial({ color: theme.colors.glass, roughness: .08, metalness: 0, transparent: true, opacity: theme.glassOpacity ?? .22, side: THREE.DoubleSide, depthWrite: false }), 'none'),
    shade: new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, side: THREE.DoubleSide }),
    arts: {}, art(kind, gain) { return (this.arts[kind] ??= new THREE.MeshBasicMaterial({ map: theme.screenArt(kind), color: new THREE.Color(1, 1, 1).multiplyScalar(gain) })); },
    emits: {}, emit(hex, gain) { const k = hex + gain; return (this.emits[k] ??= new THREE.MeshBasicMaterial({ color: new THREE.Color(hex).multiplyScalar(gain) })); },
    slab: lampPatch(new THREE.MeshStandardMaterial({ color: theme.colors.slab, roughness: .95 }), 'slab'),
    floors: {},
  };
  const floorMat = (finish, tint) => {
    const key = finish + (tint || ''); if (mats.floors[key]) return mats.floors[key];
    const [kind, base, rough] = FINISH[finish] || FINISH.oak, hex = theme.floorColor ? theme.floorColor(finish, tint || base) : (tint || base);
    const map = theme.flatFloors ? null : kind === 'wood' ? woodTex(hex, key, aniso) : kind === 'tile' ? tileTex(hex, key, aniso) : speckTex(hex, key, aniso, finish === 'carpet' ? .04 : .03);
    const m = lampPatch(new THREE.MeshStandardMaterial({ map, color: map ? '#ffffff' : hex, roughness: theme.rough?.floor ?? rough, metalness: 0 })); m.userData.size = map?.userData.size || 1;
    return (mats.floors[key] = m);
  };

  // --- build the house ---
  const all = C.roomsOf(house), bb = C.bounds(all), cx = (bb.x0 + bb.x1) / 2, cz = (bb.z0 + bb.z1) / 2, sizeX = bb.x1 - bb.x0, sizeZ = bb.z1 - bb.z0;
  const root = new THREE.Group(); root.position.set(-cx, 0, -cz); stage.add(root);
  const washed = new Map(), fronts = new Map(), styleOf = (k) => (r) => ({ front: fronts.get(r.id), wall: washed.get(r.id) || r.wall, /* washed: a wall colour on its way to a new one */ floor: r.floor, ...(theme.roomStyle?.(r, k) || {}) });
  const lampRoot = new THREE.Group(); root.add(lampRoot);
  const floors = house.floors.map((f, k) => {
    const g = new THREE.Group(), baseY = k * (STOREY + (theme.gap || 0)); g.position.y = baseY; root.add(g);
    const slabT = theme.slabT ?? .3, e = theme.wallT;
    const slab = new THREE.Mesh(new THREE.BoxGeometry(sizeX + 2 * e - .02, slabT, sizeZ + 2 * e - .02), mats.slab); // 1 cm inside the walls' outer face: flush, its lit top edge sparkled through
    slab.position.set(cx, -slabT / 2 - .002, cz); slab.castShadow = slab.receiveShadow = true; g.add(slab);
    const facts = wallFacts(f.rooms, theme), sills = (r) => { const { es, info } = facts.find((o) => o.r === r); return r.openings.filter((o) => o.type !== 'window').map((o) => { const e = es[o.edge], t = info[o.edge].t, P = (q, off) => [e.a[0] + e.u[0] * q - e.n[0] * off, e.a[1] + e.u[1] * q - e.n[1] * off]; return [P(o.start, 0), P(o.start, t), P(o.start + o.width, t), P(o.start + o.width, 0)].reverse(); }); };
    const rooms = f.rooms.map((r) => {
      const st = styleOf(k)(r), m = floorMat(st.floor, st.floorTint), mesh = new THREE.Mesh(floorGeometry(r.poly, m.userData.size, sills(r)), m);
      mesh.receiveShadow = true; mesh.userData.room = r; mesh.userData.floor = k; g.add(mesh);
      const c = r.poly.reduce((a, p) => [a[0] + p[0] / r.poly.length, a[1] + p[1] / r.poly.length], [0, 0]);
      // the box a lamp in this room may light: the room, out to the middle of each inside wall and across each outside one
      const b = C.bounds([r]), mg = {};
      for (const e of C.edges(r.poly)) { const ext = [.25, .5, .75].every((t) => !C.behind(f.rooms, r, e, e.len * t)), nb = C.behind(f.rooms, r, e), m = ext ? theme.wallT + .01 : (nb ? nb.gap : .12) / 2, side = Math.abs(e.n[0]) > Math.abs(e.n[1]) ? (e.n[0] > 0 ? 'x0' : 'x1') : (e.n[1] > 0 ? 'z0' : 'z1'); mg[side] = Math.min(mg[side] ?? m, m); }
      const box = new THREE.Vector4(b.x0 - (mg.x0 ?? .06) - cx, b.z0 - (mg.z0 ?? .06) - cz, b.x1 + (mg.x1 ?? .06) - cx, b.z1 + (mg.z1 ?? .06) - cz);
      return { room: r, mesh, pieces: [], get things() { return this.pieces.map((p) => ({ x: p.userData.item.x, z: p.userData.item.z, h: p.userData.item.h + (p.userData.lift || 0) })); }, box, centre: c, small: Math.abs(C.area(r.poly)) < theme.smallRoom };
    });
    const wallMesh = new THREE.Mesh(new THREE.BufferGeometry(), mats.wall); wallMesh.castShadow = wallMesh.receiveShadow = true; g.add(wallMesh);
    const glassMesh = new THREE.Mesh(new THREE.BufferGeometry(), mats.glass); glassMesh.renderOrder = 5; g.add(glassMesh);
    const shadeMesh = new THREE.Mesh(new THREE.BufferGeometry(), mats.shade); shadeMesh.castShadow = true; shadeMesh.visible = false; shadeMesh.frustumCulled = false; g.add(shadeMesh);
    // the slab casts with its underside only (three.js draws back faces into shadow maps), too close to the plinth for the shadow
    // bias: lamp light and moonlight drew a thin line along the wall's foot. A second sheet just below the floor stops it.
    const sheet = new THREE.Mesh(new THREE.PlaneGeometry(sizeX + 2 * e, sizeZ + 2 * e).rotateX(-Math.PI / 2), mats.shade); sheet.position.set(cx, -.05, cz); sheet.castShadow = true; g.add(sheet);
    const hung = new Map(rooms.map((r) => [r.room.id, (r.room.fittings || []).filter((i) => i.kind === 'mirror' || i.kind === 'hood').map((i) => ({ x: i.x, z: i.z, w: i.w, i, top: i.kind === 'hood' ? 2.4 : i.h }))]));
    return { floor: f, k, group: g, baseY, rooms, wallMesh, glassMesh, shadeMesh, hung, facts, sig: '', heights: null, lift: 0 };
  });
  let strings = null, placeStrings = () => {};
  if (theme.strings && floors.length > 1) {
    const e = theme.wallT, top = floors[floors.length - 1].baseY - (theme.slabT ?? .3), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(18, 3));
    placeStrings = (az) => { // the three corners furthest from the camera, so a string never crosses the rooms
      const ca = az * Math.PI / 180, cs = [[bb.x0 - e, bb.z0 - e], [bb.x1 + e, bb.z0 - e], [bb.x1 + e, bb.z1 + e], [bb.x0 - e, bb.z1 + e]].map((c) => ({ c, d: (c[0] - cx) * Math.sin(ca) + (c[1] - cz) * Math.cos(ca) })).sort((a, b) => a.d - b.d).slice(0, 3), p = g.attributes.position;
      cs.forEach(({ c: [x, z] }, k) => { p.setXYZ(k * 2, x, 0, z); p.setXYZ(k * 2 + 1, x, top, z); }); p.needsUpdate = true;
    };
    placeStrings(theme.camera.house.az);
    strings = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: theme.strings.color, transparent: true, opacity: theme.strings.opacity ?? .3 })); strings.frustumCulled = false; root.add(strings);
  }
  // Every piece of every room at once: files are fetched together, and nothing is drawn until all of them are in.
  const shop = modelShop(catalog, shapes, theme, mats);
  const furnish = () => Promise.all(floors.flatMap((f) => f.rooms.map(async (r) => {
    const items = r.room.items, put = (p, i, lift = 0) => { p.userData.lift = lift; r.pieces.push(p); f.group.add(p); };
    const made = await Promise.all(items.map((i) => shop(i, r.room)));
    items.forEach((i, k) => { // a TV stands on the sideboard it shares a spot with
      const under = i.type === 'tv' && items.find((o) => o.type === 'sideboard' && Math.hypot(o.x - i.x, o.z - i.z) < .3), lift = under ? under.h : i.lift || 0; put(buildPiece(i, lift, made[k], mats, theme), i, lift);
    });
    for (const i of r.room.fittings || []) { const p = buildFitting(i, mats, theme); p.userData.fitting = i; put(p, i, i.lift || 0); }
    for (const p of r.pieces) for (const s of p.userData.sources) for (const l of [s.point, s.back]) if (l) { l.userData.lamp = { box: r.box, f, src: s, aim: l === s.point ? s.aim : null }; lampRoot.add(l); }
  })));
  const stackH = (floors.length - 1) * (STOREY + (theme.gap || 0)) + 2.5;
  if (theme.plinth) { const p = theme.plinth, m = new THREE.Mesh(new THREE.BoxGeometry(sizeX + 2 * p.margin, p.h, sizeZ + 2 * p.margin), lampPatch(new THREE.MeshStandardMaterial({ color: p.color, roughness: p.rough ?? .9 }), 'none')); m.position.set(0, -(theme.slabT ?? .3) - p.h / 2, 0); m.castShadow = m.receiveShadow = true; stage.add(m); }
  const groundY = -(theme.slabT ?? .3) - (theme.plinth?.h || 0) - .004;
  { // ground: lit disc that fades into the backdrop, so the shadow has something to land on
    const cv = document.createElement('canvas'); cv.width = cv.height = 256; const x = cv.getContext('2d'), gr = x.createRadialGradient(128, 128, 0, 128, 128, 128);
    gr.addColorStop(0, '#fff'); gr.addColorStop(theme.ground.hold ?? .35, '#fff'); gr.addColorStop(1, '#000'); x.fillStyle = gr; x.fillRect(0, 0, 256, 256);
    const m = new THREE.Mesh(new THREE.CircleGeometry(theme.ground.radius ?? 34, 64), lampPatch(new THREE.MeshStandardMaterial({ color: theme.ground.color, roughness: theme.ground.rough ?? 1, alphaMap: new THREE.CanvasTexture(cv), transparent: true, depthWrite: false }), 'sky'));
    m.rotation.x = -Math.PI / 2; m.position.y = groundY; m.receiveShadow = true; m.renderOrder = -1; stage.add(m);
  }

  // --- lights: one shadow-casting light that plays the sun and, while settling, samples of the sky ---
  const key = new THREE.DirectionalLight(); key.castShadow = true; scene.add(key, key.target);
  const R0 = Math.hypot(sizeX, sizeZ) / 2 + 1.5, SR = Math.hypot(R0, stackH / 2 + 1);
  Object.assign(key.shadow.camera, { left: -SR, right: SR, top: SR, bottom: -SR, near: 1, far: SR * 4 }); key.shadow.mapSize.setScalar(theme.shadowMap ?? 2048); key.shadow.bias = -.0015; key.shadow.normalBias = .08;
  const hemi = new THREE.HemisphereLight(theme.sky.color, theme.sky.ground, 1); scene.add(hemi);
  // no outside face may go black: a weak, shadowless sky fill comes from the side the moon does not reach
  const side = new THREE.DirectionalLight(theme.sky.side?.color ?? theme.sky.color, 0); if (theme.sky.side) { scene.add(side, side.target); }
  let night = 1; // 1 at house and floor level; falls when a room is entered, so the room's lamps carry the picture
  const dirOf = (az, el) => new THREE.Vector3(Math.sin(az * Math.PI / 180) * Math.cos(el * Math.PI / 180), Math.sin(el * Math.PI / 180), Math.cos(az * Math.PI / 180) * Math.cos(el * Math.PI / 180));
  const sunDir = dirOf(theme.sun.az, theme.sun.el), sunCol = new THREE.Color(theme.sun.color), skyCol = new THREE.Color(theme.sky.color), lightCentre = new THREE.Vector3(0, stackH / 2, 0);
  const tmp = new THREE.Vector3(), tx = new THREE.Vector3(), ty = new THREE.Vector3();
  const setKey = (dir, colour, intensity) => { key.position.copy(lightCentre).addScaledVector(dir, SR * 2); key.target.position.copy(lightCentre); key.target.updateMatrixWorld(); key.color.copy(colour); key.intensity = intensity * night; };
  let castersMoved = true; // the moon's shadow map is redrawn only when something that casts moved, or the settle pass used the map for the sky
  if (theme.sky.side) { side.position.copy(lightCentre).addScaledVector(dirOf(theme.sun.az + 180, theme.sky.side.el ?? 12), 50); side.target.position.copy(lightCentre); side.target.updateMatrixWorld(); }
  const r2 = (n) => [(.5 + n * .7548776662466927) % 1, (.5 + n * .5698402909980532) % 1];
  // A second shadow light that, while settling, stands in for one lamp or screen at a time. Only one of the two is on in any frame.
  const spot = new THREE.SpotLight('#ffffff', 0, 10, 1.25, 1, 2); spot.castShadow = true; spot.shadow.mapSize.setScalar(theme.lampMap ?? 2048); spot.shadow.bias = -.0005; spot.shadow.normalBias = .02; spot.shadow.camera.near = .3; spot.visible = false; scene.add(spot, spot.target); // near and bias go together: at 0.05 and -0.0015 a wall 3 m away let 30 cm of light through at its foot
  let plan = null; const wp = new THREE.Vector3(), wd = new THREE.Vector3(), wq = new THREE.Quaternion();
  const sources = () => floors.filter((f) => f.group.visible && f.lift < .5).flatMap((f) => f.rooms.flatMap((r) => r.pieces.flatMap((p) => p.userData.sources.map((s) => ({ s, p })))));
  const setShade = (on) => { for (const f of floors) f.shadeMesh.visible = on; };
  // Tell the shader, light by light in the order three.js lists them, which room each lamp may light and how it points.
  // `pool` is on while things move: each lamp then also throws the cone it has in the settled picture, without shadows.
  const lampList = [], aimV = new THREE.Vector3();
  function syncLamps(pool) {
    if (!lampList.length) lampRoot.traverse((o) => { if (o.isPointLight) lampList.push(o); });
    for (let k = 0; k < lampList.length && k < MAXL; k++) {
      const d = lampList[k].userData.lamp, cfg = d.src.cfg, l = lampList[k], y = d.f.group.position.y; l.position.copy(l.userData.at); l.position.y += y; l.updateMatrixWorld();
      if (d.f.group.visible) lampU.lampBox.value[k].copy(d.box); else lampU.lampBox.value[k].set(1, 1, -1, -1); // a floor that is gone lights nothing
      if (d.aim) aimV.copy(d.aim).transformDirection(camera.matrixWorldInverse); else aimV.set(0, 0, 0);
      lampU.lampAim.value[k].set(aimV.x, aimV.y, aimV.z, pool && d.aim ? (cfg.spot ?? cfg.intensity) / (cfg.intensity * (cfg.fill ?? .35)) : 0);
      lampU.lampY.value[k].set(y - .004, y + 2.6, Math.cos((cfg.cone ?? 74) * Math.PI / 180));
    }
  }
  const glows = (s) => s.dim * (s.wake ?? 1); // dim: how far its room is lit. wake: 0 for a new lamp that waits, unlit, until everything of an answer stands (kindle)
  const fillLamps = () => { for (const f of floors) for (const r of f.rooms) for (const p of r.pieces) for (const s of p.userData.sources) { const on = glows(s); s.point.intensity = s.base * (s.cfg.fill ?? .35) * on; if (s.back) s.back.intensity = s.backBase * on; s.mesh.material.color.copy(s.glow).multiplyScalar(.03 + .97 * on); } for (const f of floors) for (const r of f.rooms) for (const p of r.pieces) for (const w of p.userData.glows) w.mesh.material.color.copy(w.glow).multiplyScalar(.03 + .97 * (r.dim ?? 1)); };
  const outFill = () => lampU.lampOutFill.value.set(theme.sky.out?.color ?? '#000000').multiplyScalar((theme.sky.out?.intensity ?? 0) * night);
  function lightsLive() {
    lampU.moonSoft.value.set(0, 0); key.visible = true; spot.visible = false; setShade(false); setKey(sunDir, sunCol, theme.sun.intensity); if (castersMoved) renderer.shadowMap.needsUpdate = true; castersMoved = false; hemi.intensity = theme.sky.live * night; side.intensity = (theme.sky.side?.intensity ?? 0) * night; outFill(); fillLamps();
  }
  // The settle pass runs in whole rounds. One round = every lamp once, with a moon or a sky sample between each two.
  // After any whole round the running average is a fair picture, so only whole rounds are ever shown.
  function planSettle() {
    scene.updateMatrixWorld(); const lit = theme.lampShadows ? sources() : [], own = focus.level === 'room' ? lit.filter((o) => glows(o.s) > .5) : [], src = [...own, ...own, ...lit, ...own], S = src.length, // in a room its own lamps are sampled four times as often: softer shadows where you look
      round = [], count = new Map();
    for (let k = 0; k < Math.max(S, 4); k++) { round.push(k % 4 ? 'sky' : 'sun'); if (S) round.push(src[k % S]); } // three sky directions to one moon: the sky needs the directions, or its shadows show as steps on the plinth
    for (const r of round) count.set(r, (count.get(r) || 0) + 1);
    N = Math.max(2, Math.round(N0 / round.length)) * round.length;
    plan = { round, L: round.length, count, seen: new Map() }; fillLamps();
  }
  function lightsSample(n) {
    castersMoved = renderer.shadowMap.needsUpdate = true; lampU.moonSoft.value.set(.35 / (SR * 2), (n * .618) % 1);
    hemi.intensity = theme.sky.bounce * night; side.intensity = (theme.sky.side?.intensity ?? 0) * night; outFill();
    const role = plan.round[n % plan.L], weight = plan.L / plan.count.get(role), i = plan.seen.get(role) || 0; plan.seen.set(role, i + 1);
    const [u, v] = r2(i + (role === 'sky' ? 3 : 0));
    if (role === 'sun') { // jittered inside a small disc: soft edges that widen with distance
      key.visible = true; spot.visible = false; setShade(false); tx.set(0, 1, 0).cross(sunDir).normalize(); ty.copy(sunDir).cross(tx);
      const rad = Math.sqrt(u) * Math.tan((theme.sun.soft ?? 2) * Math.PI / 180), a = v * Math.PI * 2;
      tmp.copy(sunDir).addScaledVector(tx, Math.cos(a) * rad).addScaledVector(ty, Math.sin(a) * rad).normalize(); setKey(tmp, sunCol, theme.sun.intensity * weight);
    } else if (role === 'sky') { // one direction of sky, cosine weighted: averaged, this is sky light with real occlusion
      key.visible = true; spot.visible = false; setShade(false); const rr = Math.sqrt(u * .97), a = v * Math.PI * 2; tmp.set(rr * Math.cos(a), Math.sqrt(1 - rr * rr), rr * Math.sin(a)); if (tmp.y < .14) { tmp.y = .14; tmp.normalize(); }
      setKey(tmp, skyCol, theme.sky.intensity * weight);
    } else { // one lamp or screen, as a wide shadowed cone from its real position; walls stand full height for this light only
      const { s, p } = role; key.visible = false; spot.visible = true; setShade(true);
      wp.set(...s.at); p.localToWorld(wp); p.getWorldQuaternion(wq); wd.set(...s.dir).normalize().applyQuaternion(wq);
      spot.position.copy(wp).add(tmp.set((u - .5) * .1, 0, (v - .5) * .1)); spot.target.position.copy(wp).add(wd).add(tmp.set((v - .5) * .12, 0, (u - .5) * .12)); // the aim wanders a few degrees too, so the shadow map's grid never lands twice in one place
      spot.target.updateMatrixWorld();
      spot.color.copy(s.colour); spot.intensity = (s.cfg.spot ?? s.cfg.intensity) * s.power * weight * glows(s); spot.angle = (s.cfg.cone ?? 74) * Math.PI / 180; spot.distance = (s.cfg.distance || 6) * 1.6; spot.shadow.camera.near = s.close ? .1 : .3; // a lamp that stands on a table has something close under it
    }
  }

  // --- camera ---
  // Framing: the subject is a handful of points (its footprint on the ground, its top, its tall pieces). The distance is
  // the one at which their box on screen just fills the free rectangle less a pad; then the picture is slid so the box
  // sits in the middle of that rectangle. Nothing is ever cut off, at any screen shape.
  const camera = new THREE.PerspectiveCamera(theme.camera.fov, 1, 1, 400), probe = new THREE.PerspectiveCamera();
  const view = { az: theme.camera.house.az, el: theme.camera.house.el, dist: 40, fit: 40, target: new THREE.Vector3(0, stackH / 2, 0), pan: new THREE.Vector2() };
  let W = 1, H = 1, focus = { level: 'house', floor: null, room: null };
  let covered = null, frozen = false, off = null; // what the panels cover, read when the camera aims and not between: a sheet that grows never shifts the picture. `frozen`: a piece is held
  const look = () => { covered = { ...inset(focus) }; }, freeRect = () => { const i = covered || inset(focus); return { x: i.left, y: i.top, w: Math.max(50, W - i.left - i.right), h: Math.max(50, H - i.top - i.bottom) }; };
  function frameFor(pts, az, el, target, pad = [.04, .04]) {
    const f = freeRect(), d = dirOf(az, el), reach = Math.max(...pts.map((p) => p.distanceTo(target)));
    probe.fov = camera.fov; probe.aspect = W / H; probe.near = 1; probe.far = 800; probe.updateProjectionMatrix();
    const box = (dist) => { probe.position.copy(target).addScaledVector(d, dist); probe.lookAt(target); probe.updateMatrixWorld(); let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const p of pts) { tmp.copy(p).project(probe); const x = tmp.x * W / 2, y = -tmp.y * H / 2; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } return { x0, x1, y0, y1 }; };
    let lo = reach * 1.05 + 1.5, hi = reach * 60;
    for (let k = 0; k < 30; k++) { const mid = (lo + hi) / 2, b = box(mid); if (b.x1 - b.x0 <= f.w * (1 - 2 * pad[0]) && b.y1 - b.y0 <= f.h * (1 - 2 * pad[1])) hi = mid; else lo = mid; }
    const b = box(hi); return { dist: hi, pan: new THREE.Vector2((b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2) };
  }
  const centreOff = () => { const f = freeRect(); return [(W / 2) - (f.x + f.w / 2), (H / 2) - (f.y + f.h / 2)]; };
  const keepStill = () => { if (!off) return; const n = centreOff(); view.pan.x += off[0] - n[0]; view.pan.y += off[1] - n[1]; off = n; }; // the panel changed size: start the ease from the picture on screen
  function applyCamera(jx = 0, jy = 0) {
    const d = dirOf(view.az, view.el); camera.position.copy(view.target).addScaledVector(d, view.dist); camera.lookAt(view.target);
    const [ox, oy] = off = centreOff();
    camera.setViewOffset(W, H, ox + view.pan.x + jx, oy + view.pan.y + jy, W, H); camera.updateMatrixWorld();
  }
  // corners of a footprint: the floor ring, and a top ring that is full height on the far side and low on the camera side
  const ring = (x0, x1, z0, z1, y0, yFar, yNear, az) => { const sn = Math.sin(az * Math.PI / 180), cs = Math.cos(az * Math.PI / 180), out = []; for (const x of [x0, x1]) for (const z of [z0, z1]) out.push(new THREE.Vector3(x, y0, z), new THREE.Vector3(x, (x - (x0 + x1) / 2) * sn + (z - (z0 + z1) / 2) * cs < 0 ? yFar : yNear, z)); return out; };
  const tall = (f, rooms) => rooms.flatMap((r) => r.things.filter((i) => i.h > 1.2).map((i) => new THREE.Vector3(i.x - cx, f.baseY + Math.min(2.5, i.h), i.z - cz)));
  const shots = () => {
    const narrow = W < 720, c = theme.camera, lv = focus.level, f = focus.floor == null ? null : floors[focus.floor], hx = sizeX / 2, hz = sizeZ / 2, e = theme.wallT, kerb = theme.nearH ?? theme.cutH;
    const pick = (v, small) => ({ az: v.az, el: (small && v.elSmall) || v.el, pad: (narrow && v.padPhone) || v.pad });
    if (lv === 'house') { const m = theme.plinth?.margin || 0, top = floors[floors.length - 1]; return { ...pick(c.house), target: new THREE.Vector3(0, stackH / 2, 0), pts: (az) => [...ring(-hx - m, hx + m, -hz - m, hz + m, groundY, groundY, groundY, az), ...ring(-hx - e, hx + e, -hz - e, hz + e, top.baseY, top.baseY + 2.5, top.baseY + kerb, az), ...tall(top, top.rooms)] }; }
    if (lv === 'floor') { const m = f === floors[0] ? (theme.plinth?.margin || 0) : 0; return { ...pick(c.floor), target: new THREE.Vector3(0, f.baseY + .5, 0), pts: (az) => [...(m ? ring(-hx - m, hx + m, -hz - m, hz + m, groundY, groundY, groundY, az) : []), ...ring(-hx - e, hx + e, -hz - e, hz + e, f.baseY - (theme.slabT ?? .3), f.baseY + 2.5, f.baseY + kerb, az), ...tall(f, f.rooms)] }; } // the lowest floor is framed with the plinth it stands on
    const rm = f.rooms.find((r) => r.room.id === focus.room), b = C.bounds([rm.room]);
    return { ...pick(c.room, rm.small), target: new THREE.Vector3(rm.centre[0] - cx, f.baseY + .55, rm.centre[1] - cz), pts: (az) => [...ring(b.x0 - e - cx, b.x1 + e - cx, b.z0 - e - cz, b.z1 + e - cz, f.baseY, f.baseY + rm.room.height, f.baseY + (rm.small ? kerb : theme.cutH), az), ...tall(f, [rm])] };
  };
  // the frame was aimed at a canvas or a panel that has changed size since: ease to the right one, keeping any zoom
  let stale = false;
  function easeToFit(ms = 220) { stale = false; look(); keepStill(); const s = shots(), fr = frameFor(s.pts(view.az), view.az, view.el, s.target, s.pad), d0 = view.dist, d1 = view.dist * fr.dist / view.fit, p0 = view.pan.clone(); view.fit = fr.dist; tween(still ? 1 : ms, (u) => { view.dist = d0 + (d1 - d0) * u; view.pan.lerpVectors(p0, fr.pan, u); }); }
  function refit() { look(); const s = shots(), fr = frameFor(s.pts(view.az), view.az, view.el, s.target, s.pad); view.dist = view.fit = fr.dist; view.pan.copy(fr.pan); view.target.copy(s.target); }

  const still = matchMedia('(prefers-reduced-motion: reduce)').matches || q.has('still');

  // --- walls follow the camera ---
  function buildWalls(f) {
    const built = wallGeometry(f.facts, theme, styleOf(f.k), f.heights); castersMoved = true;
    f.wallMesh.geometry.dispose(); f.glassMesh.geometry.dispose(); f.shadeMesh.geometry.dispose(); f.wallMesh.geometry = built.walls; f.glassMesh.geometry = built.glass; f.shadeMesh.geometry = built.shade;
  }
  function updateWalls(now) { // each wall top glides to its new height in 250 ms; `now` puts it there at once
    const cam = [Math.sin(view.az * Math.PI / 180), Math.cos(view.az * Math.PI / 180)]; placeStrings(view.az);
    for (const f of floors) {
      if (!f.group.visible) continue;
      const rm = focus.level === 'room' && focus.floor === f.k ? f.rooms.find((r) => r.room.id === focus.room) : null, next = wallHeights(f.facts, theme, cam, rm && rm.small ? rm.room : null, f.hung);
      if (!now && next.sig === f.sig) continue; f.sig = next.sig; for (const r of f.rooms) for (const p of r.pieces) if (p.userData.fitting) p.visible = !next.hide.has(p.userData.fitting); const me = f.wallMove = {}, from = f.heights;
      if (now || !from || still) { f.heights = next.plan; buildWalls(f); invalidate(); continue; }
      tween(theme.motion.walls, (u) => { if (f.wallMove !== me) return; f.heights = u < 1 ? mixHeights(from, next.plan, u) : next.plan; buildWalls(f); }, { wall: true });
    }
  }

  // --- labels ---
  const labels = [];
  if (labelLayer) {
    for (const f of floors) {
      const el = document.createElement('button'); el.className = 'tag tag-floor'; el.innerHTML = `<b></b><i>${f.rooms.length} room${f.rooms.length === 1 ? '' : 's'}</i>`; el.firstChild.textContent = f.floor.name; /* a name from a scan file is never HTML */ el.onclick = () => api.focusFloor(f.k); labelLayer.append(el);
      labels.push({ el, kind: 'floor', f, pos: () => { let best = null, bx = -1e9; for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const c = new THREE.Vector3(sx * (sizeX / 2 + .3), f.group.position.y + .2, sz * (sizeZ / 2 + .3)), x = tx.copy(c).project(camera).x; if (x > bx) { bx = x; best = c; } } return best; } }); // beside the corner that is furthest right on screen, wherever the house is turned
      for (const r of f.rooms) { const el = document.createElement('button'); el.className = 'tag tag-room'; el.textContent = r.room.name; el.onclick = () => api.focusRoom(r.room.id); labelLayer.append(el); labels.push({ el, kind: 'room', f, r, pos: () => new THREE.Vector3(r.centre[0] - cx, f.group.position.y + (theme.roomTagY ?? 1.25), r.centre[1] - cz) }); }
    }
  }
  function placeLabels() {
    for (const l of labels) {
      const show = l.f.group.visible && l.f.lift < .5 && (l.kind === 'floor' ? focus.level === 'house' : focus.level === 'floor' && focus.floor === l.f.k);
      l.el.classList.toggle('on', show); if (!show) continue;
      const p = l.pos().project(camera); l.x = (p.x + 1) / 2 * W; l.y = (1 - p.y) / 2 * H;
    }
    // room tags never sit on each other: taken top to bottom, a tag that would touch one already placed steps down until it is clear
    const placed = [];
    for (const l of labels.filter((l) => l.el.classList.contains('on')).sort((a, b) => a.y - b.y)) {
      if (l.kind === 'room') { l.w ??= l.el.offsetWidth; l.h ??= l.el.offsetHeight; for (let k = 0; k < 6; k++) { const hit = placed.find((o) => Math.abs(o.x - l.x) < (o.w + l.w) / 2 + 6 && Math.abs(o.y - l.y) < (o.h + l.h) / 2 + 4); if (!hit) break; l.y = hit.y + (hit.h + l.h) / 2 + 4; } placed.push(l); }
      l.el.style.transform = `translate(${l.x.toFixed(1)}px, ${l.y.toFixed(1)}px)`;
    }
    api.onDraw?.();
  }

  // --- the settle renderer ---
  const HF = THREE.HalfFloatType;
  const mip = theme.post?.bloom ? { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter } : {};
  const liveRT = new THREE.WebGLRenderTarget(4, 4, { type: HF, samples: 4, ...mip }), sampRT = new THREE.WebGLRenderTarget(4, 4, { type: HF }), accRT = new THREE.WebGLRenderTarget(4, 4, { type: HF, depthBuffer: false }), heldRT = new THREE.WebGLRenderTarget(4, 4, { type: HF, depthBuffer: false, ...mip });
  const quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), quadGeo = new THREE.PlaneGeometry(2, 2), VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';
  const blendMat = new THREE.ShaderMaterial({ uniforms: { t: { value: sampRT.texture }, a: { value: 1 } }, vertexShader: VS, fragmentShader: 'uniform sampler2D t; uniform float a; varying vec2 vUv; void main(){ gl_FragColor = vec4(texture2D(t, vUv).rgb, a); }', transparent: true, depthTest: false, depthWrite: false, toneMapped: false });
  const post = { vignette: .18, tilt: 0, focusY: .5, band: .28, grain: 0, bloom: 0, bloomThr: 1, ...(theme.post || {}) };
  const showMat = new THREE.ShaderMaterial({
    uniforms: { tLive: { value: liveRT.texture }, tAcc: { value: heldRT.texture }, k: { value: 0 }, px: { value: new THREE.Vector2() }, vig: { value: post.vignette }, tilt: { value: post.tilt }, focusY: { value: post.focusY }, band: { value: post.band }, grain: { value: post.grain }, bloom: { value: post.bloom }, bloomThr: { value: post.bloomThr }, lift: { value: new THREE.Color(post.shadowTint || '#000000') } },
    vertexShader: VS, depthTest: false, depthWrite: false,
    fragmentShader: `uniform sampler2D tLive, tAcc; uniform float k, vig, tilt, focusY, band, grain, bloom, bloomThr; uniform vec2 px; uniform vec3 lift; varying vec2 vUv;
      vec3 samp(vec2 uv){ return mix(texture2D(tLive, uv).rgb, texture2D(tAcc, uv).rgb, k); }
      vec3 sampLod(vec2 uv, float l){ return mix(textureLod(tLive, uv, l).rgb, textureLod(tAcc, uv, l).rgb, k); }
      float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      void main(){
        float r = tilt * smoothstep(band, 1., abs(vUv.y - focusY) / max(focusY, 1. - focusY));
        vec3 c;
        if (r > .6) { c = vec3(0.); for (int i = 0; i < 20; i++) { float a = float(i) * 2.39996, rr = sqrt((float(i) + .5) / 20.) * r; c += samp(vUv + vec2(cos(a), sin(a)) * rr * px); } c /= 20.; } else c = samp(vUv);
        if (bloom > 0.) { vec3 b = vec3(0.); for (int l = 2; l <= 4; l++) { float fl = float(l), s = exp2(fl) * .8, w = exp(-.5 * (fl - 2.) * (fl - 2.)); vec3 m = vec3(0.); for (int i = 0; i < 4; i++) { float a = float(i) * 1.5708 + fl * .9; m += sampLod(vUv + vec2(cos(a), sin(a)) * s * px, fl); } vec3 a3 = m * .25; float L = dot(a3, vec3(.2126, .7152, .0722)); b += w * a3 * max(L - bloomThr, 0.) / max(L, 1e-4); } c += b * .2 * bloom; } // the threshold is on brightness and the glow keeps the colour of what glows; levels 2 to 4, weighted 1, .61, .14
        float d = distance(vUv, vec2(.5)) * 1.25; c *= mix(1., smoothstep(1.05, .3, d), vig);
        c += lift * (1. - smoothstep(0., .25, dot(c, vec3(.3333))));
        c += (hash(vUv / px) - .5) * grain * dot(c, vec3(.3333));
        gl_FragColor = vec4(c, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
  const quad = new THREE.Mesh(quadGeo, blendMat), quadScene = new THREE.Scene(); quadScene.add(quad); quad.frustumCulled = false;
  const N0 = Number(q.get('samples')) || theme.samples || 48, PER = theme.perFrame || 2, FADE = theme.settleFade ?? 280;
  let drawing = false, awaited = false, settleReady = false, N = N0, acc = 0, held = 0, fadeT0 = null, fadeK = 0, dirty = true, raf = 0, tweens = [], stat = { calls: 0, tris: 0, liveMs: 0, frames: 0, drawn: 0 }, onSettle = [];
  function resize() {
    const pr = Math.min(window.devicePixelRatio || 1, 2); W = canvas.clientWidth; H = canvas.clientHeight; renderer.setPixelRatio(pr); renderer.setSize(W, H, false);
    for (const t of [liveRT, sampRT, accRT, heldRT]) t.setSize(Math.round(W * pr), Math.round(H * pr)); showMat.uniforms.px.value.set(1 / (W * pr), 1 / (H * pr)); showMat.uniforms.tilt.value = post.tilt * pr;
    camera.aspect = W / H; camera.updateProjectionMatrix(); if (tweens.every((t) => t.breath)) refit(); else stale = true; invalidate();
  }
  const show = (k) => { stat.drawn++; quad.material = showMat; showMat.uniforms.k.value = k; renderer.setRenderTarget(null); renderer.render(quadScene, quadCam); };
  // keep a copy of the running average each time a whole round lands: that copy is the only settled picture ever shown
  const hold = () => { quad.material = blendMat; blendMat.uniforms.t.value = accRT.texture; blendMat.uniforms.a.value = 1; renderer.setRenderTarget(heldRT); renderer.render(quadScene, quadCam); blendMat.uniforms.t.value = sampRT.texture; held++; };
  function frame(now) {
    raf = 0; stat.frames++; if (ask) takeAsk();
    let moving = stepTweens(now);
    if (stale && tweens.every((t) => t.breath)) { easeToFit(); moving = stepTweens(now); } // the canvas or the panel changed size during a travel: ease to the right frame
    if (moving || dirty) { // the moving picture: one frame, lamp pools without shadows, hard moon shadow
      dirty = false; acc = 0; held = 0; fadeT0 = null; fadeK = 0; lightsLive(); applyCamera(); syncLamps(true); const t0 = performance.now();
      renderer.setRenderTarget(liveRT); renderer.render(scene, camera); stat.calls = renderer.info.render.calls; stat.tris = renderer.info.render.triangles;
      show(0); stat.liveMs = performance.now() - t0; placeLabels();
    } else if (!settleReady || inHand || awaited) { /* the settle shaders are still being built, or Ask's helpers are still out: the moving picture stays, and start() or settleLater() asks again */
    } else if (acc < N || fadeK < 1) { // settling: nothing new is shown until the first whole round is in, then it fades in over FADE ms
      if (acc === 0) planSettle();
      for (let s = 0; s < PER && acc < N; s++) {
        lightsSample(acc); const [jx, jy] = r2(acc + 7); applyCamera(jx - .5, jy - .5); syncLamps(false);
        renderer.setRenderTarget(sampRT); renderer.render(scene, camera);
        quad.material = blendMat; blendMat.uniforms.a.value = 1 / (acc + 1); renderer.autoClear = false; renderer.setRenderTarget(accRT); renderer.render(quadScene, quadCam); renderer.autoClear = true; acc++;
        if (acc % plan.L === 0) hold();
      }
      if (held) { fadeT0 ??= now; fadeK = still ? 1 : Math.min(1, (now - fadeT0) / FADE); show(fadeK * fadeK * (3 - 2 * fadeK)); }
      if (acc >= N && fadeK >= 1) { applyCamera(); key.visible = true; spot.visible = false; setShade(false); canvas.dataset.settled = '1'; onSettle.splice(0).forEach((f) => f()); }
    }
    if (!raf && (moving || dirty || (settleReady && !inHand && !awaited && (acc < N || fadeK < 1)))) raf = requestAnimationFrame(frame); // a step may have asked for the next frame already: two loops would each ask for more
  }
  function invalidate() { if (!drawing) return; dirty = true; canvas.dataset.settled = ''; if (!raf) raf = requestAnimationFrame(frame); }
  function stepTweens(now) {
    if (!tweens.length) return false;
    const list = tweens; tweens = []; // a step or an ending may start new ones
    for (const t of list) if (t.most) { if (t.last != null && now - t.last > t.most) t.t0 += now - t.last - t.most; t.last = now; } // `most`: a slow frame counts as this many ms, so a short tween is always seen to move
    const on = list.filter((t) => { const u = Math.min(1, (now - (t.t0 ??= now) - (t.delay || 0)) / t.ms); if (u < 0) return true; t.step(t.ease(u)); if (u >= 1) { t.done?.(); return false; } return true; });
    tweens = on.concat(tweens); return true;
  }
  const tween = (ms, step, { ease = EASE.glide, delay = 0, done, hint = false, wall = false, piece = false, breath = false, most = 0 } = {}) => { tweens.push({ ms: Math.max(1, ms), step, ease, delay, done, hint, wall, piece, breath, most }); invalidate(); };

  // --- one piece: the light under it, lifting, landing, swapping (docs/design/05-arrange.md) ---
  // core.js decides where a piece may stand and web/arrange.js asks it; here a piece is only drawn there. Every movement is a
  // tween marked `piece`; rush() runs them all to their end at once, so a new one never starts from a half-finished picture.
  const built = (list) => new Promise((ok) => { const look = () => (list.every((p) => p.isReady()) ? ok() : setTimeout(look, 10)); look(); });
  const PC = theme.piece, still2 = (ms) => (still ? 1 : ms), rush = () => { for (let k = 0; k < 9; k++) { const l = tweens.filter((t) => t.piece); if (!l.length) return; tweens = tweens.filter((t) => !t.piece); l.forEach((t) => { t.step(t.ease(1)); t.done?.(); }); } };
  const move = (ms, step, o = {}) => tween(still2(ms), step, { ...o, delay: still ? 0 : o.delay, piece: true });
  let inHand = null, ask = null; const stock = new Map(), stockKey = (i) => (stock.has(i.id) ? i.id : i.sku || i.id);
  const find = (id) => { for (const f of floors) for (const r of f.rooms) for (const p of r.pieces) if (p.userData.item.id === id) return { f, r, p }; return null; };
  // The light: a flat sheet just above the floor. Its colour is added to the picture; `no` turns it into the opposite, a footprint of night with a red rim.
  const lights = [0, 1, 2, 3].map(() => { // under what is picked, under another piece, and for wrong(): a footprint and a doorway
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, premultipliedAlpha: true, toneMapped: false,
      uniforms: { hf: { value: new THREE.Vector2(1, 1) }, col: { value: new THREE.Color(PC.light) }, red: { value: new THREE.Color(...PC.no) }, gain: { value: PC.gain }, no: { value: 0 }, on: { value: 0 }, up: { value: 0 }, fill: { value: -1 } },
      vertexShader: 'uniform vec2 hf; varying vec2 vP; void main(){ vP = position.xz * 2. * (hf + .35); gl_Position = projectionMatrix * modelViewMatrix * vec4(vP.x, 0., vP.y, 1.); }',
      fragmentShader: `uniform vec2 hf; uniform vec3 col, red; uniform float gain, no, on, up, fill; varying vec2 vP;
        float sd(vec2 p, vec2 b, float r){ vec2 q = abs(p) - b + r; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r; }
        void main(){ float d = sd(vP, hf + .02, .08), out1 = 1. - clamp(d / .22, 0., 1.);
          float wide = .017 + .014 * clamp(col.r - col.b, 0., 1.), rim1 = exp(-d * d / (wide * wide)); // one rim, soft on both sides; amber is wider, or it is lost on a lamp-lit floor
          float a = mix(d > 0. ? .3 * pow(out1, 3.) : mix(.14, .3, exp(d * 22.)), d > 0. ? .16 * pow(out1, 3.) : .04, up) + rim1 * .8;
          float under = up * .72 * (1. - smoothstep(-.12, .13, d)) * (1. - rim1 * .7); // what a lifted piece keeps the lamps from: drawn here, over the floor, or the light would wash it out
          float rim = smoothstep(${PC.rim.toFixed(3)}, ${(PC.rim * .5).toFixed(3)}, abs(d - .03)), o = max(d > 0. ? pow(out1, 1.3) * .93 : .93, rim);
          gl_FragColor = mix(vec4(col * gain * a, under), vec4(mix(vec3(.004, .005, .012), red, rim) * o, o), no) * on;
          if (fill >= 0.) { float r = smoothstep(.075, .04, abs(d - .03)), a = max(r, d < 0. ? fill * (.7 + .3 * step(.5, fract((vP.x + vP.y) * 3.2))) : 0.); gl_FragColor = vec4(red * a, a) * on; } }` /* fill: only the outline, and this much of the inside in stripes. For wrong(), where it is drawn over everything */ });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), m); mesh.renderOrder = 2; mesh.frustumCulled = false; mesh.visible = false; root.add(mesh); return { mesh, u: m.uniforms, id: null };
  });
  function seatLight(l) { const at = l.id && find(l.id); if (!at) return; const g = C.group(at.r.room, l.id), p = g ? find(g.base.id).p : at.p, i = p.userData.item; if (l.mesh.parent !== at.f.group) at.f.group.add(l.mesh); l.mesh.position.set(p.position.x, .03, p.position.z); l.mesh.rotation.y = p.rotation.y; l.u.hf.value.set(i.w / 2, i.d / 2); if (l.was) l.u.hf.value.lerp(l.was, l.left); }
  // Ease one light to { colour, gain, no, on }; a different piece starts from dark.
  function shine(l, id, to, ms = 160, o = {}) {
    if (id && id !== l.id) { l.id = id; l.u.on.value = 0; l.u.no.value = to.no ?? 0; l.u.gain.value = to.gain ?? PC.gain; if (to.colour) l.u.col.value.set(to.colour); } seatLight(l); l.mesh.visible = !!l.id;
    const me = l.now = {}, u = l.u, a = { on: u.on.value, no: u.no.value, gain: u.gain.value, col: u.col.value.clone() }, b = { on: to.on ?? 1, no: to.no ?? 0, gain: to.gain ?? a.gain, col: to.colour ? new THREE.Color(to.colour) : a.col.clone() };
    if (!l.id || (a.on === b.on && a.no === b.no && a.gain === b.gain && a.col.equals(b.col))) return;
    move(ms, (k) => { if (l.now !== me) return; for (const n of ['on', 'no', 'gain']) u[n].value = a[n] + (b[n] - a[n]) * k; u.col.value.lerpColors(a.col, b.col, k); }, { ...o, done: () => { if (l.now === me && !b.on) { l.mesh.visible = false; l.id = null; } } });
  }
  // A piece with what stands on it, as one thing that can be posed. Offsets come from the room's data, which is the truth.
  function rig(id, alone) {
    const { f, r } = find(id), g = C.group(r.room, id, alone), b = g.base, cs = Math.cos(b.rot), sn = Math.sin(b.rot), p = find(b.id).p;
    return { f, r, p, id: b.id, x: b.x, z: b.z, rot: b.rot, y: 0, w: 1, h: 1, lift: p.userData.lift || 0,
      parts: [...g.items.slice(1), ...g.fittings].map((i) => { const dx = i.x - b.x, dz = i.z - b.z; return { p: find(i.id).p, u: dx * cs - dz * sn, v: dx * sn + dz * cs, rot: i.rot - b.rot, up: i.lift ?? b.h }; }) };
  }
  function pose(k, to = {}) { // scaled from the floor, so a squash never lifts the feet
    Object.assign(k, to); const cs = Math.cos(k.rot), sn = Math.sin(k.rot); k.p.position.set(k.x, k.lift + k.y, k.z); k.p.rotation.y = k.rot; k.p.scale.set(k.w, k.h, k.w); aimLights(k.p);
    for (const q of k.parts) { q.p.position.set(k.x + q.u * cs + q.v * sn, k.lift + k.y + q.up * k.h, k.z - q.u * sn + q.v * cs); q.p.rotation.y = k.rot + q.rot; aimLights(q.p); }
    castersMoved = true; lights.forEach(seatLight); invalidate();
  }
  // every piece of a room exactly where the room's data says
  function rest(r) {
    const all = new Map([...r.room.items, ...(r.room.fittings || [])].map((i) => [i.id, i]));
    for (const p of r.pieces) { const i = p.userData.item = all.get(p.userData.item.id) || p.userData.item; if (i.kind) p.userData.lift = i.lift || 0; else if (i.type === 'tv') { const g = C.group(r.room, i.id); p.userData.lift = g && g.base !== i ? g.base.h : i.lift || 0; } p.position.set(i.x, p.userData.lift || 0, i.z); p.rotation.y = i.rot || 0; p.scale.setScalar(1); aimLights(p); }
    castersMoved = true; lights.forEach(seatLight); invalidate();
  }
  const FALL = bezier(.5, 0, 1, .6), selected = lights[0];
  function squash(k, gain, done) { // contact: the light jumps and eases back, the piece gives and recovers
    if (selected.id && selected.u.on.value > 0 && !still) { selected.u.gain.value = PC.gain * PC.flash; shine(selected, null, { gain, no: 0 }, 360); }
    move(60, (u) => pose(k, { w: 1 + .05 * u, h: 1 - .07 * u }), { done: () => move(220, (u) => pose(k, { w: 1.05 - .05 * u, h: .93 + .07 * u }), { ease: EASE.snap, done }) });
  }
  const shade = (to, ms) => { const u = selected.u.up, from = u.value; move(ms, (k) => { u.value = from + (to - from) * k; }); }; // the shadow under a lifted piece
  const fall = (k, gain, done) => { const y = k.y; if (selected.u.up.value) shade(0, 380); move(120, (u) => pose(k, { y: y * (1 - u) }), { ease: FALL, done: () => squash(k, gain, done) }); };
  const glideTo = (k, to, ms, done) => { const a = { x: k.x, z: k.z, rot: k.rot }, dr = Math.atan2(Math.sin(to.rot - a.rot), Math.cos(to.rot - a.rot)); move(ms, (u) => pose(k, { x: a.x + (to.x - a.x) * u, z: a.z + (to.z - a.z) * u, rot: a.rot + dr * u }), { done }); };
  const thaw = () => { frozen = false; api.refit(); };
  // a copy of a piece's materials that can fade, made once and kept with the piece
  const ghosts = (p) => { if (!p.userData.ghosts) { const made = new Map(); p.userData.ghosts = []; p.traverse((o) => { if (!o.isMesh) return; if (!made.has(o.material)) { const m = o.material, c = m.clone(); c.onBeforeCompile = m.onBeforeCompile; c.customProgramCacheKey = m.customProgramCacheKey; c.transparent = true; made.set(m, c); } p.userData.ghosts.push({ o, solid: o.material, ghost: made.get(o.material), full: o.material.opacity }); }); } return p.userData.ghosts; };
  // Build the shaders a piece needs for the moving and the settled picture before it is seen, so a swap never stalls.
  function compileFor(p) {
    const both = () => { key.visible = true; spot.visible = false; renderer.setRenderTarget(liveRT); renderer.compile(p, camera, scene); }; both();
    key.visible = false; spot.visible = true; renderer.setRenderTarget(sampRT); renderer.compile(p, camera, scene); key.visible = true; spot.visible = false;
    p.traverse((o) => { if (o.isMesh && o.material.map) renderer.initTexture(o.material.map); });
    const gs = ghosts(p); gs.forEach((g) => { g.o.material = g.ghost; }); both(); gs.forEach((g) => { g.o.material = g.solid; }); renderer.setRenderTarget(null); return built([...renderer.info.programs]);
  }
  // --- a whole request (docs/design/07-ask.md): several pieces at once, pieces that come and go, a room's colours, its lamps while it waits ---
  // become() is handed a room whose data already says how it should look and plays the difference; prepare() is asked first, so
  // that nothing is fetched and no shader is built while pieces land. `ended`: the last of several to finish puts the room to rest.
  let joined = false; const hush = () => { if (!joined) rush(); }, ended = (r) => { if (r.many > 1) { r.many--; return; } r.many = 0; r.sliding = null; rest(r); };
  const roomOf = (id) => { for (const f of floors) for (const r of f.rooms) if (r.room.id === id) return { f, r }; return null; };
  // Lights to spare. A new light would mean new shaders for the whole house, so the light of a lamp that goes is kept, unlit, for
  // the next one that comes; and where there is none, the shaders for one more are built out of sight first.
  const spares = [], NOBOX = new THREE.Vector4(1, 1, -1, -1), idle = () => ({ box: NOBOX, f: floors[0], src: { cfg: { intensity: 1 } }, aim: null }), beams = (p) => p.userData.sources.reduce((n, s) => n + (s.back ? 2 : 1), 0);
  function wire(s, f, r) { for (const n of ['point', 'back']) { const l = s[n] && spares.pop(); if (!l) continue; l.color.set(n === 'point' ? s.colour : s.cfg.back.color); l.distance = (n === 'point' ? s.cfg : s.cfg.back).distance; l.userData.lamp = { box: r.box, f, src: s, aim: n === 'point' ? s.aim : null }; s[n] = l; } }
  function unwire(s) { for (const l of [s.point, s.back]) if (l && l.parent === lampRoot && !spares.includes(l)) { l.intensity = 0; l.userData.lamp = idle(); spares.push(l); } }
  async function moreLights(n) {
    n = Math.min(n - spares.length, MAXL - lampRoot.children.length); if (n <= 0) return; const ls = Array.from({ length: n }, () => { const l = new THREE.PointLight('#ffffff', 0, 7.5, 2); l.userData.at = new THREE.Vector3(); l.userData.lamp = idle(); return l; });
    lampRoot.add(...ls); renderer.setRenderTarget(liveRT); renderer.compile(scene, camera); key.visible = false; spot.visible = true; renderer.setRenderTarget(sampRT); renderer.compile(scene, camera); renderer.setRenderTarget(null); key.visible = true; spot.visible = false; lampRoot.remove(...ls);
    await built([...renderer.info.programs]); lampRoot.add(...ls); lampList.length = 0; spares.push(...ls); invalidate();
  }
  const laid = new Map(), floorKey = (id, finish) => id + '|' + finish; // floors of a room in other finishes
  function lay(f, r, finish) { // the same floor in another finish: its texture's scale differs, the rest does not
    const k = floorKey(r.room.id, finish); if (laid.has(k)) return laid.get(k); const st = styleOf(f.k)({ ...r.room, floor: finish }), m = floorMat(st.floor, st.floorTint), g = r.mesh.geometry.clone(), by = (r.mesh.material.userData.size || 1) / (m.userData.size || 1), uv = g.attributes.uv; for (let n = 0; n < uv.count; n++) uv.setXY(n, uv.getX(n) * by, uv.getY(n) * by);
    const mesh = new THREE.Mesh(g, m); mesh.receiveShadow = true; Object.assign(mesh.userData, { room: r.room, floor: f.k }); laid.set(k, mesh); return mesh;
  }
  const coming = (r, to) => { const drawn = new Set(r.pieces.map((p) => p.userData.item.id)); return [...to.items, ...(to.fittings || [])].filter((i) => !drawn.has(i.id)); };
  const appear = (p, ms = 200) => { const g = ghosts(p); g.forEach((o) => { o.o.material = o.ghost; o.ghost.opacity = 0; }); move(ms, (u) => g.forEach((o) => { o.ghost.opacity = o.full * u; }), { ease: (u) => u, done: () => g.forEach((o) => { o.o.material = o.solid; o.ghost.opacity = o.full; }) }); };
  const lampUp = (p, r) => { if (!p.userData.sources.length) return; for (const s of p.userData.sources) s.dim = 0; move(600, (u) => { for (const s of p.userData.sources) s.dim = (r.dim ?? 1) * u; }, { delay: 100 }); };
  function enter(f, r, item) { const p = stock.get(stockKey(item)); if (!p) return false; stock.delete(stockKey(item)); p.userData.item = item; p.userData.own = true; r.pieces.push(p); f.group.add(p); for (const s of p.userData.sources) wire(s, f, r); p.userData.lift = item.lift || 0; p.position.set(item.x, p.userData.lift, item.z); p.rotation.y = item.rot || 0; aimLights(p); return true; } // all of them before any moves: a table looks for the lamp on it
  function arrive(f, r, item, gain) { // the second half of a swap: it drops from 0.35 m
    const p = find(item.id).p; lampUp(p, r); appear(p); castersMoved = true; if (item.kind) return ended(r); // a lamp on a table comes down with the table
    const g = item.type === 'tv' && C.group(r.room, item.id); p.userData.lift = g && g.base.id !== item.id ? g.base.h : item.lift || 0; const k = rig(item.id, true), top = still ? 0 : PC.drop; let hit = false;
    const touch = () => { if (hit) return; hit = true; squash(k, gain, () => ended(r)); }; pose(k, { y: top }); move(360, (u) => { if (!hit) pose(k, { y: Math.max(0, top * (1 - u)) }); if (u >= 1) touch(); }, { ease: EASE.pop, done: touch });
  }
  function depart(f, r, p) { // the first half: it sinks 0.1 m and fades
    const y0 = p.position.y, gs = ghosts(p), dims = p.userData.sources.map((s) => s.dim); p.userData.own = p.userData.leaving = true; /* leaving: another change may land before it is gone, and it goes only once */ gs.forEach((g) => { g.o.material = g.ghost; });
    move(160, (u) => { p.position.y = y0 - .1 * u; p.scale.setScalar(1 - .1 * u); gs.forEach((g) => { g.ghost.opacity = g.full * (1 - u); }); p.userData.sources.forEach((s, n) => { s.dim = dims[n] * (1 - u); }); castersMoved = true; }, { done: () => {
      p.userData.leaving = false; r.pieces.splice(r.pieces.indexOf(p), 1); f.group.remove(p); p.scale.setScalar(1); gs.forEach((g) => { g.o.material = g.solid; g.ghost.opacity = g.full; }); p.userData.sources.forEach(unwire); stock.set(p.userData.item.id, p); castersMoved = true; ended(r); } });
  }
  function dye(f, r, brush) { // walls ease to their new colour; the new floor comes up over the old one
    const id = r.room.id, was = r.wallAs || r.room.wall, to = r.room.wall; if (was !== to) { const a = new THREE.Color(was), b = new THREE.Color(to), c = new THREE.Color(); r.wallAs = to; if (brush) { const w = { was: a, to: b, rx: brush.right[0], rz: brush.right[1], at: brush.min - .1, u: 0 }; fronts.set(id, w); move(brush.ms, (u) => { w.u = u; w.at = brush.min - .1 + (brush.max - brush.min + .2) * EASE.stroke(u); if (u >= 1) fronts.delete(id); buildWalls(f); }, { ease: (u) => u }); } else { washed.set(id, was); move(600, (u) => { washed.set(id, '#' + c.lerpColors(a, b, u).getHexString()); if (u >= 1) washed.delete(id); buildWalls(f); }); } }
    if (r.floorAs && r.floorAs !== r.room.floor) { const old = r.mesh, mesh = lay(f, r, r.room.floor); laid.set(floorKey(id, r.floorAs), old); r.floorAs = r.room.floor; r.mesh = mesh; mesh.position.y = .002; f.group.add(mesh); appear(mesh, 600); move(600, () => {}, { done: () => { f.group.remove(old); mesh.position.y = 0; } }); }
  }
  const ASK = {
    // everything a room needs before it can hold `to`: models, lights, shaders. Rejects if a file does not load. pairs: [old id, new id] of each swap
    async prepare(id, to, pairs = []) {
      const { f, r } = roomOf(id), list = coming(r, to), drawn = new Map(r.pieces.map((p) => [p.userData.item.id, p])); let need = 0;
      for (const i of list) { if (!stock.has(i.id)) { const k = i.sku && stock.has(i.sku) ? i.sku : '', made = k ? null : await shop(i, r.room, true), p = made ? buildPiece(i, 0, made, mats, theme) : stock.get(k); if (k) stock.delete(k); stock.set(i.id, p); } const old = pairs.find((q) => q[1] === i.id), p0 = old && drawn.get(old[0]); need += Math.max(0, beams(stock.get(i.id)) - (p0 ? beams(p0) : 0)); }
      await moreLights(need); for (const i of list) await compileFor(stock.get(i.id)); if (to.floor && to.floor !== r.room.floor) await compileFor(lay(f, r, to.floor));
    },
    prepared: (id, to) => { const { r } = roomOf(id); return coming(r, to).every((i) => stock.has(i.id)) && (!to.floor || to.floor === (r.floorAs || r.room.floor) || laid.has(floorKey(id, to.floor))); },
    drawnAs: (id) => { const { r } = roomOf(id); r.wallAs ??= r.room.wall; r.floorAs ??= r.room.floor; }, // called before the room's data changes: the colours on screen now
    // pairs as above. drop: moved pieces are lifted and set down, not slid. now: at once, for a room that is being left. over: what is still landing goes on landing. brush: from stroke(), the walls change behind an edge. dark: a lamp that comes in stays unlit until kindle()
    become(id, pairs = [], { drop = false, now = false, gain = PC.gain, over = false, brush = null, dark = false } = {}) {
      if (!over) rush(); if (!dark) ASK.kindle(id, true); const { f, r } = roomOf(id), data = new Map([...r.room.items, ...(r.room.fittings || [])].map((i) => [i.id, i])), drawn = new Map(r.pieces.map((p) => [p.userData.item.id, p])), jobs = [], swapped = new Set(), based = new Set();
      for (const [a, b] of pairs) if (drawn.has(a) && !data.has(a) && data.has(b) && !drawn.has(b) && stock.has(b)) { swapped.add(a).add(b); jobs.push(() => { drawn.get(a).userData.own = true; PIECE.swap(a, data.get(b), { gain }); }); }
      for (const [k, p] of drawn) if (!data.has(k) && !swapped.has(k) && !p.userData.leaving) jobs.push(() => depart(f, r, p)); for (const [k, i] of data) if (!drawn.has(k) && !swapped.has(k) && enter(f, r, i)) jobs.push(() => arrive(f, r, i, gain));
      for (const [k, p] of drawn) { const i = data.get(k); if (!i || i.kind || !(Math.hypot(p.position.x - i.x, p.position.z - i.z) > 1e-4 || Math.abs(Math.sin((p.rotation.y - (i.rot || 0)) / 2)) > 1e-4)) continue; const b = C.group(r.room, k).base.id; if (based.has(b) || swapped.has(b) || (over && r.sliding?.has(b))) continue; based.add(b); (r.sliding ??= new Set()).add(b); jobs.push(() => PIECE[drop ? 'turn' : 'slide'](k, gain)); }
      r.many = (over ? r.many || 0 : 0) + jobs.length; joined = true; for (const j of jobs) j(); joined = false; for (const p of r.pieces) if (!drawn.has(p.userData.item.id)) for (const s of p.userData.sources) s.wake = dark ? 0 : 1; if (!r.many) for (const p of r.pieces) p.userData.item = data.get(p.userData.item.id) || p.userData.item; /* only a colour: what is drawn still goes by today's data */ dye(f, r, brush); if (now) rush(); invalidate();
    },
    // The lamps that waited come on, one after the other, 240 ms apart and the last within 720. now: at once. → when each begins, in ms from here
    kindle(id, now = false) {
      const { r } = roomOf(id), l = r.pieces.filter((p) => p.userData.sources.some((s) => s.wake < 1)), set = (p, v) => { for (const s of p.userData.sources) s.wake = v; }; if (now) { for (const p of l) set(p, 1); if (l.length) invalidate(); return []; }
      return l.map((p, k) => { const delay = 240 + k * Math.min(240, 480 / Math.max(1, l.length - 1)); move(600, (u) => set(p, u), { delay, done: () => set(p, 1) }); return delay; });
    },
    // for hands.js. A room seen from where the camera is now: which way is right and which is away on its floor, and from where to where it reaches, left to right
    stroke(id) { const e = camera.matrixWorld.elements, l = Math.hypot(e[0], e[2]) || 1, right = [e[0] / l, e[2] / l], g = roomOf(id).r.room.poly.map((q) => q[0] * right[0] + q[1] * right[1]); return { right, away: [right[1], -right[0]], min: Math.min(...g), max: Math.max(...g) }; },
    painted: (id) => fronts.get(id)?.u, // how far that edge has come, 0 to 1
    spot(id, x, y, z) { const v = new THREE.Vector3(x - cx, roomOf(id).f.group.position.y + y, z - cz).project(camera), b = canvas.getBoundingClientRect(); return [b.left + (v.x + 1) / 2 * b.width, b.top + (1 - v.y) / 2 * b.height]; }, // any point of a room, on the screen
    // The room's lamps while a request is out: down to 42 percent, then between 35 and 50, 2,400 ms a cycle, in step with the
    // lantern. It has an end. since: how long the lantern has been at it already. A travel takes the lamps over, as it always does.
    breathe(id, since = 0, most = 80000) {
      tweens = tweens.filter((t) => !t.breath && !t.hint); const at = roomOf(id), from = at.r.dim ?? 1, left = most - since; if (left <= 0) return; if (still) return ASK.glow(id, .42, 1);
      tween(left, (u) => { const t = u * left, b = .425 - .075 * Math.cos(Math.PI * (since + t) / 1200), k = EASE.glide(Math.min(1, t / 500)); api.level(id, from + (b - from) * k); }, { ease: (u) => u, breath: true });
    },
    glow(id, to, ms) { tweens = tweens.filter((t) => !t.breath && !t.hint); const { r } = roomOf(id), from = r.dim ?? 1; if ((focus.level === 'room' && focus.room !== id) || Math.abs(from - to) < 1e-3) return; tween(still ? 1 : ms, (u) => api.level(id, from + (to - from) * u), { hint: true }); },
    calm: () => { tweens = tweens.filter((t) => !t.breath); invalidate(); },
  };
  // one of the lights as a red mark on the floor, over everything
  const flatFor = (f, me) => (l, x, z, rot, w, d, fill) => { l.u.fill.value = fill; l.mesh.material.depthTest = false; l.mesh.renderOrder = 9; if (l.mesh.parent !== f.group) f.group.add(l.mesh); l.mesh.position.set(x, .032, z); l.mesh.rotation.y = rot; l.u.hf.value.set(w / 2, d / 2); l.u.no.value = 1; l.mesh.visible = true; me.on.push(l); };
  const doorway = (flat, me, [a, b, c]) => { const w = Math.hypot(b[0] - a[0], b[1] - a[1]), d = Math.hypot(c[0] - b[0], c[1] - b[1]); flat(lights[3], (a[0] + c[0]) / 2, (a[1] + c[1]) / 2, Math.atan2(-(b[1] - a[1]), b[0] - a[0]), w, d, .55); lights[3].mesh.position.y = .036; me.spot = [(a[0] + c[0]) / 2, 0, (a[1] + c[1]) / 2]; };
  let shown = null; const PIECE = {
    // the doorway a piece can't be carried through. The piece itself stands in the room as it is
    narrow(roomId, door) { const me = PIECE.right(), at = roomOf(roomId); if (!at) return; me.f = at.f; doorway(flatFor(at.f, me), me, door); move(360, (u) => { if (shown === me) for (const l of me.on) l.u.on.value = u; }); },
    // A piece that does not fit, seen where it would stand: the thing itself, half there, over its true footprint; the doorway or the piece it is in the way of; and the one it would
    // replace out of sight. at: the piece with its place. old: that piece's id. door: four corners of a doorway's floor. other: the id of what is in the way. The room's data is not touched.
    async wrong(roomId, { at, old, door, other }) {
      const me = PIECE.right(), { f, r } = roomOf(roomId), p = buildPiece(at, 0, await shop(at, r.room, true), mats, theme); await compileFor(p); if (shown !== me || !roomOf(roomId)) return false;
      p.traverse((o) => { o.castShadow = false; }); const gs = ghosts(p); gs.forEach((g) => { g.o.material = g.ghost; g.ghost.opacity = 0; g.ghost.depthWrite = true; g.ghost.emissive?.setRGB(.3, .022, .014); }); for (const m of new Set(gs.map((g) => g.ghost))) if (m.color) { m.color.r *= .7; m.color.g *= .2; m.color.b *= .17; } /* solid, and red under any lamp: it is the thing that can't be there */ f.group.add(p); me.p = p; me.f = f;
      const g = old && C.group(r.room, old, true); me.hid = g ? [g.base, ...g.fittings].map((i) => find(i.id)?.p).filter(Boolean) : []; me.hid.forEach((q) => { q.visible = false; });
      const flat = flatFor(f, me); flat(lights[2], at.x, at.z, at.rot, at.w, at.d, 0); me.at = at;
      if (door) doorway(flat, me, door);
      if (other && find(other)) { const o = find(other).p.userData.item; flat(lights[3], o.x, o.z, o.rot, o.w + .06, o.d + .06, .55); me.spot = [o.x, o.h, o.z]; }
      castersMoved = true; move(360, (u) => { if (shown !== me) return; for (const l of me.on) l.u.on.value = u; gs.forEach((g) => { g.ghost.opacity = g.full * .92 * u; }); }); return true;
    },
    right() { const was = shown, me = shown = { on: [], hid: [] }; if (was?.on.length || was?.p) { was.hid.forEach((q) => { q.visible = true; }); if (was.p) was.f.group.remove(was.p); for (const l of was.on) { l.mesh.visible = false; l.u.on.value = l.u.no.value = 0; l.u.fill.value = -1; l.mesh.material.depthTest = true; l.mesh.renderOrder = 2; } castersMoved = true; invalidate(); } return me; },
    // where to write what is wrong, on the screen: the top of the piece, and the spot. null: nothing is shown, or it is not drawn yet
    wrongAt() { const s = shown; if (!s?.at && !s?.spot) return null; const b = canvas.getBoundingClientRect(), to = ([x, y, z]) => { const v = new THREE.Vector3(x - cx, s.f.group.position.y + y, z - cz).project(camera); return [b.left + (v.x + 1) / 2 * b.width, b.top + (1 - v.y) / 2 * b.height]; }; return { piece: s.at ? to([s.at.x, s.at.h, s.at.z]) : null, spot: s.spot ? to(s.spot) : null }; },
    // the light under the selected piece: { colour, gain }, or no id to put it out
    mark(id, { colour = PC.light, gain = PC.gain } = {}) { if (id) shine(selected, id, { colour, gain }, 160); else shine(selected, null, { on: 0 }, 160); },
    flash(id) { const l = lights[1]; shine(l, id, { colour: PC.light, gain: PC.gain }, 160); move(160, (u) => {}, { delay: 440, done: () => { if (l.id === id) shine(l, null, { on: 0 }, 160); } }); },
    lift(id) { rush(); inHand = rig(id); inHand.from = { x: inHand.x, z: inHand.z, rot: inHand.rot }; shade(1, 160); move(160, (u) => inHand && pose(inHand, { y: still ? 0 : PC.lift * u })); invalidate(); return { x: inHand.x, z: inHand.z, rot: inHand.rot }; },
    hold(to) { if (inHand) { if (to.rot !== inHand.goal && to.rot != null) { inHand.goal = to.rot; const k = inHand, a = k.rot, dr = Math.atan2(Math.sin(to.rot - a), Math.cos(to.rot - a)); if (Math.abs(dr) > 1e-6) move(220, (u) => pose(k, { rot: a + dr * u })); } pose(inHand, { x: to.x, z: to.z }); } },
    // where the hand asks for is refused: the light goes out, here and under what is in the way
    refuse(on, other) { shine(selected, null, { no: on ? 1 : 0 }, 160); const l = lights[1]; if (on && other) { if (l.id !== other) l.u.no.value = 1; shine(l, other, { no: 1, colour: PC.light }, 160); } else if (l.id) shine(l, null, { no: 1, on: 0 }, 160); },
    // let go: the room's data already says where it stands. `back`: it glides there first
    drop({ gain = PC.gain, back = false } = {}) { rush(); const k = inHand, r = k.r, i = r.room.items.find((o) => o.id === k.id); inHand = ask = null; PIECE.refuse(false); const down = () => fall(k, gain, () => { rest(r); thaw(); }); if (back || Math.abs(k.rot - i.rot) > .01) glideTo(k, i, 220, down); else { pose(k, { x: i.x, z: i.z }); down(); } },
    turn(id, gain = PC.gain) { hush(); const k = rig(id), was = find(k.id).p, to = { x: k.x, z: k.z, rot: k.rot }; pose(k, { x: was.position.x, z: was.position.z, rot: was.rotation.y }); move(160, (u) => pose(k, { y: PC.lift * u }), { done: () => glideTo(k, to, 220, () => fall(k, gain, () => ended(k.r))) }); },
    noTurn(id) { rush(); const k = rig(id), a = k.rot; move(220, (u) => pose(k, { rot: a - Math.sin(Math.PI * u) * Math.PI / 15 }), { ease: (u) => u, done: () => rest(k.r) }); shine(selected, null, { no: 1 }, 160); move(1, () => {}, { delay: 600, done: () => shine(selected, null, { no: 0 }, 160) }); },
    slide(id) { hush(); const k = rig(id), p = k.p, to = { x: k.x, z: k.z, rot: k.rot }; pose(k, { x: p.position.x, z: p.position.z, rot: p.rotation.y }); glideTo(k, to, 220, () => ended(k.r)); },
    // The model for a piece that is about to be swapped in, with its shaders. Rejects if the file does not load.
    async ready(item, room) { const key = stockKey(item); if (!stock.has(key)) { const made = await shop(item, room, true); if (!stock.has(key)) stock.set(key, buildPiece(item, 0, made, mats, theme)); } await compileFor(stock.get(key)); },
    fadable: (id) => { const at = find(id); return at ? compileFor(at.p) : null; },
    swap(oldId, item, { colour = PC.light, gain = PC.gain } = {}) { // the room's data already holds `item`; ready(item) has resolved
      hush(); const { f, r, p: p0 } = find(oldId), p1 = stock.get(stockKey(item)); stock.delete(stockKey(item)); r.pieces[r.pieces.indexOf(p0)] = p1; f.group.add(p1); p1.userData.item = item;
      p1.userData.sources.forEach((s, n) => { const o = p0.userData.sources[n]; if (!o) { wire(s, f, r); s.dim = 0; return; } s.point = o.point; s.point.color.copy(s.colour); s.point.distance = s.cfg.distance; if (s.back && o.back) { s.back = o.back; } for (const l of [s.point, s.back]) if (l) l.userData.lamp = { box: r.box, f, src: s, aim: l === s.point ? s.aim : null }; s.dim = 0; }); // the light itself stays: a new one would mean new shaders for the whole house
      p0.userData.sources.slice(p1.userData.sources.length).forEach(unwire); // a lamp that made way for something that is not one
      const was = r.pieces.map((p) => ({ p, y: p.position.y, x: p.position.x, z: p.position.z })); { const all = new Map([...r.room.items, ...(r.room.fittings || [])].map((i) => [i.id, i])); for (const p of r.pieces) p.userData.item = all.get(p.userData.item.id) || p.userData.item; } if (item.type === 'tv') p1.userData.lift = p0.userData.lift;
      const k = rig(item.id, true), y0 = p0.position.y, gs = ghosts(p0), g1 = ghosts(p1), lit = selected.id === oldId, top = still ? 0 : PC.drop; g1.forEach((g) => { g.o.material = g.ghost; g.ghost.opacity = 0; });
      if (lit) { selected.was = selected.u.hf.value.clone(); selected.left = 1; selected.id = item.id; shine(selected, item.id, { colour, gain }, 160); } // the light stays on and takes the new piece's size and colour
      const parts = k.parts.map((q) => ({ q, a: was.find((o) => o.p === q.p) })); let gone = 0, hit = false; // how far the old piece has gone, and what stood on it has come over
      const come = (y) => { pose(k, { y }); if (gone < 1) for (const { q, a } of parts) { const p = q.p.position; p.set(a.x + (p.x - a.x) * gone, a.y + (p.y - a.y) * gone, a.z + (p.z - a.z) * gone); aimLights(q.p); } };
      const touch = () => { if (hit) return; hit = true; squash(k, gain, () => ended(r)); };
      // Both start on the same frame. The old one stays solid while the new one appears over it, then fades off the solid new one: a whole piece is in the spot on every frame.
      let over = false; const cross = () => { if (over) return; over = true; g1.forEach((g) => { g.o.material = g.solid; g.ghost.opacity = g.full; }); gs.forEach((g) => { g.o.material = g.ghost; }); };
      move(200, (u) => { gone = u; selected.left = 1 - u; p0.position.y = y0 - .1 * u; p0.scale.setScalar(1 - .1 * u); castersMoved = true;
        if (u < .5) g1.forEach((g) => { g.ghost.opacity = g.full * u * 2; }); else { cross(); gs.forEach((g) => { g.ghost.opacity = g.full * (2 - u * 2); }); } }, { ease: (u) => u, done: () => {
        cross(); f.group.remove(p0); gs.forEach((g) => { g.o.material = g.solid; g.ghost.opacity = g.full; }); p0.scale.setScalar(1); stock.set(p0.userData.own ? p0.userData.item.id : stockKey(p0.userData.item), p0); selected.was = null; } });
      come(top); move(360, (u) => { if (!hit) come(Math.max(0, top * (1 - u))); if (u >= 1) touch(); }, { ease: EASE.pop, done: touch });
      if (p1.userData.sources.length) move(600, (u) => { for (const s of p1.userData.sources) s.dim = (r.dim ?? 1) * u; }, { delay: 100 });
    },
    // One picture for the catalog: this piece alone, in the house's night (web/card.js)
    async portrait(item, room) { const p = buildPiece({ ...item, x: 0, z: 0, rot: 0 }, 0, await shop(item, room, true), mats, theme); p.traverse((o) => { if (o.isMesh && o.material.isMeshStandardMaterial) o.material = o.material.clone(); }); return (await import('./card.js')).draw(p, item); },
  };
  function takeAsk() { const a = ask; ask = null; if (inHand) api.onAsk?.(a); }

  // --- focus: the camera travels, floors above lift off like lids ---
  // One travel is three things on one clock: the turn (azimuth, elevation), the move (distance, target, slide) and the
  // state (lids, lamp levels, strings, the step at the end). A drag during travel takes over the turn and nothing else:
  // the move and the state always run to their end, so no floor is ever left hanging.
  let travel = null, opening = false; const stringsOn = theme.strings?.opacity ?? .3;
  function go(next, ms = theme.motion.travel) {
    rush(); frozen = false; focus = next; api.onFocus?.(focus, true); look(); // the panel changes first: its new size is part of the frame the camera aims for
    keepStill(); const s = shots(), fr = frameFor(s.pts(s.az), s.az, s.el, s.target, s.pad);
    const from = { az: view.az, el: view.el, dist: view.dist, target: view.target.clone(), pan: view.pan.clone() }, to = { az: s.az, el: s.el, dist: fr.dist, target: s.target, pan: fr.pan };
    to.az = from.az + ((((to.az - from.az) % 360) + 540) % 360 - 180);
    const lifts = floors.map((f) => ({ f, from: f.lift, to: next.level !== 'house' && f.k > next.floor ? 1 : 0 }));
    for (const l of lifts) if (l.to === 0 || l.from < 1) l.f.group.visible = true;
    const liftBy = theme.liftAbove ?? 11, low = theme.focusDim;
    const dims = floors.flatMap((f) => f.rooms.map((r) => ({ r, from: r.dim ?? 1, to: next.level === 'room' && r.room.id !== next.room ? low : 1 })));
    const nFrom = night, nTo = next.level === 'room' ? (theme.focusNight ?? 1) : 1;
    const me = travel = { turn: true }, sFrom = strings ? strings.material.opacity : 0, sTo = next.level === 'house' ? stringsOn : 0;
    tweens = tweens.filter((t) => t.wall || t.piece); opening = false; api.hinted = null; if (still) ms = 1;
    tween(ms, (u) => {
      const e = EASE.travel(u), g = EASE.glide(u), t = u * ms;
      if (me.turn) { view.az = from.az + (to.az - from.az) * e; view.el = from.el + (to.el - from.el) * e; }
      view.dist = from.dist + (to.dist - from.dist) * e; view.target.lerpVectors(from.target, to.target, e); view.pan.lerpVectors(from.pan, to.pan, e);
      for (const d of dims) { d.r.dim = d.from + (d.to - d.from) * g; for (const p of d.r.pieces) for (const sc of p.userData.sources) sc.dim = d.r.dim; }
      night = nFrom + (nTo - nFrom) * g;
      if (lifts.some((l) => l.from !== l.to)) castersMoved = true;
      for (const l of lifts) { l.f.lift = l.from + (l.to - l.from) * e; l.f.group.position.y = l.f.baseY + l.f.lift * liftBy * (1 + (l.f.k - (next.floor ?? 0)) * .12); }
      if (strings) { const o = u >= 1 ? sTo : Math.max(sFrom * (1 - Math.min(1, t / 120)), sTo * Math.max(0, Math.min(1, (t - (ms - 220)) / 220))); strings.material.opacity = o; strings.visible = o > .004; } // out in 120 ms, back in over the last 220
    }, { ease: (u) => u, done: () => { if (travel === me) travel = null; for (const l of lifts) { l.f.group.visible = l.to === 0; } view.az = ((view.az % 360) + 360) % 360; view.fit = to.dist; updateWalls(); invalidate(); api.onFocus?.(focus); if (drag && pts.size === 2) { drag.dist = view.dist; drag.pinch = Math.hypot(...[...pts.values()].reduce((a, b) => [a[0] - b[0], a[1] - b[1]])); } } });
    updateWalls();
  }
  // --- pointer: drag to turn, wheel or pinch to zoom, tap to pick ---
  const ray = new THREE.Raycaster(), pts = new Map(); let drag = null;
  const under = (e) => { const b = canvas.getBoundingClientRect(); ray.setFromCamera(new THREE.Vector2((e.clientX - b.left) / b.width * 2 - 1, -((e.clientY - b.top) / b.height) * 2 + 1), camera); return ray.intersectObjects(floors.filter((f) => f.group.visible).flatMap((f) => f.rooms.map((r) => r.mesh)))[0]; }; // the floor under the pointer
  // The piece under the pointer, at room level: the nearest box of width, depth and height the ray meets, not the model's
  // triangles, so a thin lamp is easy to hit. A lamp that stands on a piece counts as that piece: they move together.
  const box = new THREE.Box3(), hitAt = new THREE.Vector3(), inv = new THREE.Matrix4(), local = new THREE.Ray(), HANG = { pendant: (i) => [i.h - .3, i.h + .05], hood: (i) => [i.h - .1, 2.4], mirror: (i) => [1.06, i.h] };
  function pieceAt(e, touch) {
    if (focus.level !== 'room' || !ready) return null; const b = canvas.getBoundingClientRect(), f = floors[focus.floor], r = f.rooms.find((r) => r.room.id === focus.room), px = e.clientX - b.left, py = e.clientY - b.top; ray.setFromCamera(new THREE.Vector2(px / b.width * 2 - 1, -(py / b.height) * 2 + 1), camera); let best = null;
    const near = []; for (const p of r.pieces) { if (!p.visible) continue; const i = p.userData.item, [y0, y1] = HANG[i.kind]?.(i) || [0, Math.max(.06, i.h)]; p.updateWorldMatrix(true, false); local.copy(ray.ray).applyMatrix4(inv.copy(p.matrixWorld).invert()); box.min.set(-i.w / 2, y0, -i.d / 2); box.max.set(i.w / 2, y1, i.d / 2);
      if (local.intersectBox(box, hitAt)) { const d = p.localToWorld(hitAt).distanceTo(ray.ray.origin); if (!best || d < best.d) best = { d, i }; } else if (touch) { p.localToWorld(hitAt.set(0, (y0 + y1) / 2, 0)).project(camera); near.push({ i, d: Math.hypot((hitAt.x + 1) / 2 * b.width - px, (1 - hitAt.y) / 2 * b.height - py) }); } }
    if (!best && touch) best = near.filter((o) => o.d < 22).sort((a, b) => a.d - b.d)[0]; if (!best) return null;
    return best.i.kind ? r.room.items.find((o) => C.group(r.room, o.id).fittings.some((t) => t.id === best.i.id)) || best.i : best.i;
  }
  // where a point of the screen meets the floor of the room in view, in house coordinates
  const floorAt = (x, y) => { const b = canvas.getBoundingClientRect(), Y = floors[focus.floor].group.position.y; ray.setFromCamera(new THREE.Vector2((x - b.left) / b.width * 2 - 1, -((y - b.top) / b.height) * 2 + 1), camera); const o = ray.ray.origin, d = ray.ray.direction; if (d.y > -.02) return null; const t = (Y - o.y) / d.y; return { x: o.x + d.x * t + cx, z: o.z + d.z * t + cz }; };
  const spread = () => Math.hypot(...[...pts.values()].reduce((a, b) => [a[0] - b[0], a[1] - b[1]]));
  // One pointer, two jobs. A mouse moves the piece it presses on; a finger moves only the piece already selected, or one it
  // has rested on for 350 ms. Everything else turns the camera, and two fingers always do.
  function grab(d) { const at = floorAt(d.sx, d.sy); if (!at || inHand || travel) return false; frozen = true; const c = api.onGrab?.(d.hit); if (!c) { frozen = false; return false; } d.grip = { x: at.x - c.x, z: at.z - c.z }; canvas.style.cursor = 'grabbing'; return true; }
  const askFor = (d, x, y) => { const at = floorAt(x, y); if (at) { ask = { x: at.x - d.grip.x, z: at.z - d.grip.z }; invalidate(); } };
  const letGo = (d, how) => { d.grip = null; canvas.style.cursor = ''; if (ask) takeAsk(); if (inHand) api.onRelease?.(how); };
  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); if (drag) clearTimeout(drag.rest);
    if (drag?.grip) letGo(drag, 'cancel'); // a second finger during a move cancels it
    const touch = e.pointerType !== 'mouse', me = drag = { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, touch, moved: 0, pinch: pts.size === 2 ? spread() : 0, dist: view.dist, hit: null };
    if (pts.size > 1 || travel || focus.level !== 'room') return; me.hit = pieceAt(e, touch); if (!me.hit) return; me.job = api.mayGrab?.(me.hit, touch) || null; // 'now', 'rest' or nothing
    if (touch && me.job) me.rest = setTimeout(() => { if (drag === me && me.moved <= 4 && !me.grip) grab(me); }, 350);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!pts.has(e.pointerId) || !drag) { if (e.pointerType === 'mouse' && !travel && ready) { const p = pieceAt(e), h = p ? null : under(e); canvas.style.cursor = p ? (api.mayGrab?.(p) ? 'grab' : 'pointer') : h && h.object.userData.room.id !== focus.room ? 'pointer' : ''; } return; } pts.set(e.pointerId, [e.clientX, e.clientY]);
    if (pts.size === 2 && drag.pinch) { const d = spread(); if (!travel) view.dist = Math.min(view.fit * 1.6, Math.max(6, drag.dist * drag.pinch / d)); drag.moved = 99; invalidate(); return; }
    if (drag.grip) { drag.moved = 99; return askFor(drag, e.clientX, e.clientY); }
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY; drag.moved += Math.abs(dx) + Math.abs(dy);
    if (drag.job === 'now') { if (Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) <= (drag.touch ? 8 : 4)) return; clearTimeout(drag.rest); if (grab(drag)) { drag.moved = 99; return askFor(drag, e.clientX, e.clientY); } drag.job = null; }
    if (drag.moved > 4) { clearTimeout(drag.rest); if (drag.hit && !drag.told) { drag.told = true; api.onStuck?.(drag.hit); } if (travel) travel.turn = false; view.az -= dx * .32; view.el = Math.min(78, Math.max(18, view.el + dy * .22)); invalidate(); }
  });
  const up = (e) => {
    pts.delete(e.pointerId); if (!drag) return; const d = drag; clearTimeout(d.rest); if (!pts.size) drag = null;
    if (d.grip) { if (e.type !== 'pointercancel') askFor(d, e.clientX, e.clientY); return letGo(d, e.type === 'pointercancel' ? 'cancel' : 'land'); }
    if (pts.size) { [drag.x, drag.y] = [...pts.values()][0]; return; } // one finger of two left: the other goes on turning from where it is
    if ((d.job === 'now' ? Math.hypot(e.clientX - d.sx, e.clientY - d.sy) > (d.touch ? 8 : 4) : d.moved > 4) || d.pinch || e.type === 'pointercancel') { if (!travel) updateWalls(); invalidate(); return; }
    applyCamera(); if (d.hit && !travel) return api.onTap?.(d.hit); const hit = under(e);
    if (hit && hit.object.userData.room.id !== focus.room) return api.onPick?.(hit.object.userData.room, hit.object.userData.floor);
    if (api.onTap?.(null)) return; // the floor, or empty ground, lets go of the piece
    if (!hit && focus.level !== 'house' && !travel) api.back(); // a tap on empty ground goes up one level
  };
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('wheel', (e) => { e.preventDefault(); if (travel || inHand) return; view.dist = Math.min(view.fit * 1.6, Math.max(6, view.dist * Math.exp(e.deltaY * .0012))); invalidate(); }, { passive: false });
  canvas.addEventListener('webglcontextrestored', () => { castersMoved = true; invalidate(); });

  const api = {
    house, floors, theme, scene, camera, renderer, view, mats, stat, tween, invalidate, EASE, ...PIECE, ...ASK,
    settleLater: (on) => { if (awaited === on) return; awaited = on; if (!on) invalidate(); }, // while the helpers are out the heavy, settled picture waits: it would take their frames
    get held() { return !!inHand; }, resting: () => !inHand && tweens.every((t) => t.breath),
    // where a piece is on the screen (x, y in CSS pixels, at `up` of its height): for the played run and the films
    whereIs: (id, up = .5, dx = 0, dz = 0) => { const { f, p } = find(id), i = p.userData.item, v = new THREE.Vector3(p.position.x + dx - cx, f.group.position.y + p.position.y + i.h * up, p.position.z + dz - cz).project(camera), b = canvas.getBoundingClientRect(); return [b.left + (v.x + 1) / 2 * b.width, b.top + (1 - v.y) / 2 * b.height]; },
    get focus() { return focus; },
    focusHouse: (ms) => go({ level: 'house', floor: null, room: null }, ms),
    focusFloor: (k, ms) => go({ level: 'floor', floor: k, room: null }, ms),
    focusRoom: (id, ms) => { const f = floors.find((f) => f.rooms.some((r) => r.room.id === id)); go({ level: 'room', floor: f.k, room: id }, ms); },
    // bring one room's lights up and let the rest fall back, without moving the camera
    hint: (id) => { if (travel || opening || api.hinted === (id || null)) return; api.hinted = id || null; tweens = tweens.filter((t) => !t.hint); const ds = floors.flatMap((f) => f.rooms.map((r) => ({ r, from: r.dim ?? 1, to: !id || r.room.id === id ? 1 : (theme.hintDim ?? .4) }))); tween(still ? 1 : 220, (u) => { for (const d of ds) { d.r.dim = d.from + (d.to - d.from) * u; for (const p of d.r.pieces) for (const s of p.userData.sources) s.dim = d.r.dim; } }, { hint: true }); },
    // the opening, once per visit: the house stands dark under the moon, then its rooms light one after another, top
    // floor first. It has an end: the last lamp reaches full, the picture settles and drawing stops. A travel that starts
    // meanwhile takes the lamp levels over (go() clears the tweens and runs every level to its own end).
    lightsOn: (hold = 200, gap = 90, ms = 600) => {
      if (still) return; const rs = [...floors].reverse().flatMap((f) => f.rooms); opening = true;
      for (const r of rs) api.level(r.room.id, 0);
      rs.forEach((r, k) => tween(ms, (u) => { r.dim = u; for (const p of r.pieces) for (const s of p.userData.sources) s.dim = u; }, { hint: true, delay: hold + k * gap, done: k === rs.length - 1 ? () => { opening = false; } : undefined }));
    },
    // set one room's lamps to a level, at once (used for the staged stills)
    level: (id, v) => { for (const f of floors) for (const r of f.rooms) if (r.room.id === id) { r.dim = v; for (const p of r.pieces) for (const s of p.userData.sources) s.dim = v; } invalidate(); },
    refit: () => { if (!ready || frozen || JSON.stringify(inset(focus)) === JSON.stringify(covered)) return; if (tweens.some((t) => !t.piece && !t.breath)) stale = true; else easeToFit(); }, // call when the panel has changed size
    back: () => (focus.level === 'room' ? api.focusFloor(focus.floor) : api.focusHouse()),
    liveOnce: () => { lightsLive(); applyCamera(); syncLamps(true); renderer.setRenderTarget(liveRT); renderer.render(scene, camera); stat.calls = renderer.info.render.calls; show(0); }, // one moving frame, for timing
    settled: () => new Promise((ok) => (acc >= N && fadeK >= 1 && !dirty ? ok() : onSettle.push(ok))),
    refresh: () => { updateWalls(true); invalidate(); },
    // frame time while orbiting: n live frames back to back, one pixel read to end each batch, the median batch in ms per frame
    // bench({ drag: true }): the camera still, one piece moved 1 cm a frame, so the moon's shadow map is drawn again every frame
    bench: async ({ batches = 5, n = 40, drag: moving = false } = {}) => { // gl.finish() returns early in Chrome, so each batch ends with a pixel read, which cannot
      const gl = renderer.getContext(), px = new Uint8Array(4), ms = [], az0 = view.az; let k = null, step = 0; if (moving) { rush(); const lr = floors[0].rooms.find((r) => /living/i.test(r.room.name)), i = lr.room.items.find((i) => i.type === 'sofa'); k = rig(i.id); shine(lights[0], i.id, {}, 1); rush(); }
      for (let b = 0; b < batches; b++) { await new Promise((r) => setTimeout(r, 30)); const t0 = performance.now(); for (let i = 0; i < n; i++) { if (k) { step++; pose(k, { x: k.x + (step % 80 < 40 ? .01 : -.01), y: PC.lift }); } else view.az += 1.5; lightsLive(); applyCamera(); syncLamps(true); renderer.setRenderTarget(liveRT); renderer.render(scene, camera); show(0); } gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); ms.push((performance.now() - t0) / n); }
      view.az = az0; if (k) { rest(k.r); shine(lights[0], null, { on: 0 }, 1); } ms.sort((a, b) => a - b); invalidate(); return { ms: +ms[batches >> 1].toFixed(2), worst: +ms[batches - 1].toFixed(2), calls: stat.calls, lamps: lampList.length, px: [renderer.domElement.width, renderer.domElement.height] };
    },
  };
  // --- two houses on one page, and the build (docs/design/06-generate.md; start.js and build.js call these) ---
  // Each house has a view of its own on a canvas of its own. The one out of sight sleeps: it draws nothing and keeps no big buffers.
  let watch = null; const targets = [liveRT, sampRT, accRT, heldRT];
  Object.assign(api, {
    strings, stringsOn, fitNow: refit, ease: (ms) => easeToFit(ms), moving: () => !!travel,
    // every room's lamps to one level, top floor first; it takes over from the opening or a hover
    lamps: (to, ms = 220, apart = 0) => new Promise((ok) => {
      const fs = [...floors].reverse(), last = fs.length - 1, gap = still ? 0 : apart, each = still ? 1 : Math.max(120, ms - gap * last); tweens = tweens.filter((t) => !t.hint); opening = false; api.hinted = null;
      fs.forEach((f, k) => { const rs = f.rooms.map((r) => ({ r, from: r.dim ?? 1 })); tween(each, (u) => { for (const { r, from } of rs) api.level(r.room.id, from + (to - from) * u); }, { hint: true, delay: k * gap, done: k === last ? ok : undefined }); });
    }),
    // while the build runs it owns the camera's distance, as a travel does: a drag takes the turn, wheel and pinch wait
    steer: (on) => { if (on) return (travel = { turn: true }); travel = null; view.az = ((view.az % 360) + 360) % 360; updateWalls(); invalidate(); },
    halt: () => { tweens = []; },
    // the night with nothing in it, as a still canvas to lie under this one while it fades
    backdrop: () => { const c = document.createElement('canvas'); c.width = Math.max(1, canvas.width >> 1); c.height = Math.max(1, canvas.height >> 1); stage.visible = false; api.liveOnce(); c.getContext('2d').drawImage(canvas, 0, 0, c.width, c.height); stage.visible = true; api.liveOnce(); return c; },
    hush: () => { cancelAnimationFrame(raf); raf = 0; }, // drop the frame that is waiting: a house out of view stops at once; invalidate() starts it again. Only the landing page calls it
    sleep: () => { rush(); cancelAnimationFrame(raf); raf = 0; drawing = false; tweens = []; opening = false; canvas.dataset.settled = ''; canvas.style.visibility = 'hidden'; if (labelLayer) labelLayer.style.display = 'none'; for (const t of targets) t.setSize(4, 4); renderer.setSize(4, 4, false); },
    wake: () => { drawing = castersMoved = true; canvas.style.visibility = ''; if (labelLayer) labelLayer.style.display = ''; window.__house = api; resize(); },
    destroy: () => { api.sleep(); watch?.disconnect(); renderer.dispose(); renderer.forceContextLoss(); canvas.remove(); labelLayer?.remove(); },
  });
  // Start: the backdrop at once, then every model, then every shader, then the first picture. Nothing pops in.
  let ready = false; stage.visible = false; // `ready`, `drawing` and `settleReady` open in that order: placed, first shaders built, all shaders built
  resize(); lightsLive(); applyCamera(); renderer.setRenderTarget(liveRT); renderer.render(scene, camera); show(0); castersMoved = true;
  api.start = async ({ open = false, wait = 200, room = '', asleep = false } = {}) => { // asleep: everything made and every shader built, nothing drawn until wake()
    await furnish(); stage.visible = true; ready = true; refit(); updateWalls(true); lightsLive(); applyCamera(); syncLamps(true);
    while (lampRoot.children.length > MAXL) lampRoot.remove(lampRoot.children[lampRoot.children.length - 1]); // the shader has room for this many; a file may ask for more
    performance.mark('house-models');
    // Two sets of shaders: the moving picture's, then the settle's (the lamps' shadows). Both are asked for at once, nothing is
    // drawn with one that is not finished (that blocks the page). The target matters: a shader for the screen is a different one.
    // The house shows as soon as the first set is in.
    renderer.setRenderTarget(liveRT); renderer.compile(scene, camera); const first = [...renderer.info.programs];
    key.visible = false; spot.visible = true; renderer.setRenderTarget(sampRT); renderer.compile(scene, camera); renderer.setRenderTarget(null); key.visible = true; spot.visible = false; const all = [...renderer.info.programs];
    await built(first); drawing = !asleep; castersMoved = true; performance.mark('house-ready'); api.shaders = built(all).then(() => { settleReady = true; performance.mark('house-shaders'); if (!raf && drawing) raf = requestAnimationFrame(frame); });
    const f0 = asleep ? '' : q.get('focus') || (room && 'room:' + room), name = f0.startsWith('room:') && f0.slice(5).toLowerCase(), hit = name && floors.flatMap((f) => f.rooms.map((r) => ({ f, r }))).find((o) => o.r.room.name.toLowerCase() === name || o.r.room.id.toLowerCase() === name), fl = f0.startsWith('floor:') && floors[Number(f0.slice(6))];
    if (fl) go({ level: 'floor', floor: fl.k, room: null }, 1); else if (hit) go({ level: 'room', floor: hit.f.k, room: hit.r.room.id }, 1); // ?focus=floor:0, ?focus=room:Living room
    if (q.has('az')) { view.az = Number(q.get('az')); if (travel) travel.turn = false; else refit(); updateWalls(true); } // ?az=130 shoots the house turned, at any level
    if (open && !fl && !hit) api.lightsOn(wait);
    watch = new ResizeObserver(() => { if (drawing) resize(); }); watch.observe(canvas); requestAnimationFrame(() => performance.mark('house-first')); invalidate();
  };
  return (window.__house = api);
}
