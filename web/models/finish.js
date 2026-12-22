// Dresses a loaded catalog model. The GLBs carry shape, plain colours and a finish name per material;
// the surface detail lives here, once, so a new look only has to change this file.
// Model UVs are metres / 4, so repeat = 4 / the texture's real size.
const DIR = new URL('./tex/', import.meta.url).href;
const LIFT = { nubs: 1.41, flat: 1.73, hide: 1.58 }; // printed by tools/make-textures.mjs
const FINISH = {
  wood: { map: 'oak.jpg', size: 1.83 }, walnut: { map: 'walnut.jpg', size: 1.8 },
  ash: { map: 'ash.jpg', size: 1.83, lift: 1.5 },
  weave: { normal: 'weave.jpg', size: .27, depth: .9 },
  boucle: { map: 'nubs.jpg', normal: 'nubs-n.jpg', size: .22, depth: 1.1, lift: LIFT.nubs }, pile: { map: 'nubs.jpg', normal: 'nubs-n.jpg', size: .15, depth: .7, lift: LIFT.nubs },
  flatweave: { map: 'flat.jpg', normal: 'flat-n.jpg', size: .3, depth: 1, lift: LIFT.flat }, leather: { map: 'hide.jpg', normal: 'hide-n.jpg', size: .5, depth: .35, lift: LIFT.hide },
};
const GRAIN = 1.62; // the wood maps average this much below white, so colours are lifted to match; others say their own lift
// Thin bevels sparkle at room distance: on a triangle's edge the smoothed sample can fall outside it and read a normal or
// shade that isn't there. `centroid` keeps the reading inside the triangle.
const steady = (T, m) => { m.onBeforeCompile = s => ['color_pars', 'normal_pars'].forEach(n => ['vertex', 'fragment'].forEach(k => { s[k + 'Shader'] = s[k + 'Shader'].replace(`#include <${n}_${k}>`, T.ShaderChunk[`${n}_${k}`].replaceAll('varying ', 'centroid varying ')); })); return m; };
const cache = new Map();
function texture(T, file, size, colour) {
  const key = file + size; if (!cache.has(key)) { const t = new T.TextureLoader().loadAsync(DIR + file).then(t => { t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.setScalar(4 / size); t.anisotropy = 8; if (colour) t.colorSpace = T.SRGBColorSpace; return t; }); cache.set(key, t); t.catch(() => cache.delete(key)); }
  return cache.get(key);
}
// Marks everything as shared: clones reuse it, so never dispose it with a scene.
export async function finish(T, root) {
  const mats = new Set(), jobs = []; root.traverse(o => { if (o.isMesh) { o.userData.shared = true; const m = o.material; o.castShadow = !m.transparent; o.receiveShadow = true; mats.add(m); } });
  mats.forEach(m => { m.userData.shared = true; steady(T, m); const f = FINISH[m.userData.finish]; if (!f) return;
    if (f.map) jobs.push(texture(T, f.map, f.size, true).then(t => { m.map = t; m.userData.lift = f.lift || GRAIN; m.color.multiplyScalar(m.userData.lift); }));
    if (f.normal) jobs.push(texture(T, f.normal, f.size).then(t => { m.normalMap = t; m.normalScale.setScalar(f.depth); })); });
  await Promise.all(jobs); return root;
}
// The same model in another main colour. Geometry and textures stay shared.
export function tint(root, colour) {
  const o = root.clone(true), made = new Map();
  o.traverse(n => { const m = n.isMesh && n.material; if (!m || !m.userData.main) return; if (!made.has(m)) { const c = m.clone(); c.onBeforeCompile = m.onBeforeCompile; c.color.set(colour); c.color.multiplyScalar(c.userData.lift || 1); made.set(m, c); } n.material = made.get(m); });
  return o;
}
