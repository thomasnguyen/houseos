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

// the chapters say it again while the scroll bar runs the film: the same words, the same numbers
const said = page.match(/<div class="chap"[\s\S]*?\n  <\/div>/)[0], sofaRow = `<i>sofa</i>${m(sofa.w)} × ${m(sofa.h)} × ${m(sofa.d)} m`; assert.equal((said.match(/class="card"/g) || []).length, 7, 'seven chapters')
for (const t of [`This wall is ${m(wall.len)} m long`, `This sofa is ${m(sofa.w)} × ${m(sofa.d)} m`, `<i>wall</i>${m(wall.len)} × ${m(living.height)} m`, sofaRow, `${WORDS[scan.floors.length]} floors and ${WORDS[rooms.length]} rooms from ${Math.round(statSync(join(WEB, 'sample-scan.json')).size / 1024)} KB`]) assert(said.includes(t), `the chapters no longer say “${t}”, or it is no longer true`)
assert(living.openings.some((o) => o.type === 'window' && said.includes(`<i>window</i>${m(o.width)} × ${m(o.h)} m`)), 'the window in the chapters')
for (const [, t] of said.matchAll(/<\/p><p>([^<]*)<\/p>/g)) if (/sensor measures|RoomPlan|piece of furniture/.test(t)) assert(page.replace(said, '').includes(`<span>${t}</span>`), `a reader who cannot see the film is not told “${t}”`)

