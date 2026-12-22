// Builds every catalog piece into web/models/*.glb and writes web/catalog.json from the same list.
// Fixtures and borrowed shapes go to web/models/fixtures/*.glb and web/models/fixtures.json: never products, never priced.
//   node tools/make-models.mjs [SKU or kind ...]     only the named pieces, when given
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { LIST } from './models/pieces.mjs'
import { SHAPES } from './models/fixtures.mjs'
import { bake, glb } from './models/kit.mjs'
const WEB = join(resolve(dirname(fileURLToPath(import.meta.url)), '..'), 'web'), CATALOG = join(WEB, 'catalog.json'), SHAPEFILE = join(WEB, 'models/fixtures.json')
const ALL = [...LIST.map((i) => ({ ...i, id: i.sku, model: `models/${i.sku.toLowerCase()}.glb` })), ...SHAPES.map((s) => ({ ...s, id: s.kind, model: `models/fixtures/${s.kind}.glb` }))]
const read = (f, none) => (existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : none), rows = (l) => `[\n${l.map((i) => JSON.stringify(i)).join(',\n')}\n]`
if (!isMainThread) {
  for (const id of workerData) { const it = ALL.find((i) => i.id === id), p = it.build(), [w, h, d] = p.settle(); bake(p); const g = glb(p, it.name)
    writeFileSync(join(WEB, it.model), g.data); parentPort.postMessage({ id, size: { w, d, h }, light: p.light(), kb: Math.round(g.data.length / 1024), tris: g.t, draws: g.draws }) }
} else {
  mkdirSync(join(WEB, 'models/fixtures'), { recursive: true })
  const want = process.argv.slice(2), todo = ALL.map((i) => i.id).filter((s) => !want.length || want.includes(s)), N = Math.min(6, todo.length), made = new Map()
  await Promise.all(Array.from({ length: N }, (_, k) => new Promise((ok, no) => { const w = new Worker(fileURLToPath(import.meta.url), { workerData: todo.filter((_, i) => i % N === k) }); w.on('message', (m) => made.set(m.id, m)); w.on('error', no); w.on('exit', ok) })))
  const old = read(CATALOG, { items: [] }).items, was = read(SHAPEFILE, { fixtures: [], borrowed: [] })
  const items = ALL.filter((i) => i.sku).flatMap((it) => { const m = made.get(it.id), o = old.find((q) => q.sku === it.sku && q.model); if (!m && !o) return []
    const { w, d, h } = m ? m.size : o, light = m ? m.light : o.light; return [{ sku: it.sku, name: it.name, type: it.type, price: it.price, w, d, h, color: it.color, tags: it.tags, model: it.model, ...(light ? { light } : {}) }] })
  // h is the height a scan would give; top is how far the taps, towels and plants reach
  const shapes = (group) => ALL.filter((s) => s.group === group).flatMap((it) => { const m = made.get(it.id), o = was[group].find((q) => q.kind === it.kind); if (!m) return o ? [o] : []
    const { w, d, h: top } = m.size, h = Math.abs(top - it.size[2]) < .04 ? top : it.size[2]; return [{ kind: it.kind, name: it.name, ...(it.type ? { type: it.type } : {}), w, d, h, top, model: it.model, ...(m.light ? { light: m.light } : {}) }] })
  writeFileSync(CATALOG, `{"note":"Sample catalog: made-up names and prices. Models are listed in models/SOURCES.md. Replace with your own; add \\"url\\": \\"https://...\\" to any item.","items":${rows(items)}}\n`)
  writeFileSync(SHAPEFILE, `{"note":"Not products: no price, never in the catalog or the shopping list. h is the scanned height, top includes what stands on it.",\n"fixtures":${rows(shapes('fixtures'))},\n"borrowed":${rows(shapes('borrowed'))}}\n`)
  const all = [...made.values()]; for (const m of all.sort((a, b) => a.id.localeCompare(b.id))) console.log(`${m.id}  ${m.size.w} x ${m.size.d} x ${m.size.h} m  ${m.kb} KB  ${m.tris} tris  ${m.draws} draws`)
  console.log(`${all.length} built, ${items.length} in the catalog, ${(all.reduce((s, m) => s + m.kb, 0) / 1024).toFixed(1)} MB, ${all.reduce((s, m) => s + m.tris, 0)} triangles`)
}
