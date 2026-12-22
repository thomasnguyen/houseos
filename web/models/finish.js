// Dresses a loaded catalog model. The GLBs carry shape, plain colours and a finish name per material;
// the surface detail lives here, once, so a new look only has to change this file.
// Model UVs are metres / 4, so repeat = 4 / the texture's real size.
const DIR = new URL('./tex/', import.meta.url).href;
const FINISH = {
  wood: { map: 'oak.jpg', size: 1.83 }, walnut: { map: 'walnut.jpg', size: 1.8 },
  weave: { normal: 'weave.jpg', size: .27, depth: .9 }, boucle: { normal: 'boucle.jpg', size: .36, depth: 1.5 },
};
const GRAIN = 1.62; // the grain maps average this much below white, so colours are lifted to match
const cache = new Map();
function texture(T, file, size, colour) {
  if (!cache.has(file)) { const t = new T.TextureLoader().loadAsync(DIR + file).then(t => { t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.setScalar(4 / size); t.anisotropy = 8; if (colour) t.colorSpace = T.SRGBColorSpace; return t; }); cache.set(file, t); t.catch(() => cache.delete(file)); }
  return cache.get(file);
}
// Marks everything as shared: clones reuse it, so never dispose it with a scene.
export async function finish(T, root) {
  const mats = new Set(), jobs = []; root.traverse(o => { if (o.isMesh) { o.userData.shared = true; const m = o.material; o.castShadow = !m.transparent; o.receiveShadow = true; mats.add(m); } });
  mats.forEach(m => { m.userData.shared = true; const f = FINISH[m.userData.finish]; if (!f) return;
    if (f.map) jobs.push(texture(T, f.map, f.size, true).then(t => { m.map = t; m.color.multiplyScalar(GRAIN); }));
    if (f.normal) jobs.push(texture(T, f.normal, f.size).then(t => { m.normalMap = t; m.normalScale.setScalar(f.depth); })); });
  await Promise.all(jobs); return root;
}
// The same model in another main colour. Geometry and textures stay shared.
export function tint(root, colour) {
  const o = root.clone(true), made = new Map();
  o.traverse(n => { const m = n.isMesh && n.material; if (!m || !m.userData.main) return; if (!made.has(m)) { const c = m.clone(); c.color.set(colour); if (c.map) c.color.multiplyScalar(GRAIN); made.set(m, c); } n.material = made.get(m); });
  return o;
}
