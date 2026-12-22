// Every catalog model exists, opens, sits on the floor facing front, and is the size the catalog says. No network.
import assert from 'node:assert'
import { spawn } from 'node:child_process'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { createServer } from 'node:net'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { Box3, Vector3 } from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
const ROOT = resolve(fileURLToPath(import.meta.url), '../..'), WEB = join(ROOT, 'web'), read = (f) => readFileSync(join(ROOT, f), 'utf8')
const { items } = JSON.parse(read('web/catalog.json')), sources = read('web/models/SOURCES.md'), LIMIT = .05, count = {}
const BACKED = { sofa: .85, armchair: .85, chair: .85, bed: .85 } // pieces with a back: above this share of the height, everything is behind the middle
assert(items.length >= 25 && items.length <= 35, `${items.length} pieces`)
assert.equal(new Set(items.map((i) => i.sku)).size, items.length, 'skus repeat')
const loader = new GLTFLoader(), wrong = []
for (const i of items) {
  count[i.type] = (count[i.type] || 0) + 1
  assert.match(i.model || '', /^models\/[\w-]+\.glb$/, `${i.sku} has no model`); assert(existsSync(join(WEB, i.model)), `${i.model} is missing`); assert(sources.includes(i.model.slice(7)), `${i.model} is not in SOURCES.md`)
  const b = readFileSync(join(WEB, i.model)), { scene } = await loader.parseAsync(b.buffer.slice(b.byteOffset, b.byteOffset + b.length), ''); scene.updateMatrixWorld(true)
  const box = new Box3().setFromObject(scene, true), s = box.getSize(new Vector3()), c = box.getCenter(new Vector3())
  // Whole centimetres in the catalog: a 1 cm rug can't be held to 5% of itself, so allow half a centimetre there.
  for (const [k, v] of [['w', s.x], ['h', s.y], ['d', s.z]]) if (Math.abs(v - i[k]) > Math.max(LIMIT * i[k], .005)) wrong.push(`${i.sku} ${k} is ${v.toFixed(3)}, catalog says ${i[k]}`)
  if (Math.abs(box.min.y) > .005) wrong.push(`${i.sku} is ${box.min.y.toFixed(3)} m off the floor`); if (Math.hypot(c.x, c.z) > .01) wrong.push(`${i.sku} is off centre`)
  if (i.type === 'lamp' || i.type === 'tv') { // the part that lights the room is its own mesh, where the catalog says
    const g = scene.getObjectByName('glow'); assert(g && g.isMesh && i.light && i.light.mesh === 'glow', `${i.sku} has no glow mesh`); assert.equal(g.material.userData.light, i.light.kind); const at = new Box3().setFromObject(g, true).getCenter(new Vector3()); if (at.distanceTo(new Vector3(...i.light.at)) > .01) wrong.push(`${i.sku} light is not where its glow is`) }
  if (BACKED[i.type]) { let z = 0, n = 0; const v = new Vector3(); scene.traverse((o) => { if (!o.isMesh) return; const p = o.geometry.attributes.position; for (let k = 0; k < p.count; k++) { v.fromBufferAttribute(p, k).applyMatrix4(o.matrixWorld); if (v.y > i.h * BACKED[i.type]) { z += v.z; n++ } } }); if (z / n > -.02) wrong.push(`${i.sku} doesn't face front`) }
}
assert.deepEqual(wrong, [])
const TYPES = ['sofa', 'armchair', 'chair', 'coffee table', 'dining table', 'nightstand', 'desk', 'shelf', 'sideboard', 'bed', 'lamp', 'rug', 'tv', 'plant'], MANY = ['sofa', 'armchair', 'bed', 'coffee table', 'dining table', 'chair', 'lamp', 'rug']
TYPES.forEach((t) => assert(count[t] >= (MANY.includes(t) ? 3 : 1), `only ${count[t] || 0} of ${t}`))
const files = readdirSync(join(WEB, 'models'), { recursive: true }).map(String).filter((f) => statSync(join(WEB, 'models', f)).isFile()), glbs = files.filter((f) => f.endsWith('.glb')), mb = files.reduce((s, f) => s + statSync(join(WEB, 'models', f)).size, 0) / 1048576
assert.deepEqual(glbs.filter((f) => !items.some((i) => i.model === 'models/' + f)), [], 'models nobody lists'); assert(mb < 15, `${mb.toFixed(1)} MB of models`)
// three.js is ours to serve, and nothing else in node_modules is
for (const f of ['index.html', 'view3d.js', 'app.js', 'catalog-sheet.html', 'models/finish.js']) assert(!/jsdelivr|unpkg|cdnjs/.test(read('web/' + f)), `${f} loads from a CDN`)
const port = await new Promise((ok) => { const s = createServer().listen(0, () => { const p = s.address().port; s.close(() => ok(p)) }) }), srv = spawn(process.execPath, ['server.js'], { cwd: ROOT, env: { PATH: process.env.PATH, PORT: port }, stdio: 'ignore' })
try {
  const get = async (p) => (await fetch(`http://localhost:${port}${p}`)).status; for (let k = 0; ; k++) { try { await get('/'); break } catch (e) { if (k > 40) throw e; await new Promise((r) => setTimeout(r, 50)) } }
  for (const p of ['build/three.module.min.js', 'examples/jsm/loaders/GLTFLoader.js', 'examples/jsm/utils/BufferGeometryUtils.js']) assert.equal(await get('/vendor/three/' + p), 200, p)
  for (const p of ['/vendor/three/package.json', '/vendor/three/', '/vendor/three/..%2f..%2fserver.js', '/vendor/three/build/..%2f..%2f..%2fserver.js', '/..%2fserver.js', '/%2e%2e%2fpackage.json']) assert.equal(await get(p), 404, p)
} finally { srv.kill() }
console.log(`models: ${items.length} pieces open and match their listed size, ${mb.toFixed(1)} MB in all`)
