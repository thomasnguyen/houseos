// One picture of one piece for the catalog: the house's own night with a lamp you could point at (docs/design/05-arrange.md, 7).
// The 35 products are drawn ahead by tools/make-cards.mjs into web/cards/; in the page only a piece you already own is
// drawn, once. It has a small renderer of its own, so the house's never changes size or state.
import * as THREE from 'three';

// The lamp is paler than the house's (#ffb056) and there is a plain fill: under pure amber a slate sofa read as olive and a navy one as brown.
const KEY = '#ffe0bd', FILL = .55;
export const W = 408, H = 306; let R = null, out = null, dim = null;
export function draw(piece, { h = 1, type } = {}) {
  if (!R) { R = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); R.setSize(W * 2, H * 2, false); R.toneMapping = THREE.AgXToneMapping; R.toneMappingExposure = 1.45; R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap; out = document.createElement('canvas'); out.width = W; out.height = H; }
  const S = new THREE.Scene(); S.background = new THREE.Color('#0d0f18'); S.add(piece); piece.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(piece), c = box.getCenter(new THREE.Vector3()), s = box.getSize(new THREE.Vector3()), r = Math.max(.42, s.length() / 2);
  const floor = new THREE.Mesh(new THREE.CircleGeometry(60, 64).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#5a5048', roughness: .9, aoMap: (dim ??= (() => { const t = new THREE.DataTexture(new Uint8Array([70, 70, 70, 255]), 1, 1); t.needsUpdate = true; return t; })()) })); // the fill is for the piece: the floor takes little of it and stays night
  floor.position.set(c.x, box.min.y - .002, c.z); floor.receiveShadow = true; S.add(floor, new THREE.HemisphereLight('#4560c4', '#3a3340', .5), new THREE.HemisphereLight('#f2f1ee', '#8d8a86', FILL));
  const moon = new THREE.DirectionalLight('#9db8ff', .9); moon.position.set(c.x + 2.2, 3, c.z - 2.6); moon.target.position.copy(c); S.add(moon, moon.target);
  const lamp = new THREE.SpotLight(KEY, 40 * r * r, 0, .62, 1, 2); lamp.position.set(c.x - r * 1.1, box.max.y + r * 1.5, c.z + r * 1.3); lamp.target.position.set(c.x, box.min.y, c.z); lamp.castShadow = true; lamp.shadow.mapSize.set(2048, 2048); lamp.shadow.bias = -.0015; lamp.shadow.normalBias = .02; lamp.shadow.radius = 6; S.add(lamp, lamp.target);
  // fitted to the piece's own box, so a tall lamp and a flat rug fill the picture as well as a sofa does; a rug is seen from higher up
  const cam = new THREE.PerspectiveCamera(24, W / H, .1, 80), az = 32 * Math.PI / 180, el = (type === 'rug' ? 42 : 22) * Math.PI / 180, dir = new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)), v = new THREE.Vector3();
  const aim = (d) => { cam.position.copy(c).addScaledVector(dir, d); cam.lookAt(c); cam.updateMatrixWorld(); let x0 = 9, x1 = -9, y0 = 9, y1 = -9; for (const x of [box.min.x, box.max.x]) for (const y of [box.min.y, box.max.y]) for (const z of [box.min.z, box.max.z]) { v.set(x, y, z).project(cam); x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y); } return { x0, x1, y0, y1 }; };
  let lo = r, hi = r * 30, b; for (let k = 0; k < 30; k++) { const m = (lo + hi) / 2; b = aim(m); if (b.x1 - b.x0 < 1.6 && b.y1 - b.y0 < 1.5) hi = m; else lo = m; } b = aim(hi);
  cam.setViewOffset(W, H, (b.x0 + b.x1) / 4 * W, -(b.y0 + b.y1) / 4 * H - H * .01, W, H); R.render(S, cam); const x = out.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(R.domElement, 0, 0, W, H); S.remove(piece); floor.geometry.dispose(); floor.material.dispose(); lamp.shadow.map?.dispose();
  return out.toDataURL('image/jpeg', .84);
}
