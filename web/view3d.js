// Cutaway 3D view: walls are sliced at CUT metres so you can see in from every side.
// Orange pins mark new pieces, blue pins mark locked ones.
import { finish, tint } from './models/finish.js';
const FLOOR = { oak: ['#c99e6d', '#b98b5a'], walnut: ['#7b5238', '#6a4530'], ash: ['#ddcbb0', '#d0bc9d'], concrete: ['#b7b4b0', '#b2afab'], carpet: ['#bfb0ae', '#bbabaa'], tile: ['#e4ddcf', '#ddd5c5'] };
const CUT = 1.1, SLAB = .16, GROUND = -.75, CAP = '#f3ecdf';
export async function makeView(canvas, { onPick, onDrag, onDrop }) {
  const T = await import('three'), C = window.Core;
  const R = new T.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
  R.shadowMap.enabled = true; R.shadowMap.type = T.PCFSoftShadowMap; R.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  const cam = new T.PerspectiveCamera(17, 1, 1, 200), orb = { a: .72, p: .93, r: 9, x: 2, z: 2 }, sides = { now: null, before: null };
  let dirty = true, slider = null, selected = null, gltf = null; const models = new Map(), tints = new Map();
  const mat = (color, rough = .85, more) => new T.MeshStandardMaterial({ color, roughness: rough, ...more });
  const shade = (c, k) => { const q = new T.Color(c); return q.multiplyScalar(k); };
  const box = (g, w, h, d, x, y, z, m) => { const b = new T.Mesh(new T.BoxGeometry(Math.max(w, .005), Math.max(h, .005), Math.max(d, .005)), m); b.position.set(x, y, z); b.castShadow = b.receiveShadow = true; g.add(b); return b; };
  // Rounded cushion
  const soft = (g, w, h, d, x, y, z, m) => { const r = Math.min(w, h, d) * .24, s = new T.Shape(), a = w / 2 - r, b = h / 2 - r; s.moveTo(-a, -b); s.lineTo(a, -b); s.lineTo(a, b); s.lineTo(-a, b); const e = new T.ExtrudeGeometry(s, { depth: Math.max(d - 2 * r, .01), bevelSize: r, bevelThickness: r, bevelSegments: 3, curveSegments: 1 }); e.translate(0, 0, -(d - 2 * r) / 2); const k = new T.Mesh(e, m); k.position.set(x, y, z); k.castShadow = k.receiveShadow = true; g.add(k); };
  const cyl = (g, r1, r2, h, x, y, z, m, n = 20) => { const c = new T.Mesh(new T.CylinderGeometry(r1, r2, h, n), m); c.position.set(x, y, z); c.castShadow = c.receiveShadow = true; g.add(c); return c; };
  const legs = (g, w, d, h, t, m) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([a, b]) => box(g, t, h, t, a * (w / 2 - t), h / 2, b * (d / 2 - t), m));

  function piece(i) {
    const g = new T.Group(), { w, d, h } = i, m = mat(i.color), dk = mat(shade(i.color, .72)), wood = mat('#6e4a32'), metal = mat('#33353a', .4);
    const table = () => { box(g, w, .04, d, 0, h - .02, 0, m); legs(g, w, d, h - .04, .05, dk); };
    switch (i.type) {
      case 'sofa': case 'armchair': { const arm = Math.min(.18, w * .16), back = Math.min(.24, d * .27), sh = Math.min(.42, h * .55), n = i.type === 'sofa' ? (w > 1.9 ? 3 : 2) : 1, cw = (w - 2 * arm) / n; box(g, w * .94, .1, d * .86, 0, .05, 0, wood); soft(g, w, sh - .12, d, 0, .08 + (sh - .12) / 2, 0, dk); soft(g, w, h - .12, back, 0, .12 + (h - .12) / 2, -d / 2 + back / 2, m); [-1, 1].forEach(s => soft(g, arm, sh + .06, d, s * (w - arm) / 2, .1 + (sh + .06) / 2, 0, m)); for (let k = 0; k < n; k++) { const x = -w / 2 + arm + cw * (k + .5); soft(g, cw - .02, .16, d - back, x, sh, back / 2, m); } break; }
      case 'chair': { const s = Math.min(.46, h * .56); soft(g, w, .06, d, 0, s, 0, m); legs(g, w, d, s - .03, .035, dk); soft(g, w, h - s - .06, .05, 0, (h + s) / 2 + .03, -d / 2 + .03, m); break; }
      case 'coffee table': case 'dining table': table(); break;
      case 'nightstand': cyl(g, w / 2, w / 2, .04, 0, h - .02, 0, m, 32); cyl(g, .03, .03, h - .04, 0, h / 2, 0, dk); cyl(g, w * .32, w * .34, .03, 0, .015, 0, dk, 32); break;
      case 'desk': table(); box(g, w * .3, .14, d * .85, w * .3, h - .12, 0, dk); box(g, .34, .22, .015, -w * .1, h + .13, -d * .1, metal); box(g, .34, .012, .22, -w * .1, h + .008, d * .1, metal); break;
      case 'shelf': { const n = Math.max(3, Math.round(h / .38)); [-1, 1].forEach(s => box(g, .03, h, d, s * (w - .03) / 2, h / 2, 0, m)); box(g, w, h, .012, 0, h / 2, -d / 2 + .006, dk); const bk = ['#8a3f52', '#d8a23a', '#4d6c94', '#e9e0d2', '#5b7a5f', '#a4552f']; for (let k = 0; k <= n; k++) { const y = .02 + k * (h - .04) / n; box(g, w - .04, .025, d, 0, y, 0, m); if (k < n) { let x = -w / 2 + .06, q = k * 3; while (x < w / 2 - .12 - (k % 2) * w * .3) { const bw = .025 + (q * 7 % 4) * .008, bh = (h / n) * (.55 + (q * 5 % 4) * .08); box(g, bw, bh, d * .62, x, y + .012 + bh / 2, 0, mat(bk[q % 6])); x += bw + .004; q++; } } } break; }
      case 'sideboard': { box(g, w, h - .1, d, 0, .1 + (h - .1) / 2, 0, m); legs(g, w * .94, d * .9, .1, .035, metal); const n = Math.max(2, Math.round(w / .5)); for (let k = 0; k < n; k++) box(g, w / n - .015, h - .14, .012, -w / 2 + w / n * (k + .5), .1 + (h - .1) / 2, d / 2 + .004, dk); break; }
      case 'bed': { const mh = Math.min(.55, h * .6); box(g, w, .22, d, 0, .17, 0, dk); soft(g, w * .97, mh - .22, d * .96, 0, .24 + (mh - .22) / 2, d * .015, mat('#f3eee8')); soft(g, w, .1, d * .62, 0, mh + .03, d * .18, m); soft(g, w, h - .05, .09, 0, h / 2, -d / 2 + .05, m); [-1, 1].forEach(s => soft(g, w * .4, .13, .4, s * w * .23, mh + .09, -d / 2 + .34, mat('#fffaf4'))); break; }
      case 'lamp': cyl(g, .13, .14, .03, 0, .015, 0, metal); cyl(g, .012, .012, h - .2, 0, h / 2 - .05, 0, metal); cyl(g, w * .32, w * .48, .28, 0, h - .14, 0, mat('#ffe9c4', .9, { emissive: '#ffcf87', emissiveIntensity: .75 }), 28); break;
      case 'rug': { const b = box(g, w, .012, d, 0, .008, 0, m); b.castShadow = false; const c = box(g, w * .9, .004, d * .86, 0, .015, 0, mat(shade(i.color, 1.14))); c.castShadow = false; break; }
      case 'tv': box(g, w, h, .04, 0, h / 2, 0, metal); box(g, w * .97, h * .95, .006, 0, h / 2, .022, mat('#141a26', .18)); break;
      case 'plant': { cyl(g, w * .3, w * .22, h * .24, 0, h * .12, 0, mat('#c77b58')); cyl(g, .015, .02, h * .45, 0, h * .42, 0, wood); for (let k = 0; k < 16; k++) { const a = k * 2.4, y = h * (.42 + (k / 16) * .5), r = w * .36 * (1.1 - k / 22), l = new T.Mesh(new T.SphereGeometry(w * .19, 8, 6), k % 3 ? m : dk); l.scale.set(1, .38, .62); l.position.set(Math.cos(a) * r, y, Math.sin(a) * r); l.rotation.set(0, -a, .5); l.castShadow = true; g.add(l); } break; }
      default: if (i.name === 'Stairs') { const n = 12, t = Math.min(h, 2.2), wd = mat('#c9a176'); for (let k = 0; k < n; k++) box(g, w / n, t * (k + 1) / n, d, -w / 2 + w / n * (k + .5), t * (k + 1) / n / 2, 0, k % 2 ? wd : mat('#d3ad83')); if (d > w) { g.clear(); for (let k = 0; k < n; k++) box(g, w, t * (k + 1) / n, d / n, 0, t * (k + 1) / n / 2, -d / 2 + d / n * (k + .5), k % 2 ? wd : mat('#d3ad83')); } break; }
        if (i.name === 'Bathtub') { const e = .07; box(g, w, h * .3, d, 0, h * .15, 0, m); [-1, 1].forEach(q => { box(g, w, h, e, 0, h / 2, q * (d - e) / 2, m); box(g, e, h, d, q * (w - e) / 2, h / 2, 0, m); }); break; }
        if (i.name === 'Toilet') { box(g, w, h, d * .28, 0, h / 2, -d * .36, m); const b = cyl(g, w * .48, w * .32, h * .55, 0, h * .275, d * .1, m, 24); b.scale.z = 1.35; break; }
        if (i.name === 'Sink') { box(g, w, h - .04, d, 0, (h - .04) / 2, 0, m); box(g, w + .02, .04, d + .02, 0, h - .02, 0, mat('#f7f5f0', .3)); box(g, Math.min(w * .6, .5), .01, d * .55, 0, h + .003, 0, mat('#b9cbd1', .2)); cyl(g, .014, .014, .2, 0, h + .1, -d * .36, metal); break; }
        box(g, w, h, d, 0, h / 2, 0, m); box(g, w * .9, h * .9, .01, 0, h / 2, d / 2, dk);
    }
    return g;
  }
  function pin(color, h) {
    const g = new T.Group(), c = document.createElement('canvas'), x = c.getContext('2d'); c.width = c.height = 128; x.beginPath(); x.arc(64, 64, 60, 0, 7); x.fillStyle = '#fbf6ec'; x.fill(); x.beginPath(); x.arc(64, 64, 50, 0, 7); x.fillStyle = color; x.fill();
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; const y = Math.max(h + .45, .95), k = new T.Sprite(new T.SpriteMaterial({ map: t })); k.scale.set(.27, .27, 1); k.position.y = y; g.add(k);
    const m = new T.Mesh(new T.CylinderGeometry(.011, .011, y - h - .1, 8), new T.MeshBasicMaterial({ color })); m.position.y = (y + h - .1) / 2; g.add(m); return g;
  }
  // A scan only gives a box, so a piece you already own borrows the closest catalog shape, in its own colour.
  const TINT = new Set(['sofa', 'armchair', 'chair', 'coffee table', 'dining table', 'nightstand', 'desk', 'shelf', 'sideboard', 'bed']);
  function lookalike(i, catalog) {
    let best = null; catalog.forEach(c => { if (!c.model || c.type !== i.type) return; const r = [i.w / c.w, i.type === 'tv' ? 1 : i.d / c.d, i.type === 'rug' ? 1 : i.h / c.h].map(v => Math.abs(Math.log(v))), s = r[0] + r[1] + r[2] / 2; if (Math.max(...r) < .5 && (!best || s < best.s)) best = { s, model: c.model }; });
    return best && best.model;
  }
  const load = url => { if (!models.has(url)) { gltf = gltf || import('/vendor/three/examples/jsm/loaders/GLTFLoader.js').then(m => new m.GLTFLoader()); const e = { done: null }; e.wait = gltf.then(l => l.loadAsync(url)).then(g => finish(T, g.scene)).then(o => (e.done = o)); models.set(url, e); } return models.get(url); };
  // Puts the GLB in, scaled to the listed size. The simple built-in shape stays only if the model can't load.
  function swapModel(i, holder, url, colour) {
    const e = load(url), put = root => {
      const key = url + colour, o = colour ? (tints.get(key) || tints.set(key, tint(root, colour)).get(key)).clone(true) : root.clone(true), b = new T.Box3().setFromObject(o), s = b.getSize(new T.Vector3()), c = b.getCenter(new T.Vector3()), k = new T.Group();
      o.position.set(-c.x, -b.min.y, -c.z); k.add(o); k.scale.set(i.w / (s.x || 1), i.h / (s.y || 1), i.d / (s.z || 1));
      holder.remove(holder.userData.body); free(holder.userData.body); holder.userData.body = k; holder.add(k); dirty = true;
    };
    if (e.done) return put(e.done);
    holder.userData.body.visible = false;
    e.wait.then(put).catch(() => { holder.userData.body.visible = true; dirty = true; console.warn('Model not loaded, using the built-in shape:', url); });
  }
  function floorTex(kind) {
    const c = document.createElement('canvas'), x = c.getContext('2d'), [a, b] = FLOOR[kind] || FLOOR.oak; c.width = c.height = 512; x.fillStyle = a; x.fillRect(0, 0, 512, 512);
    if (kind === 'concrete' || kind === 'carpet') { for (let i = 0; i < 5000; i++) { x.fillStyle = i % 2 ? a : b; x.fillRect((i * 97) % 512, (i * 57 + (i >> 3)) % 512, 3, 3); } }
    else if (kind === 'tile') { for (let i = 0; i < 16; i++) { x.fillStyle = (i + (i >> 2)) % 2 ? a : b; x.fillRect(i % 4 * 128 + 2, (i >> 2) * 128 + 2, 124, 124); } x.globalAlpha = .5; x.strokeStyle = '#a89f8f'; x.lineWidth = 2; for (let i = 0; i <= 4; i++) { x.strokeRect(i * 128, -5, 0, 530); x.strokeRect(-5, i * 128, 530, 0); } }
    else for (let r = 0; r < 8; r++) { let p = (r * 173) % 300 - 300; while (p < 512) { x.globalAlpha = .25 + ((r * 7 + p) & 3) * .2; x.fillStyle = b; x.fillRect(p, r * 64, 298, 63); x.globalAlpha = .35; x.fillStyle = '#3a2417'; x.fillRect(p + 298, r * 64, 1.5, 64); p += 300; } x.globalAlpha = .35; x.fillRect(0, r * 64 + 63, 512, 1.2); }
    const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(.7, .7); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t;
  }
  function build(room, catalog) {
    const s = new T.Scene(), es = C.edges(room.poly), H = room.height; s.userData = { items: new Map() };
    s.add(new T.HemisphereLight('#ffffff', '#dcd2c4', 2.15));
    const cx = room.poly.reduce((a, p) => a + p[0], 0) / room.poly.length, cz = room.poly.reduce((a, p) => a + p[1], 0) / room.poly.length;
    const sun = new T.DirectionalLight('#fff3e2', 1.9); sun.position.set(cx - 7, 9, cz + 4.5); sun.target.position.set(cx, 0, cz); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, far: 30 }); sun.shadow.bias = -.0005; sun.shadow.normalBias = .045; sun.shadow.radius = 4; s.add(sun, sun.target);
    const gr = new T.Mesh(new T.PlaneGeometry(80, 80).rotateX(-Math.PI / 2), new T.ShadowMaterial({ color: '#4a3a28', opacity: .2 })); gr.position.set(cx, GROUND, cz); gr.receiveShadow = true; s.add(gr);
    const shp = new T.Shape(room.poly.map(p => new T.Vector2(p[0], p[1]))), fg = new T.ShapeGeometry(shp); fg.rotateX(Math.PI / 2);
    const fl = new T.Mesh(fg, mat('#fff', .75, { map: floorTex(room.floor), side: T.DoubleSide })); fl.receiveShadow = true; s.add(fl);
    // Floor slab, a wall's thickness wider than the room.
    const out = room.poly.map((q, k) => { const e = es[k], f = es[(k + es.length - 1) % es.length], j = 1 + e.n[0] * f.n[0] + e.n[1] * f.n[1]; return new T.Vector2(q[0] - (e.n[0] + f.n[0]) * .11 / Math.max(j, .3), q[1] - (e.n[1] + f.n[1]) * .11 / Math.max(j, .3)); });
    const sg = new T.ExtrudeGeometry(new T.Shape(out), { depth: SLAB, bevelEnabled: false }).rotateX(Math.PI / 2), slab = new T.Mesh(sg, mat('#d9c9b2')); slab.position.y = -.004; slab.castShadow = slab.receiveShadow = true; s.add(slab);
    const wm = mat(room.wall, .95), trim = mat('#f7f1e6', .7), cap = mat(CAP, .8), cut = Math.min(CUT, H), glass = new T.MeshStandardMaterial({ color: '#cfe8f2', transparent: true, opacity: .45, roughness: .1 }), th = .09;
    const cornerOut = k => { const a = es[k], b = es[(k + 1) % es.length]; return a.u[0] * b.u[1] - a.u[1] * b.u[0] > 0; };
    es.forEach(e => {
      const g = new T.Group(); g.position.set(e.a[0], 0, e.a[1]); g.rotation.y = -Math.atan2(e.u[1], e.u[0]); s.add(g); 
      // Local x runs along the wall, local +z points into the room.
      const put = (x0, x1, y0, y1, m, z = -th / 2, d = th) => { y1 = Math.min(y1, cut + .03); if (x1 - x0 > .004 && y1 - y0 > .004) return box(g, x1 - x0, y1 - y0, d, (x0 + x1) / 2, (y0 + y1) / 2, z, m); };
      const solid = (x0, x1, y0, y1) => { put(x0, x1, y0, y1, wm); if (y1 >= cut) put(x0 - (x0 < .001 ? th : 0), x1 + (x1 > e.len - .001 ? th : 0), cut, cut + .03, cap, -th / 2, th + .035); };
      let x = 0; const ops = room.openings.filter(o => o.edge === e.i).sort((a, b) => a.start - b.start);
      ops.forEach(o => {
        const a = Math.max(x, o.start), b = o.start + o.width, top = o.y + o.h; if (b <= a) return;
        solid(x, a, 0, cut); solid(a, b, 0, Math.min(o.y, cut)); if (top < cut) solid(a, b, top, cut);
        const f = .05; if (o.type !== 'opening') { put(a, a + f, o.y, top, trim, -.045, .13); put(b - f, b, o.y, top, trim, -.045, .13); }
        if (o.type === 'window' && o.y < cut) { put(a, b, o.y, o.y + .035, trim, -.03, .17); put((a + b) / 2 - .015, (a + b) / 2 + .015, o.y, top, trim, -.045, .04); const w = put(a + f, b - f, o.y + .03, top, glass, -.045, .02); if (w) w.castShadow = false; }
        if (o.type === 'door') { const h = new T.Group(), L = b - a - 2 * f; h.position.set(a + f, 0, .01); h.rotation.y = -.95; g.add(h); box(h, L, cut - .02, .04, L / 2, cut / 2, 0, mat('#efe6d8', .7)); box(h, L, .03, .055, L / 2, cut, 0, cap); const k = new T.Mesh(new T.SphereGeometry(.035, 10, 8), mat('#8a5a2a', .35)); k.position.set(L - .09, .95, .04); h.add(k); }
        x = b;
      });
      solid(x, e.len, 0, cut); let q = 0; ops.filter(o => o.y < .1).forEach(o => { put(q, o.start, 0, .1, trim, .008, .016); q = o.start + o.width; }); put(q, e.len, 0, .1, trim, .008, .016);
      if (cornerOut((e.i + es.length - 1) % es.length)) put(-th, 0, 0, cut, wm); if (cornerOut(e.i)) put(e.len, e.len + th, 0, cut, wm);
    });
    room.items.forEach(i => {
      const g = new T.Group(), c = i.sku && catalog.find(k => k.sku === i.sku); g.userData.body = piece(i); g.add(g.userData.body); g.userData.id = i.id; if (i.sku || (i.locked && i.type !== 'fixture')) g.add(pin(i.sku ? '#b5622a' : '#2f6597', i.h)); s.add(g); s.userData.items.set(i.id, g);
      const own = !i.sku && lookalike(i, catalog); if (c && c.model) swapModel(i, g, c.model); else if (own) swapModel(i, g, own, TINT.has(i.type) && i.color);
    });
    place(s, room); return s;
  }
  function place(s, room) {
    room.items.forEach(i => { const g = s.userData.items.get(i.id); if (!g) return; let y = 0;
      if (i.type === 'tv') { const u = room.items.find(o => (o.type === 'sideboard' || o.type === 'shelf') && C.overlap(C.corners(i), C.corners(o)) > .02); y = u ? u.h + .01 : .55; }
      g.position.set(i.x, y, i.z); g.rotation.y = i.rot; });
  }
  const free = s => s && s.traverse(o => { if (o.userData.shared) return; if (o.geometry) o.geometry.dispose(); if (o.material) { if (o.material.map) o.material.map.dispose(); o.material.dispose(); } });
  const ring = new T.Mesh(new T.BufferGeometry(), new T.MeshBasicMaterial({ color: '#2f6597', transparent: true, opacity: .9, depthTest: false })); ring.renderOrder = 5;
  function mark(room) {
    ring.removeFromParent(); const i = selected && room.items.find(x => x.id === selected); if (!i || !sides.now) return;
    const a = i.w / 2 + .05, b = i.d / 2 + .05, t = .03, s = new T.Shape([[-a, -b], [a, -b], [a, b], [-a, b]].map(p => new T.Vector2(...p))), o = new T.Path([[-a + t, -b + t], [-a + t, b - t], [a - t, b - t], [a - t, -b + t]].map(p => new T.Vector2(...p))); s.holes.push(o);
    ring.geometry.dispose(); ring.geometry = new T.ShapeGeometry(s).rotateX(-Math.PI / 2); ring.position.set(i.x, .025, i.z); ring.rotation.y = i.rot; sides.now.add(ring);
  }
  function aim() {
    const sp = Math.sin(orb.p); cam.position.set(orb.x + orb.r * sp * Math.sin(orb.a), .2 + orb.r * Math.cos(orb.p), orb.z + orb.r * sp * Math.cos(orb.a)); cam.lookAt(orb.x, .2, orb.z); cam.updateMatrixWorld();
  }
  function frame() {
    const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return; dirty = false;
    const sz = R.getSize(new T.Vector2()); if (sz.x !== w || sz.y !== h) R.setSize(w, h, false);
    cam.aspect = w / h; cam.updateProjectionMatrix(); aim();
    const draw = s => R.render(s, cam);
    R.setScissorTest(false); R.clear(); R.setViewport(0, 0, w, h);
    if (slider != null && sides.before) { const x = Math.round(w * slider); R.setScissorTest(true); if (x > 0) { R.setScissor(0, 0, x, h); draw(sides.before); } if (x < w) { R.setScissor(x, 0, w - x, h); draw(sides.now); } }
    else if (sides.now) draw(sides.now);
  }
  (function loop() { requestAnimationFrame(loop); if (dirty) frame(); })();
  new ResizeObserver(() => { fit(false); dirty = true; }).observe(canvas);
  let box0 = null;
  function fit(reset = true) { if (!box0) return; const asp = (canvas.clientWidth || 1) / (canvas.clientHeight || 1); orb.r = box0.size * Math.max(3.1, 3.75 / Math.max(asp, .35)); orb.x = box0.x; orb.z = box0.z; if (reset) { orb.a = .72; orb.p = .93; } }
  // Pointer: drag a piece to move it, drag empty space to orbit, pinch or scroll to zoom.
  const ptr = new Map(), ray = new T.Raycaster(), floor = new T.Plane(new T.Vector3(0, 1, 0), 0); let act = null, pinch = 0, live = null;
  const aimRay = e => { const b = canvas.getBoundingClientRect(); ray.setFromCamera(new T.Vector2((e.clientX - b.left) / b.width * 2 - 1, 1 - (e.clientY - b.top) / b.height * 2), cam); };
  const ground = e => { aimRay(e); const v = new T.Vector3(); return ray.ray.intersectPlane(floor, v) && v; };
  canvas.addEventListener('pointerdown', e => {
    canvas.setPointerCapture(e.pointerId); ptr.set(e.pointerId, [e.clientX, e.clientY]);
    if (ptr.size === 2) { const [a, b] = [...ptr.values()]; pinch = Math.hypot(a[0] - b[0], a[1] - b[1]); if (act && act.id && act.moved) onDrop(); act = null; return; }
    aimRay(e); const hit = sides.now && slider == null && ray.intersectObjects([...sides.now.userData.items.values()], true)[0]; let o = hit && hit.object; while (o && !o.userData.id) o = o.parent;
    const g = ground(e), it = o && live.items.find(i => i.id === o.userData.id); act = { id: it && it.id, moved: false, x: e.clientX, y: e.clientY, off: it && g ? [it.x - g.x, it.z - g.z] : [0, 0] };
  });
  canvas.addEventListener('pointermove', e => {
    const p = ptr.get(e.pointerId); if (!p) return; const dx = e.clientX - p[0], dy = e.clientY - p[1]; ptr.set(e.pointerId, [e.clientX, e.clientY]);
    if (ptr.size === 2) { const [a, b] = [...ptr.values()], n = Math.hypot(a[0] - b[0], a[1] - b[1]); orb.r = Math.min(60, Math.max(6, orb.r * pinch / (n || 1))); pinch = n; dirty = true; return; }
    if (!act) return; if (!act.moved && Math.hypot(e.clientX - act.x, e.clientY - act.y) < 5) return; act.moved = true;
    if (act.id && act.id === selected) { const g = ground(e); if (g) onDrag(act.id, g.x + act.off[0], g.z + act.off[1]); }
    else { orb.a -= dx * .008; orb.p = Math.min(1.45, Math.max(.12, orb.p - dy * .006)); dirty = true; }
  });
  const up = e => { if (!ptr.delete(e.pointerId) || !act) return; if (!act.moved && e.type === 'pointerup') onPick(act.id || null); else if (act.moved && act.id === selected && act.id) onDrop(); act = null; };
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('wheel', e => { e.preventDefault(); orb.r = Math.min(60, Math.max(6, orb.r * (1 + e.deltaY * .001))); dirty = true; }, { passive: false });
  return {
    set(room, catalog, refit) { ring.removeFromParent(); free(sides.now); sides.now = build(room, catalog); live = room; const x = room.poly.map(p => p[0]), z = room.poly.map(p => p[1]); box0 = { x: (Math.min(...x) + Math.max(...x)) / 2, z: (Math.min(...z) + Math.max(...z)) / 2, size: Math.hypot(Math.max(...x) - Math.min(...x), Math.max(...z) - Math.min(...z)) }; if (refit) fit(); mark(room); dirty = true; },
    before(room, catalog) { free(sides.before); sides.before = room ? build(room, catalog) : null; dirty = true; },
    move(room) { live = room; if (sides.now) place(sides.now, room); mark(room); dirty = true; },
    select(id, room) { selected = id; mark(room); dirty = true; }, slide(v) { slider = v; dirty = true; }, redraw() { dirty = true; },
  };
}
