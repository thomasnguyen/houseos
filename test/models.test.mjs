// Every catalog model and fixture shape exists, opens, sits on the floor facing front, and is the size its list says. No network.
// Also: nothing in the sample house is left as a plain block, and fixtures never turn into products.
import assert from 'node:assert'
import { spawn } from 'node:child_process'
import { createRequire } from 'node:module'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { createServer } from 'node:net'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { Box3, Vector3 } from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
const ROOT = resolve(fileURLToPath(import.meta.url), '../..'), WEB = join(ROOT, 'web'), read = (f) => readFileSync(join(ROOT, f), 'utf8')
// a browser module in a folder without "type": "module", so hand node the text
const { STRETCH, fixtureKind, shapeFor } = await import('data:text/javascript,' + encodeURIComponent(read('web/models/fixtures.js')))
const { items } = JSON.parse(read('web/catalog.json')), sources = read('web/models/SOURCES.md'), LIMIT = .05, count = {}
const BACKED = { sofa: .85, armchair: .85, chair: .85, bed: .85 } // pieces with a back: above this share of the height, everything is behind the middle
assert(items.length >= 25 && items.length <= 35, `${items.length} pieces`)
assert.equal(new Set(items.map((i) => i.sku)).size, items.length, 'skus repeat')
const loader = new GLTFLoader(), wrong = []
const open = async (model) => { const b = readFileSync(join(WEB, model)), { scene } = await loader.parseAsync(b.buffer.slice(b.byteOffset, b.byteOffset + b.length), ''); scene.updateMatrixWorld(true); return scene }
// lowest point of everything made of one material
const lowest = (scene, name) => { let y = 9; const v = new Vector3(); scene.traverse((o) => { if (!o.isMesh || o.material.name !== name) return; const p = o.geometry.attributes.position; for (let k = 0; k < p.count; k++) y = Math.min(y, v.fromBufferAttribute(p, k).applyMatrix4(o.matrixWorld).y) }); return y }
const hem = (scene, id) => {
  const y = lowest(scene, 'duvet'); if (y < .05 || y > .08) wrong.push(`${id} duvet stops ${y.toFixed(3)} m above the floor`)
  // round each foot corner too, in 10 degree steps: no pinched ear reaching down, no notch
  const at = [], v = new Vector3(); scene.traverse((o) => { if (!o.isMesh || o.material.name !== 'duvet') return; const p = o.geometry.attributes.position; for (let k = 0; k < p.count; k++) at.push(v.fromBufferAttribute(p, k).applyMatrix4(o.matrixWorld).toArray()) })
  const X = Math.max(...at.map((p) => p[0])) - .3, Z = Math.max(...at.map((p) => p[2])) - .3
  for (const side of [-1, 1]) { const low = Array(9).fill(9); for (const [x, y, z] of at) { const a = side * x - X, b = z - Z; if (a > 0 && b > 0) { const k = Math.min(8, Math.floor(Math.atan2(b, a) / Math.PI * 18)); low[k] = Math.min(low[k], y) } }
    low.forEach((y, k) => { if (y < .05 || y > .08) wrong.push(`${id} duvet stops ${y.toFixed(3)} m up at its ${side < 0 ? 'left' : 'right'} foot corner, ${k * 10} degrees`) }) }
}
for (const i of items) {
  count[i.type] = (count[i.type] || 0) + 1
  assert.match(i.model || '', /^models\/[\w-]+\.glb$/, `${i.sku} has no model`); assert(existsSync(join(WEB, i.model)), `${i.model} is missing`); assert(sources.includes(i.model.slice(7)), `${i.model} is not in SOURCES.md`)
  const scene = await open(i.model)
  const box = new Box3().setFromObject(scene, true), s = box.getSize(new Vector3()), c = box.getCenter(new Vector3())
  for (const [k, v] of [['w', s.x], ['h', s.y], ['d', s.z]]) if (Math.abs(v - i[k]) > Math.max(LIMIT * i[k], .001)) wrong.push(`${i.sku} ${k} is ${v.toFixed(3)}, catalog says ${i[k]}`)
  if (Math.abs(box.min.y) > .005) wrong.push(`${i.sku} is ${box.min.y.toFixed(3)} m off the floor`); if (Math.hypot(c.x, c.z) > .01) wrong.push(`${i.sku} is off centre`)
  if (i.type === 'lamp' || i.type === 'tv') { // the part that lights the room is its own mesh, where the catalog says
    const g = scene.getObjectByName('glow'); assert(g && g.isMesh && i.light && i.light.mesh === 'glow', `${i.sku} has no glow mesh`); assert.equal(g.material.userData.light, i.light.kind); const at = new Box3().setFromObject(g, true).getCenter(new Vector3()); if (at.distanceTo(new Vector3(...i.light.at)) > .01) wrong.push(`${i.sku} light is not where its glow is`) }
  if (i.type === 'rug' && (i.h < .012 || i.h > .02)) wrong.push(`${i.sku} is ${i.h} m thick`); if (i.type === 'bed') hem(scene, i.sku)
  if (BACKED[i.type]) { let z = 0, n = 0; const v = new Vector3(); scene.traverse((o) => { if (!o.isMesh) return; const p = o.geometry.attributes.position; for (let k = 0; k < p.count; k++) { v.fromBufferAttribute(p, k).applyMatrix4(o.matrixWorld); if (v.y > i.h * BACKED[i.type]) { z += v.z; n++ } } }); if (z / n > -.02) wrong.push(`${i.sku} doesn't face front`) }
}
// ---------- fixtures and borrowed shapes ----------
const shapes = JSON.parse(read('web/models/fixtures.json')), all = [...shapes.fixtures, ...shapes.borrowed]
const KINDS = ['fridge', 'stove', 'oven', 'dishwasher', 'kitchen-sink', 'counter', 'washer', 'toilet', 'bathtub', 'vanity', 'vanity-wide', 'basin', 'fireplace', 'stairs', 'stairs-top']
assert.deepEqual(shapes.fixtures.map((f) => f.kind).sort(), [...KINDS].sort()); assert.deepEqual(shapes.borrowed.map((f) => f.type).sort(), ['bed', 'shelf', 'sideboard'])
for (const f of all) {
  assert.equal(f.model, `models/fixtures/${f.kind}.glb`); assert(existsSync(join(WEB, f.model)), `${f.model} is missing`); assert(sources.includes('fixtures/' + f.kind + '.glb'), `${f.kind} is not in SOURCES.md`)
  assert(!('price' in f) && !('sku' in f), `${f.kind} looks like a product`); assert(!items.some((i) => i.model === f.model || i.sku === f.kind), `${f.kind} is in the catalog`)
  const scene = await open(f.model), box = new Box3().setFromObject(scene, true), s = box.getSize(new Vector3()), c = box.getCenter(new Vector3())
  for (const [k, v] of [['w', s.x], ['top', s.y], ['d', s.z]]) if (Math.abs(v - f[k]) > .01) wrong.push(`${f.kind} ${k} is ${v.toFixed(3)}, its list says ${f[k]}`)
  if (f.h > f.top) wrong.push(`${f.kind} is lower than its scanned height`); if (Math.abs(box.min.y) > .005) wrong.push(`${f.kind} is off the floor`); if (Math.hypot(c.x, c.z) > .01) wrong.push(`${f.kind} is off centre`)
  const g = scene.getObjectByName('glow'); assert.equal(!!g, !!f.light, `${f.kind} glow`); if (g) assert.equal(g.material.userData.light, f.light.kind)
  if (f.type === 'bed') hem(scene, f.kind)
}
assert.deepEqual(wrong, [])
// The sample house: everything in it gets a real shape, within the stretch we allow.
const { load, roomsOf } = createRequire(import.meta.url)('../web/core.js'), things = roomsOf(load(JSON.parse(read('web/sample-scan.json')))).flatMap((r) => r.items)
assert(things.length > 40, `${things.length} things in the sample house`); assert.deepEqual(things.filter((i) => !shapeFor(i, items, shapes)).map((i) => i.name), [], 'left as plain blocks')
const kind = (name, w, d, h) => fixtureKind({ name, w, d, h })
for (const [want, ...a] of [['stairs', 'Stairs', .95, 2.8, 2.4], ['stairs-top', 'Stairs', .95, 2.8, .9], ['dishwasher', 'Dishwasher', .6, .6, .88], ['washer', 'Washer', .6, .6, .9], ['kitchen-sink', 'Sink', .8, .6, .9], ['vanity', 'Sink', .9, .5, .85], ['vanity-wide', 'Sink', 1.2, .5, .85], ['basin', 'Sink', .5, .4, .85], ['bathtub', 'Bathtub', 1.6, .7, .55], [null, 'Shower', .9, .9, 2], [null, 'Mystery', 1, 1, 1]]) assert.equal(kind(...a), want, a.join(' '))
// Stairs start at the end with more free floor, with the banister on the side away from the wall. `at` is a room 6 deep and 3 wide.
const climb = (x, z, rot = 0, w = .95, d = 2.8) => { const m = shapeFor({ type: 'fixture', name: 'Stairs', x, z, w, d, h: 2.4, rot }, items, shapes, { poly: [[0, 0], [3, 0], [3, 6], [0, 6]] }), a = rot + m.turn, s = m.flip ? -1 : 1, n = (v) => Math.round(v) + 0; return [n(Math.sin(a)), n(Math.cos(a)), n(s * Math.cos(a)), n(-s * Math.sin(a))].join() } // way the first step faces, then way the banister faces
assert.equal(climb(.5, 1.5), '0,1,1,0'); assert.equal(climb(.5, 4.5), '0,-1,1,0'); assert.equal(climb(2.5, 1.5), '0,1,-1,0'); assert.equal(climb(2.5, 4.5, Math.PI), '0,-1,-1,0'); assert.equal(climb(2.5, 1.5, Math.PI / 2, 2.8, .95), '0,1,-1,0')
// Tall storage borrows tall shapes; a box nothing resembles borrows nothing.
const near = (type, w, d, h) => shapeFor({ type, w, d, h, color: '#888888' }, items, shapes)
assert.equal(near('sideboard', 1, .45, 1.1).kind, 'dresser'); assert.equal(near('shelf', 1.2, .6, 2).kind, 'wardrobe'); assert.equal(near('bed', 1, 2, .6).kind, 'single-bed'); assert.equal(near('sideboard', 3, 1.2, 2.4), null)
for (const i of things.filter((i) => i.type !== 'fixture')) { const m = shapeFor(i, items, shapes); if (i.type !== 'tv' && i.type !== 'rug') for (const k of i.type === 'bed' ? ['w', 'd'] : ['w', 'd', 'h']) assert(Math.abs(Math.log(i[k] / m[k])) < STRETCH, `${i.name} is stretched too far`) }
const TYPES = ['sofa', 'armchair', 'chair', 'coffee table', 'dining table', 'nightstand', 'desk', 'shelf', 'sideboard', 'bed', 'lamp', 'rug', 'tv', 'plant'], MANY = ['sofa', 'armchair', 'bed', 'coffee table', 'dining table', 'chair', 'lamp', 'rug']
TYPES.forEach((t) => assert(count[t] >= (MANY.includes(t) ? 3 : 1), `only ${count[t] || 0} of ${t}`))
const files = readdirSync(join(WEB, 'models'), { recursive: true }).map(String).filter((f) => statSync(join(WEB, 'models', f)).isFile()), glbs = files.filter((f) => f.endsWith('.glb')), mb = files.reduce((s, f) => s + statSync(join(WEB, 'models', f)).size, 0) / 1e6
assert.deepEqual(glbs.filter((f) => ![...items, ...all].some((i) => i.model === 'models/' + f)), [], 'models nobody lists'); assert(mb < 15, `${mb.toFixed(1)} MB of models`)
// three.js is ours to serve, and nothing else in node_modules is
for (const f of ['index.html', 'workbench.html', 'house.js', 'home.js', 'dock.js', 'arrange.js', 'start.js', 'theme.js', 'view3d.js', 'app.js', 'catalog-sheet.html', 'models/finish.js', 'models/fixtures.js']) assert(!/jsdelivr|unpkg|cdnjs|googleapis|gstatic/.test(read('web/' + f)), `${f} loads from a CDN`)
const port = await new Promise((ok) => { const s = createServer().listen(0, () => { const p = s.address().port; s.close(() => ok(p)) }) }), srv = spawn(process.execPath, ['server.js'], { cwd: ROOT, env: { PATH: process.env.PATH, PORT: port }, stdio: 'ignore' })
try {
  const get = async (p) => (await fetch(`http://localhost:${port}${p}`)).status; for (let k = 0; ; k++) { try { await get('/'); break } catch (e) { if (k > 40) throw e; await new Promise((r) => setTimeout(r, 50)) } }
  for (const p of ['build/three.module.min.js', 'examples/jsm/loaders/GLTFLoader.js', 'examples/jsm/utils/BufferGeometryUtils.js']) assert.equal(await get('/vendor/three/' + p), 200, p)
  for (const p of ['/vendor/three/package.json', '/vendor/three/', '/vendor/three/..%2f..%2fserver.js', '/vendor/three/build/..%2f..%2f..%2fserver.js', '/..%2fserver.js', '/%2e%2e%2fpackage.json']) assert.equal(await get(p), 404, p)
} finally { srv.kill() }
console.log(`models: ${items.length} pieces and ${all.length} fixture shapes open and match their listed size, ${mb.toFixed(1)} MB in all`)
