// The landing page says things about the sample scan and carries a copy of the sample house's models. Both go stale quietly, so they are held to the real files here.
import assert from 'node:assert/strict'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { gunzipSync } from 'node:zlib'
const WEB = resolve(dirname(fileURLToPath(import.meta.url)), '../web'), C = createRequire(import.meta.url)('../web/core.js'), json = (f) => JSON.parse(readFileSync(join(WEB, f), 'utf8'))
const page = readFileSync(join(WEB, 'landing.html'), 'utf8').replace(/&nbsp;/g, ' '), script = readFileSync(join(WEB, 'landing/page.js'), 'utf8'), front = readFileSync(join(WEB, 'index.html'), 'utf8'), has = (t) => assert(page.includes(t), `the landing page no longer says “${t}”, or it is no longer true`)

// the numbers in the words
const scan = C.load(json('sample-scan.json')), rooms = C.roomsOf(scan), living = rooms.find((r) => r.name === 'Living room'), m = (n) => n.toFixed(2), sofa = living.items.find((i) => i.type === 'sofa'), wall = C.edges(living.poly).reduce((a, e) => (e.len > a.len ? e : a)), WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen']
has(`<span>${m(wall.len)} × ${m(living.height)} m</span>`); has(`This wall is ${m(wall.len)} m long`); has(`<span>${m(sofa.w)} × ${m(sofa.h)} × ${m(sofa.d)} m</span>`); has(`This sofa is ${m(sofa.w)} × ${m(sofa.d)} m`)
assert(living.openings.some((o) => o.type === 'window' && page.includes(`<span>${m(o.width)} × ${m(o.h)} m</span>`)), 'no window of that size in the living room')
has(`${WORDS[scan.floors.length]} floors and ${WORDS[rooms.length]} rooms in ${Math.round(statSync(join(WEB, 'sample-scan.json')).size / 1024)} KB`)
const home = C.furnish(scan, json('showroom.json'), C.loadCatalog(json('catalog.json')), false); has(`${WORDS[home.floors.length].replace(/^./, (c) => c.toUpperCase())} floors, ${WORDS[C.roomsOf(home).length]} rooms, furnished and lit`)

// what it may not say
for (const no of [/app store/i, /testflight/i, /\bdownload/i, /get the app/i, /available (now|on)/i, /google play/i]) assert(!no.test(page), `the page says ${no}`)
has('has not been released'); has('there is nothing to install yet'); has('It is not a recording of a phone.'); has('its prices are made up')

// the models in one file are the models
const raw = gunzipSync(readFileSync(join(WEB, 'landing/house.pack'))), cut = raw.indexOf(10), list = JSON.parse(raw.subarray(0, cut)); let at = cut + 1
for (const [name, bytes] of list) { assert.match(name, /^models\/[\w/-]+\.glb$/); assert(raw.subarray(at, at += bytes).equals(readFileSync(join(WEB, name))), `${name} has changed: run node tools/make-landing.mjs pack`) } assert.equal(at, raw.length)

// every file it names is there, nothing comes from another site, and nothing is written into the page as HTML
for (const f of [...page.matchAll(/(?:src|srcset|content)="(landing\/[^"]+)"/g)].flatMap((x) => x[1].split(',').map((s) => s.trim().split(' ')[0]))) assert(existsSync(join(WEB, f)), f)
for (const k of ['room', 'swap', 'ask']) for (const s of ['wide', 'phone']) for (const e of ['.mp4', '.jpg', '-end.jpg']) { const f = `landing/clips/${k}-${s}${e}`; assert(existsSync(join(WEB, f)), f); assert(statSync(join(WEB, f)).size < 700e3, `${f} is heavy`) }
assert(!/https?:\/\/(?!www\.w3\.org)/.test(page.replace(/<!--.*?-->/gs, '') + script), 'something from another site'); assert(!/innerHTML|insertAdjacentHTML|document\.write/.test(script + readFileSync(join(WEB, 'landing/film.js'), 'utf8')))
// the front door runs before anything is fetched, and lets every address with a query or a hash through
const door = front.match(/<meta charset="utf-8">\n<script>\/\* the front door[\s\S]*?<\/script>/); assert(door, 'the front door is the first thing in index.html')
const go = (o, ref = '') => { let to = ''; new Function('location', 'navigator', 'document', 'URL', door[0].replace(/^[\s\S]*?<script>|<\/script>$/g, ''))({ search: '', hash: '', origin: 'https://a.b', replace: (u) => { to = u }, ...o }, { webdriver: o.tool }, { referrer: ref }, URL); return to }
assert.equal(go({}), 'landing.html'); assert.equal(go({}, 'https://elsewhere.com/x'), 'landing.html'); for (const o of [{ search: '?showroom' }, { search: '?focus=room:Kitchen' }, { hash: '#room=Kitchen' }, { tool: true }]) assert.equal(go(o), ''); assert.equal(go({}, 'https://a.b/landing.html'), '')
console.log(`landing: its numbers are the sample scan's, ${list.length} models packed as they are, the front door lets the right visitors through`)