// the sofa: the examples are the showroom's own, the facts are the kept reading's, and the two answers are what core.js says today
const examples = json('examples.json'), KEPT = new Function('return ' + readFileSync(join(WEB, '../convex/utils/examples.ts'), 'utf8').match(/KEPT: Kept\[\] = (\[[\s\S]*?\n\]);/)[1])(), kept = (shop) => KEPT.find((k) => k.shop === shop), cm = (n) => String(Math.round(n * 1000) / 10)
assert.deepEqual([...page.matchAll(/<a href="\.\/\?showroom&amp;link=([^"]+)">([^<]+)<\/a>/g)].map(([, u, name]) => ({ name, url: decodeURIComponent(u) })), examples, 'the examples on the page are not the ones in examples.json')
{ const t = kept('article.com'), read = page.match(/<dl class="read">[\s\S]*?<\/dl>/)[0]; for (const x of [t.name, `${cm(t.w)} × ${cm(t.d)} cm, ${cm(t.h)} cm high`, '$' + t.price.toLocaleString('en-US'), t.shop]) assert(read.includes(`<dd>${x}</dd>`), `the reading no longer says “${x}”`)
  has(`Read from the shop’s page on ${new Date(t.readAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'America/Los_Angeles' })}.`)
  const answer = (k) => { const o = C.whereFits(C.roomsOf(home), C.asItem({ ...k }))[0]; return o.v.fits ? `Fits in the ${o.room.name.toLowerCase()}.` : `Doesn’t fit. ${C.reason(C.findRoom(home, o.room.id).floor.rooms, o.room, o.v.why, o.v.at)}` }
  for (const [shop, pic, name] of [['article.com', 'fits', 'Article Timber'], ['crateandbarrel.com', 'no', 'Crate sectional']]) assert(new RegExp(`data-pic="${pic}" aria-pressed="\\w+"><b>${name}</b><span>${answer(kept(shop))}</span>`).test(page), `${name}: ${answer(kept(shop))}`) }
// who does the work: eight by logo in the credits, four of them also by name in the story, and nobody who does not
for (const [name, url] of [['Convex', 'https://www.convex.dev'], ['Firecrawl', 'https://firecrawl.dev'], ['AssemblyAI', 'https://www.assemblyai.com'], ['Sentry', 'https://sentry.io']]) assert.equal(page.split(`<a href="${url}" target="_blank" rel="noopener">`).length, 3, `${name} is linked in the story and in the credits`)
assert.equal([...page.matchAll(/href="https:[^"]*"/g)].length, 14, 'four partners twice, five once, and the event'); has('<a href="https://buildbreak.sh" target="_blank" rel="noopener">Build Break</a>'); assert.deepEqual([...page.matchAll(/<img[^>]*src="logos\/(\w+)\.svg"[^>]*alt="(\w+)"/g)].map((m) => [m[1], m[2]]), [['convex', 'Convex'], ['firecrawl', 'Firecrawl'], ['assemblyai', 'AssemblyAI'], ['hedra', 'Hedra'], ['sentry', 'Sentry'], ['photon', 'Photon'], ['supermemory', 'Supermemory'], ['workos', 'WorkOS'], ['revyl', 'Revyl']], 'the credits show the eight logos, each with its name, and nobody else’s')
has('The words above came from a computer voice. One person has also tried Ask with a microphone and reported that it worked.'); has('Ask is answered by GLM-5.3 on Hedra. If Hedra can’t answer, gpt-oss-120b on Cloudflare Workers AI does.'); has('The shape is our nearest 3D model, stretched to the real size.'); has('The pictures are drawn by the showroom, in the sample house.')

// what it may not say
for (const no of [/app store/i, /testflight/i, /\bdownload/i, /get the app/i, /available (now|on)/i, /google play/i]) assert(!no.test(page), `the page says ${no}`)
// 19: the owner took the line under the film away ("lets remove it plz"). These two carry what is true about the scanner now, word for word; play-landing sees that the first is on the first screen as it is painted
has('<p class="true">The showroom is a sample house you can use now. The iPhone scanner is written and has not been released.</p>'); has('Our scanner for it is not released, so there is nothing to install yet.'); // 19: LiDAR and iPhone in the first words, the previews and the film. What may not be said: that this house was scanned with one, how exact it is, or that it works in the dark (Apple gives no figure for the first and asks for 50 lux for RoomPlan)
has('<p class="brow">Built on iPhone LiDAR and Apple RoomPlan</p>'); has('Your own house starts with an iPhone LiDAR scan.'); assert.equal(page.split('A camera sees a picture; LiDAR measures the room, with light of its own.').length, 3, 'the sentence on LiDAR, in the section and in the chapter')
for (const f of [page, front]) for (const m of ['name="description"', 'property="og:description"']) assert.equal((f.match(new RegExp(`<meta ${m} content="([^"]*)"`))[1].match(/iPhone LiDAR/g) || []).length, 1, `${m} says iPhone LiDAR once`); assert.match(page.match(/<title>(.*?)<\/title>/)[1], /paste a sofa link, see if it fits your house/)
{ const reel = readFileSync(join(WEB, 'landing/film.js'), 'utf8'); assert(reel.includes("'Hold up your iPhone'") && reel.includes("'LiDAR measures as it turns'")); for (const no of [/scanned with an? (iphone|phone)/i, /centimet(re|er)/i, /in the dark/i]) assert(!no.test([page, front].map((f) => f.replace(/<(style|script)[\s\S]*?<\/\1>|<!--[\s\S]*?-->/g, '')).join('') + reel.match(/const caption = .*/)[0]), `the page says ${no}`) }
assert(!/not a recording of a phone|Drawn live from/.test(page + script), 'the line under the film is back'); has('its prices are made up')

// the models in one file are the models
const raw = gunzipSync(readFileSync(join(WEB, 'landing/house.pack'))), cut = raw.indexOf(10), list = JSON.parse(raw.subarray(0, cut)); let at = cut + 1
for (const [name, bytes] of list) { assert.match(name, /^models\/[\w/-]+\.glb$/); assert(raw.subarray(at, at += bytes).equals(readFileSync(join(WEB, name))), `${name} has changed: run node tools/make-landing.mjs pack`) } assert.equal(at, raw.length)

// every file it names is there, nothing comes from another site, and nothing is written into the page as HTML
for (const f of [...page.matchAll(/url\((landing\/[^)]+)\)/g)].map((x) => x[1]).concat([...script.matchAll(/'([a-z][\w-]+\.jpg)'/g)].map((x) => 'landing/tex/' + x[1]))) { assert(existsSync(join(WEB, f)), f); assert(statSync(join(WEB, f)).size < 30e3, `${f} is heavy`) }
for (const f of [...page.matchAll(/(?:src|srcset|content)="(landing\/[^"]+)"/g)].flatMap((x) => x[1].split(',').map((s) => s.trim().split(' ')[0]))) assert(existsSync(join(WEB, f)), f)
for (const f of page.match(/landing\/img\/sofa-[\w-]+\.jpg/g)) assert(statSync(join(WEB, f)).size < 120e3, `${f} is heavy`)
for (const k of ['room', 'swap', 'ask']) for (const s of ['wide', 'phone']) for (const e of ['.mp4', '.jpg', '-end.jpg']) { const f = `landing/clips/${k}-${s}${e}`; assert(existsSync(join(WEB, f)), f); assert(statSync(join(WEB, f)).size < 700e3, `${f} is heavy`) }
assert(!/https?:\/\/(?!www\.w3\.org)/.test(page.replace(/<!--.*?-->/gs, '').replace(/<a href="https:[^"]*" target="_blank" rel="noopener">/g, '<a>') + script), 'something from another site'); assert(!/innerHTML|insertAdjacentHTML|document\.write/.test(script + readFileSync(join(WEB, 'landing/film.js'), 'utf8')))
// before any script runs, or when none does, it says nothing it cannot keep
assert(/id="now"[^>]*><span>A sample house, lit by its own lamps</.test(page) && !/Loading the house/.test(page), 'the caption is true without a script')
// the hand-off: where the page puts the house is where the dock keeps it. The sides and the top are read from dock.js here; the foot is measured on the page, so tools/play-landing.mjs compares the two cameras
{ const dock = readFileSync(join(WEB, 'dock.js'), 'utf8'), keeps = dock.match(/return phone\(\) \? (\{ left: 0, right: 0, top: 50), bottom: b \+ 6 \} : (\{ left: 24, right: card \? \(innerWidth <= 1100 \? 320 : 332\) : 24, top: 46), bottom: b \+ 10 \}/); assert(keeps, 'the dock keeps its house somewhere else now: change SHOWROOM in landing/page.js with it')
  const mine = script.match(/const SHOWROOM = .*/)[0]; assert(mine.includes(keeps[1] + ', bottom: 214 }') && mine.includes(keeps[2].replace('card', 'room') + ', bottom: 180 }') && mine.includes('innerWidth <= 720 ?') && mine.includes('innerWidth <= 1023 ?'), 'SHOWROOM in landing/page.js') }
for (const k of ['houseos:handoff', "'handoff'"]) assert(front.includes(k)); assert(script.includes("'houseos:handoff'"))
// the front door runs before anything is fetched, and lets every address with a query or a hash through
const door = front.match(/<meta charset="utf-8">\n<script>\/\* the front door[\s\S]*?<\/script>/); assert(door, 'the front door is the first thing in index.html')
const go = (o, ref = '') => { let to = ''; new Function('location', 'navigator', 'document', 'URL', door[0].replace(/^[\s\S]*?<script>|<\/script>$/g, ''))({ search: '', hash: '', origin: 'https://a.b', replace: (u) => { to = u }, ...o }, { webdriver: o.tool }, { referrer: ref }, URL); return to }
assert.equal(go({}), 'landing.html'); assert.equal(go({}, 'https://elsewhere.com/x'), 'landing.html'); for (const o of [{ search: '?showroom' }, { search: '?focus=room:Kitchen' }, { hash: '#room=Kitchen' }, { tool: true }]) assert.equal(go(o), ''); assert.equal(go({}, 'https://a.b/landing.html'), '')
console.log(`landing: its numbers are the sample scan's, ${list.length} models packed as they are, the front door lets the right visitors through`)
