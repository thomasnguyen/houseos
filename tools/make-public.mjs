// Makes the public copy: web/ with the three.js files it uses beside it, for any host that only hands out files.
//   node tools/make-public.mjs <folder> [address]     address: where it will stand; the one we have is the default
// Link previews (og:image) need a full address, and web/ does not know where it stands: there it stays relative, so a local run, a branch or another host is never pointed at ours.
// It is written into the copy here, together with og:url. Nothing is uploaded. The folder must be new or empty.
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

export const HERE = 'https://houseos.example', THREE = ['build/three.module.min.js', 'examples/jsm/loaders/GLTFLoader.js', 'examples/jsm/utils/BufferGeometryUtils.js']
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
export function makePublic(to, at = HERE) {
  at = new URL(at).href.replace(/\/+$/, ''); if (existsSync(to) && readdirSync(to).length) throw new Error(`${to} is not empty`)
  cpSync(join(ROOT, 'web'), to, { recursive: true })
  for (const f of THREE) { const d = join(to, 'vendor/three', f); mkdirSync(dirname(d), { recursive: true }); cpSync(join(ROOT, 'node_modules/three', f), d) }
  for (const [page, path] of [['index.html', '/'], ['landing.html', '/landing.html']]) {
    const f = join(to, page), was = readFileSync(f, 'utf8'), now = was.replace('<meta property="og:image" content="landing/', `<meta property="og:url" content="${at}${path}"><meta property="og:image" content="${at}/landing/`)
    if (now === was) throw new Error(`${page} has no og:image to complete`); writeFileSync(f, now)
  }
  return at
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (!process.argv[2]) { console.log('node tools/make-public.mjs <folder> [address]'); process.exit(1) }
  const to = resolve(process.argv[2]); console.log(`${to}: the public copy, for ${makePublic(to, process.argv[3])}`)
}
