// Builds every catalog piece into web/models/*.glb and writes web/catalog.json from the same list.
//   node tools/make-models.mjs [SKU ...]     only the named pieces, when given
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { LIST } from './models/pieces.mjs'
import { bake, glb } from './models/kit.mjs'
const WEB = join(resolve(dirname(fileURLToPath(import.meta.url)), '..'), 'web'), file = join(WEB, 'catalog.json'), slug = (s) => s.toLowerCase()
if (!isMainThread) {
  for (const sku of workerData) { const it = LIST.find((i) => i.sku === sku), p = it.build(), [w, h, d] = p.settle(); bake(p); const g = glb(p, it.name)
    writeFileSync(join(WEB, 'models', `${slug(sku)}.glb`), g.data); parentPort.postMessage({ sku, size: { w, d, h }, light: p.light(), kb: Math.round(g.data.length / 1024), tris: g.t, draws: g.draws }) }
} else {
  mkdirSync(join(WEB, 'models'), { recursive: true })
  const want = process.argv.slice(2), todo = LIST.map((i) => i.sku).filter((s) => !want.length || want.includes(s)), N = Math.min(5, todo.length), made = new Map(), old = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')).items : []
  await Promise.all(Array.from({ length: N }, (_, k) => new Promise((ok, no) => { const w = new Worker(fileURLToPath(import.meta.url), { workerData: todo.filter((_, i) => i % N === k) }); w.on('message', (m) => made.set(m.sku, m)); w.on('error', no); w.on('exit', ok) })))
  const items = LIST.flatMap((it) => { const m = made.get(it.sku), was = old.find((o) => o.sku === it.sku && o.model), size = m ? m.size : was && { w: was.w, d: was.d, h: was.h }, light = m ? m.light : was && was.light; return size ? [{ sku: it.sku, name: it.name, type: it.type, price: it.price, ...size, color: it.color, tags: it.tags, model: `models/${slug(it.sku)}.glb`, ...(light ? { light } : {}) }] : [] })
  for (const m of [...made.values()].sort((a, b) => a.sku.localeCompare(b.sku))) console.log(`${m.sku}  ${m.size.w} x ${m.size.d} x ${m.size.h} m  ${m.kb} KB  ${m.tris} tris  ${m.draws} draws`)
  writeFileSync(file, `{"note":"Sample catalog: made-up names and prices. Models are listed in models/SOURCES.md. Replace with your own; add \\"url\\": \\"https://...\\" to any item.","items":[\n${items.map((i) => JSON.stringify(i)).join(',\n')}\n]}\n`)
  const all = [...made.values()]; console.log(`${all.length} built, ${items.length} in the catalog, ${(all.reduce((s, m) => s + m.kb, 0) / 1024).toFixed(1)} MB, ${all.reduce((s, m) => s + m.tris, 0)} triangles`)
}
