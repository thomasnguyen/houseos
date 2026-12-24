// Makes the public copy: web/ with the three.js files it uses beside it, for any host that only hands out files.
//   node tools/make-public.mjs <folder> [address] [--convex https://<name>.convex.cloud]
//     address: where it will stand; the one we have is the default
//     --convex: the Convex deployment the copy talks to, written into the copy's live.json. Without it the copy has no sharing, links or AI, and says nothing of them.
//     web/live.json itself always stays null, so no branch or local run can end up on the live houses. Never edit it by hand.
// A browser may keep a script for hours, and a page made of old and new scripts breaks. So each of our scripts gets an address with its own fingerprint in the copy (home.js?v=1a2b3c4d),
// named in the page itself, which is always asked for again: changed files are fetched anew, the rest stay kept.
// Link previews (og:image) need a full address, and web/ does not know where it stands: there it stays relative, so a local run, a branch or another host is never pointed at ours.
// It is written into the copy here, together with og:url. Nothing is uploaded. The folder must be new or empty.
import { createHash } from 'node:crypto'
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

export const HERE = 'https://determined-okapi-225.convex.site', THREE = ['build/three.module.min.js', 'examples/jsm/loaders/GLTFLoader.js', 'examples/jsm/utils/BufferGeometryUtils.js']
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
// only a Convex deployment's own address, or one on this computer to try it with
export function convexAt(s) { let u; try { u = new URL(s) } catch { throw new Error(`${s} is not an address`) } const here = u.protocol === 'http:' && ['127.0.0.1', 'localhost'].includes(u.hostname); if (!here && !(u.protocol === 'https:' && /^[a-z0-9-]+(\.[a-z0-9-]+)*\.convex\.cloud$/.test(u.hostname))) throw new Error(`${s} is not a Convex address: https://<name>.convex.cloud, or http://127.0.0.1:<port> to try it here`); if (u.username || u.password || u.search || u.hash || u.pathname !== '/') throw new Error('only the address, with nothing after it'); return u.origin }
// every way a page reaches a script: its own tags, and through its import map the imports inside the scripts
export function fingerprinted(html, named, page) {
  const map = /(<script type="importmap">)(.*?)(<\/script>)/; if (!map.test(html)) throw new Error(`${page} has no import map`)
  return html.replace(/(<(?:script|link)\b[^>]*\s(?:src|href)=")([^":?]+\.js)(")/g, (all, a, f, z) => named.has(f) ? a + named.get(f) + z : all)
    .replace(map, (_, a, json, z) => { const m = JSON.parse(json); for (const [f, to] of named) m.imports['./' + f] = './' + to; return a + JSON.stringify(m) + z })
}
export function makePublic(to, at = HERE, convex = null) {
  if (convex !== null) convex = convexAt(convex)
  at = new URL(at).href.replace(/\/+$/, ''); if (existsSync(to) && readdirSync(to).length) throw new Error(`${to} is not empty`)
  cpSync(join(ROOT, 'web'), to, { recursive: true })
  for (const f of THREE) { const d = join(to, 'vendor/three', f); mkdirSync(dirname(d), { recursive: true }); cpSync(join(ROOT, 'node_modules/three', f), d) }
  const scripts = readdirSync(to, { recursive: true }).map(String).filter((f) => f.endsWith('.js') && !f.startsWith('vendor/three')).sort()
  const named = new Map(scripts.map((f) => [f, `${f}?v=${createHash('sha256').update(readFileSync(join(to, f))).digest('hex').slice(0, 8)}`]))
  for (const [page, path] of [['index.html', '/'], ['landing.html', '/landing.html']]) {
    const f = join(to, page), was = readFileSync(f, 'utf8'), now = was.replace('<meta property="og:image" content="landing/', `<meta property="og:url" content="${at}${path}"><meta property="og:image" content="${at}/landing/`)
    if (now === was) throw new Error(`${page} has no og:image to complete`); writeFileSync(f, fingerprinted(now, named, page))
  }
  writeFileSync(join(to, 'live.json'), JSON.stringify({ convexUrl: convex }) + '\n'); return at
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const a = process.argv.slice(2), k = a.indexOf('--convex'), convex = k < 0 ? null : a.splice(k, 2)[1] ?? ''; if (!a[0] || a.length > 2 || a.some((s) => s.startsWith('--'))) { console.log('node tools/make-public.mjs <folder> [address] [--convex https://<name>.convex.cloud]'); process.exit(1) }
  try { const to = resolve(a[0]), at = makePublic(to, a[1], convex); console.log(`${to}: the public copy, for ${at}, ${convex ? 'on ' + convexAt(convex) : 'without Convex: no sharing, links or AI'}`) } catch (e) { console.error(e.message); process.exit(1) }
}
