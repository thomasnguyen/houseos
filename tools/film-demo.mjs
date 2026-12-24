// Films docs/demo-script.md: about a minute, muted, 1920x1080, from the frames the browsers themselves draw. No screen recording permission is needed.
//   node tools/film-demo.mjs --out <folder>                                        a REHEARSAL. Convex, the shop and the AI are stand-ins, every frame says so, and it never writes to docs/
//   node tools/film-demo.mjs --live --app <address> --fits <link> --no <link> --ask <link>      the real app with its real partners. Writes docs/demo.mp4 and docs/shot.jpg.
//                                                                                  THIS SPENDS MONEY: 1 page read for each link the app has not read today, written into /tmp/bb-night/spend.json first, and 1 question if Ask is on
// --app: the running app, for example https://<name>.convex.site. --fits and --no: two shop pages, one that fits the sample living room and one that doesn't. --ask: one that doesn't give the whole size.
// A page read within a day is not read again. To film a real reading, add something harmless to the link, like ?film=1. --read 1 says how many new readings to write down (3 if left out).
// An answer that came from an earlier reading says so in the picture.
// --reel <folder>: leave docs/ alone and put a live film there, to look at first. --words <text>: the small line on the last card.
// What a live film may show: only what the app says of itself. If reading links is off there, the two sizes in SIZES are typed instead and the caption says so.
// If Ask is off, that shot is left out. If a link turns out otherwise than promised, the film stops: it is never cut to look right.
// This tool can't see whether a deployment's *_BASE_URL variables point at a stand-in. Look, before you film live.
// Waits over 3 seconds are cut, and the picture says how long they were. The pointer is drawn for the film; a headless browser has none.
import { execFileSync, spawn } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright-core'
import { fakeConvex } from './convex-stub.mjs'
import { film } from './film.mjs'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..'), arg = (k) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : undefined }, die = (t) => { console.error(t); process.exit(1) }
const LIVE = process.argv.includes('--live'), wait = (ms) => new Promise((r) => setTimeout(r, ms)), PLATE = { width: 1920, height: 1080 }, ZOOM = 1.25, WIDE = { width: 1536, height: 864 }, HALF = { width: 768, height: 864 }, FPS = 30, LONG = 3000, MOST = 10e6
const LINE = 'Paste a sofa link. See if it fits your house.', SIZES = { fits: [228, 95, 83], no: [340, 160, 85] }, LEDGER = '/tmp/bb-night/spend.json', CAP = 54 // cm, typed when links can't be read
const links = LIVE ? { fits: arg('fits'), no: arg('no'), ask: arg('ask') } : { fits: 'https://www.nice-sofas.example.com/p/fits', no: 'https://www.nice-sofas.example.com/p/huge', ask: 'https://www.nice-sofas.example.com/p/bare' }
if (LIVE) {
  if (!arg('app')) die('--live needs --app <address>')
  for (const k of ['fits', 'no', 'ask']) if (!/^https:\/\//.test(links[k] || '') || /nice-sofas|example\b/.test(links[k])) die(`--live needs --${k} <a real shop's page>`)
} else if (!arg('out')) die('A rehearsal needs --out <folder>, outside docs/')
const out = resolve(LIVE ? arg('reel') || join(ROOT, 'docs') : arg('out')); if (!LIVE && (out + '/').startsWith(join(ROOT, 'docs') + '/')) die('A rehearsal is never written to docs/')
mkdirSync(out, { recursive: true }); const target = join(out, LIVE ? 'demo.mp4' : 'rehearsal.mp4'), tmp = mkdtempSync(join(tmpdir(), 'demo-'))

// The number on the last card: the hand-checked held-out line of docs/links.md. The script's own line there says "0 wrong", which is not the whole truth, so it is never used
function measured() {
  const m = /Held-out links, checked by hand: of (\d+), (\d+) read right, (\d+) asked for the size, \d+ failed, (\d+) wrong\./.exec(readFileSync(join(ROOT, 'docs/links.md'), 'utf8')); if (!m) throw new Error('docs/links.md has no hand-checked line')
  return `Tested on ${m[1]} real shop links it had not seen: ${m[2]} right, ${m[3]} asked for the size, ${m[4]} wrong.\nChecked by an AI agent, not a person. The fault was fixed afterwards; the test was not run again.`
}
// Every page read is written down before it happens
function spend() {
  const n = Number(arg('read') ?? 3); if (!n) return; if (!existsSync(LEDGER)) die('no ledger at ' + LEDGER)
  const l = JSON.parse(readFileSync(LEDGER, 'utf8')); if (l.firecrawl.reads + n > CAP) die(`${l.firecrawl.reads} page reads used; ${n} more would pass ${CAP}`)
  l.firecrawl.reads += n; l.firecrawl.log.push({ at: new Date().toISOString(), amount: n, what: 'demo film' }); writeFileSync(LEDGER, JSON.stringify(l, null, 2)); console.log(`  page reads written down: ${n}, now ${l.firecrawl.reads}`)
}

let browser, srv
const free = () => new Promise((ok) => { const s = createServer().listen(0, () => { const p = s.address().port; s.close(() => ok(p)) }) })
async function until(what, f, ms = 20000) { for (const end = Date.now() + ms; Date.now() < end; await wait(60)) { try { const v = await f(); if (v) return v } catch {} } throw new Error('waited too long: ' + what) }

// ---------- one person at one window ----------
async function person(base, back, size, path) {
  const ctx = await browser.newContext({ viewport: size, deviceScaleFactor: ZOOM, permissions: ['clipboard-read', 'clipboard-write'] }), page = await ctx.newPage(), faults = []
  page.on('pageerror', (e) => faults.push(e.message)); if (back) await back.give(page)
  await page.addInitScript(() => addEventListener('DOMContentLoaded', () => {
    const p = document.createElement('div'); p.id = 'film-pointer'; p.setAttribute('aria-hidden', 'true')
    p.style.cssText = 'position:fixed;left:0;top:0;z-index:99999;pointer-events:none;width:26px;height:26px;transform:translate(-60px,-60px)'
    p.innerHTML = '<svg viewBox="0 0 24 24" width="26" height="26"><path d="M4 2l15 11.5-7 1L8.500 21z" fill="#fff" stroke="#111" stroke-width="1.400" stroke-linejoin="round"/></svg>'
    document.body.append(p); addEventListener('mousemove', (e) => { p.style.transform = `translate(${e.clientX - 4}px,${e.clientY - 2}px)` }, true)
  }))
  let at = [size.width / 2, size.height * .7]
  const v = { page, faults,
    settled: () => page.waitForFunction(() => window.__house?.resting() && document.querySelector('canvas').dataset.settled === '1', null, { timeout: 30000 }),
    text: (s) => page.evaluate((s) => { const e = document.querySelector(s); return e?.checkVisibility({ visibilityProperty: true }) ? e.innerText.replace(/\s+/g, ' ').trim() : '' }, s),
    async glide(to, ms = 600) { const n = Math.max(2, Math.round(ms / 25)), from = at; for (let k = 1; k <= n; k++) { const e = 1 - (1 - k / n) ** 3; await page.mouse.move(from[0] + (to[0] - from[0]) * e, from[1] + (to[1] - from[1]) * e); await wait(ms / n) } at = to },
    async press(s) { const b = await page.locator(s).filter({ visible: true }).first().boundingBox(); if (!b) throw new Error('not on the page: ' + s); await v.glide([b.x + b.width / 2, b.y + b.height / 2]); await wait(120); await page.mouse.down(); await wait(60); await page.mouse.up() },
    piece: (type) => page.evaluate((type) => { const i = Core.roomsOf(window.__house.house).find((r) => r.name === 'Living room').items.find((i) => i.type === type); return { id: i.id, x: i.x, z: i.z } }, type),
    where: (id, dx = 0, dz = 0) => page.evaluate(([id, dx, dz]) => window.__house.whereIs(id, .3, dx, dz), [id, dx, dz]),
    // a link when links can be read; otherwise a size, typed. Returns what the card said
    async show(k, says) {
      if (!(await v.text('#linkline'))) await v.press('#linkbtn'); await wait(400); const typed = !!(await v.text('#offnote'))
      if (typed) { await v.press('.go-fit'); await page.waitForSelector('#sizes'); for (const [n, x] of ['w', 'd', 'h'].entries()) { await page.fill(`#sizes [name=${x}]`, String(SIZES[k][n])); await wait(350) } await v.press('#sizes [type=submit]') }
      else { await v.press('#url'); await page.fill('#url', links[k]); await wait(700); await v.press('.go-fit') }
      const t0 = Date.now(); let read = t0; await until('an answer to the ' + k + ' link', async () => { const c = await v.text('#linkcard'); if (!c || /^Reading/.test(c)) read = Date.now(); return c && !/^(Reading|Trying)/.test(c) && !(typed && /^How big/.test(c)) }, 95000); const t1 = Date.now(), card = await v.text('#linkcard')
      if (!says.test(card)) throw new Error(`the ${k} link didn't do as promised, so nothing is filmed. The card says: ${card.slice(0, 160)}`)
      await v.settled(); return { typed, card, waited: [t0, t1], early: LIVE && !typed && read - t0 < 1500 }
    } }
  await page.goto(base + path); await page.waitForSelector("canvas[data-settled='1']", { timeout: 40000 }); return v
}

// ---------- shots ----------
const shots = []
// play: what happens, returning { cuts: [[from, to] in clock time], caption }. A caption can be a list of [words, from when]: an answer is not told before it is there. The shot lasts `least` seconds at least: its last frame is held
async function shot(name, least, people, caption, play) {
  const cams = []; for (const p of people) { await p.settled(); cams.push(await film(p.page, { quality: 90 })) }
  await wait(250); const from = Date.now(), r = (await play()) || {}, end = Date.now(), reels = []
  for (const c of cams) { const frames = await c.stop(); reels.push(frames.map((f) => ({ file: f.file, at: c.t0 + f.t }))) }
  const cuts = (r.cuts || []).filter(([a, b]) => b - a > LONG).map(([a, b]) => [a + 1000, b - 500, b - a]); shots.push({ name, least, reels, from, end, cuts, early: r.early, caption: r.caption || caption }); console.log(`  ok  ${name}: ${((end - from) / 1000).toFixed(1)} s${cuts.length ? `, ${((cuts[0][2]) / 1000).toFixed(0)} s of waiting to cut` : ''}`)
}

// ---------- cutting ----------
const esc = (t) => String(t).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c])
async function plate(page, file, { caption = '', cut = '', card = false, wide = false }) { // the words, as a see-through picture laid over the film
  await page.setContent(`<style>*{margin:0}body{width:1920px;height:1080px;position:relative;font-family:"Avenir Next",system-ui,sans-serif;color:#f6ecd9;${card ? 'background:#05070f;' : ''}}
    .c{position:absolute;left:40px;top:110px;max-width:600px;text-wrap:balance;font:600 44px/1.25 "Avenir Next",system-ui;background:#05070ff2;padding:20px 28px;border-radius:16px}${wide ? '.c{max-width:none;left:50%;transform:translateX(-50%);white-space:nowrap}' : ''}.w{position:absolute;left:40px;top:330px;font:500 28px "Avenir Next",system-ui;color:#ffcf8a;background:#05070ff2;padding:12px 20px;border-radius:12px}
    .r{position:absolute;right:0;bottom:0;background:#ffcf4a;color:#111;font:700 24px "Avenir Next",system-ui;padding:12px 20px}.e{position:absolute;inset:0;display:grid;place-content:center;text-align:center;gap:30px;font:600 72px/1.2 "Avenir Next",system-ui}.e p{font:500 38px/1.45 "Avenir Next",system-ui;max-width:1500px;margin:auto}.e p+p{font-size:30px;color:#c9bfae}</style>
    ${card ? `<div class="e"><div>${LINE}</div>${caption.split('\n').filter(Boolean).map((l) => `<p>${esc(l)}</p>`).join('')}</div>` : caption && `<div class="c">${esc(caption)}</div>`}${cut && `<div class="w">${esc(cut)}</div>`}${LIVE ? '' : '<div class="r">Rehearsal: the shop, the AI and the server are stand-ins</div>'}`)
  await page.screenshot({ path: file, omitBackground: !card })
}
const ff = (...a) => execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...a]), ENC = ['-c:v', 'libx264', '-preset', 'medium', '-pix_fmt', 'yuv420p', '-r', String(FPS), '-an']
function reel(s, frames, to, w) { // one window's frames, on a steady clock, with the waits taken out
  const list = [], n = [], gone = (t) => s.cuts.some(([a, b]) => t >= a && t < b); let k = 0; if (!frames.length) throw new Error('no frames in ' + s.name); s.turns = s.caption.map(() => 0); s.seam = null
  for (let t = s.from; t <= s.end; t += 1000 / FPS) { if (gone(t)) { s.seam ??= n.length / FPS; continue } s.caption.forEach(([, at], c) => { if (t < at) s.turns[c] = (n.length + 1) / FPS }); while (k + 1 < frames.length && frames[k + 1].at <= t) k++; n.push(frames[k].file) }
  while (n.length < s.least * FPS) n.push(n.at(-1)); for (let i = 0, j; i < n.length; i = j) { j = i; while (n[j] === n[i]) j++; list.push(`file '${n[i]}'`, `duration ${((j - i) / FPS).toFixed(5)}`) } list.push(`file '${n.at(-1)}'`)
  writeFileSync(to + '.txt', list.join('\n')); ff('-f', 'concat', '-safe', '0', '-i', to + '.txt', '-vf', `fps=${FPS},scale=${w}:1080,setsar=1`, '-t', (n.length / FPS).toFixed(3), ...ENC, '-crf', '16', to); return n.length / FPS
}
async function cut(page, close) {
  const parts = []; for (const [i, s] of shots.entries()) {
    const two = s.reels.length === 2, films = s.reels.map((f, k) => { const to = join(tmp, `${i}-${k}.mp4`); reel(s, f, to, two ? 960 : 1920); return to }), overs = s.caption.map((_, k) => join(tmp, `${i}-${k}.png`)), to = join(tmp, `${i}.mp4`)
    for (const [k, [w]] of s.caption.entries()) await plate(page, overs[k], { caption: w, wide: two })
    const when = s.turns.map((t, k) => `gte(t,${t.toFixed(3)})${k + 1 < s.turns.length ? `*lt(t,${s.turns[k + 1].toFixed(3)})` : ''}`)
    if (s.cuts.length) { const f = join(tmp, `${i}-cut.png`); await plate(page, f, { cut: `${Math.round(s.cuts.reduce((n, c) => n + c[2], 0) / 1000)} seconds of waiting, cut short here` }); overs.push(f); when.push(`between(t,${Math.max(0, s.seam - 1).toFixed(3)},${(s.seam + 3).toFixed(3)})`) }
    if (s.early) { const f = join(tmp, `${i}-early.png`); await plate(page, f, { cut: 'This page was read live earlier today' }); overs.push(f); when.push(`between(t,${s.turns[1].toFixed(3)},${(s.turns[1] + 4.500).toFixed(3)})`) }
    const base = two ? '[0][1]hstack[v];[v]drawbox=x=957:y=0:w=6:h=1080:color=0xf6ecd9:t=fill[l0]' : '[0]null[l0]', lay = when.map((w, k) => `[l${k}][${films.length + k}]overlay=enable='${w}'${k + 1 < when.length ? `[l${k + 1}]` : ''}`).join(';')
    ff(...films.flatMap((f) => ['-i', f]), ...overs.flatMap((f) => ['-i', f]), '-filter_complex', `${base};${lay}`, ...ENC, '-crf', '16', to); parts.push(to)
  }
  const end = join(tmp, 'end.png'), endFilm = join(tmp, 'end.mp4'); await plate(page, end, { card: true, caption: close }); ff('-loop', '1', '-t', '6', '-i', end, '-vf', 'setsar=1', ...ENC, '-crf', '16', endFilm); parts.push(endFilm)
  writeFileSync(join(tmp, 'all.txt'), parts.map((p) => `file '${p}'`).join('\n'))
  const made = join(tmp, 'made.mp4'); for (const crf of [21, 24, 27, 30, 33]) { ff('-f', 'concat', '-safe', '0', '-i', join(tmp, 'all.txt'), ...ENC, '-crf', String(crf), '-movflags', '+faststart', made); if (statSync(made).size < MOST) break }
  if (statSync(made).size >= MOST) throw new Error('over 10 MB even at the smallest setting'); ff('-i', made, '-c', 'copy', '-movflags', '+faststart', target)
}

// ---------- the minute ----------
let failed = false
try {
  let base = arg('app')?.replace(/\/+$/, ''), back = null
  if (!LIVE) { const port = await free(), env = { ...process.env, PORT: port, AI: 'off' }; delete env.CONVEX_URL; srv = spawn('node', ['server.js'], { cwd: ROOT, env, stdio: 'ignore' }); base = `http://localhost:${port}`; await until('our server', () => fetch(base).then((r) => r.ok)); back = fakeConvex({ status: { hedra: true }, slow: 1600, answer: (r) => ({ reply: 'A smaller sofa.', changes: [{ do: 'swap', id: r.items.find((i) => i.type === 'sofa').id, sku: 'SF-102', why: 'Leaves more floor.' }], cannot: [] }) }) }
  browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--disable-renderer-backgrounding', '--disable-background-timer-throttling', '--disable-backgrounding-occluded-windows'] })
  if (LIVE) spend()
  const a = await person(base, back, WIDE, '/?showroom'); if (!(await a.text('#linkbtn'))) throw new Error('this app is not connected to Convex, so there is nothing to film')

  await shot('1 the house and the line', 4, [a], [['Will that sofa fit? Find out before you buy it.', 0]], async () => { { const b = await a.page.locator('#linkbtn').boundingBox(); await a.glide([b.x + b.width / 2, b.y + b.height / 2], 1500) } await wait(2200) })
  await shot('2 one that fits', 14, [a], [], async () => { const r = await a.show('fits', /^Fits/); await wait(6000); await a.press('[data-link=keep]'); await a.settled(); await wait(800); return { cuts: [r.waited], early: r.early, caption: [[r.typed ? 'Reading links is off here, so type the size.' : LIVE ? 'Paste a link from a real shop.' : 'A sofa from a made-up shop.', 0], [r.typed ? 'It fits.' : 'Firecrawl got its size and price from the page. It fits.', r.waited[1]]] } })
  await shot('3 one that does not', 15, [a], [], async () => {
    const r = await a.show('no', /^Doesn’t fit/); await wait(5200); if (!(await a.page.locator('[data-link=spot]').isVisible())) return { cuts: [r.waited], early: r.early, caption: [['Now a bigger one.', 0], ['It doesn’t fit. The app says why, and shows where.', r.waited[1]]] }
    const t = Date.now(); await a.press('[data-link=spot]'); await until('the other spot', async () => /^Fits/.test(await a.text('#linkcard'))); const t2 = Date.now(); await a.settled(); await wait(3200)
    return { cuts: [r.waited], early: r.early, caption: [['Now a bigger one.', 0], ['It doesn’t fit. The app says why, and shows where.', r.waited[1]], ['Is there another spot for it?', t], ['Yes. This one works.', t2]] }
  })
  if (await a.page.locator('[data-link=back]').isVisible()) await a.press('[data-link=back]'); else await a.press('#linkcard .x')
  await a.settled()
  await shot('4 a page without the whole size', 7, [a], [], async () => { const r = await a.show('ask', /^How big is it/); await wait(5000); return { cuts: [r.waited], early: r.early, caption: [['And if the page leaves a size out?', 0], ['The app asks you. It doesn’t guess.', r.waited[1]]] } })
  await a.press('#linkcard .x'); await a.settled()

  await a.press('#share'); await until('the link', async () => /copied|Copy the link/.test(await a.text('#share-said'))); const link = await a.page.inputValue('#sharelink'); await a.page.keyboard.press('Escape'); await a.page.setViewportSize(HALF); await a.settled()
  const b = await person('', back, HALF, link); for (const p of [a, b]) { await p.page.evaluate(() => { const h = window.__house; h.focusRoom(h.floors.flatMap((f) => f.rooms).find((r) => r.room.name === 'Living room').room.id) }); await wait(80); await p.settled() }
  await shot('5 two windows, one house', 12, [a, b], [['Share the link. Move a chair in one window…', 0]], async () => {
    const was = await a.piece('armchair'), from = await a.where(was.id), by = await a.page.evaluate((id) => { // the farthest free place, up to 1.8 m away, so that the move is easy to see
      const r = Core.roomsOf(window.__house.house).find((r) => r.name === 'Living room'), i = r.items.find((i) => i.id === id); let best = [-.5, .4], far = 0
      for (let x = -1.8; x <= 1.8; x += .2) for (let z = -1.8; z <= 1.8; z += .2) { const d = Math.hypot(x, z); if (d > far && d <= 1.8 && !Core.land(r, id, { x: i.x + x, z: i.z + z }).why) { best = [x, z]; far = d } } return best }, was.id), to = await a.where(was.id, ...by); await a.glide(from, 900); await a.page.mouse.down(); await wait(60); await a.page.mouse.up(); await wait(700); await a.settled(); const p = await a.where(was.id); await a.glide(p, 200); await a.page.mouse.down(); await a.glide([p[0] + to[0] - from[0], p[1] + to[1] - from[1]], 2200); await a.page.mouse.up()
    await until('the move in the other window', async () => { const [x, y] = [await a.piece('armchair'), await b.piece('armchair')]; return Math.hypot(x.x - was.x, x.z - was.z) > .2 && Math.hypot(x.x - y.x, x.z - y.z) < .02 }); const t = Date.now(); await b.settled(); await wait(4200)
    return { caption: [['Share the link. Move a chair in one window…', 0], ['…and it moves in the other. Convex keeps them in step.', t]] }
  })
  await a.page.setViewportSize(WIDE); await a.page.keyboard.press('Escape'); await a.settled(); await a.press('#orb'); await wait(400); let ask = !/AI is off here/.test(await a.text('#lrun'))
  if (ask) await shot('6 Ask', 9, [a], [['Or ask for a change. Whatever the AI suggests has to fit too.', 0]], async () => {
    const before = await a.piece('sofa'); await a.page.locator('#say').pressSequentially('Swap the sofa for a smaller one', { delay: 45 }); await a.press('#go'); const t0 = Date.now()
    const said = await until('an answer from Ask', async () => (await a.page.evaluate(() => !!document.querySelector('#lampline.fail'))) ? 'failed' : (await a.piece('sofa')).id !== before.id && 'done', 120000); if (said === 'failed') throw new Error('Ask gave no answer: ' + await a.text('#lrun')); const t1 = Date.now(); await a.settled(); await wait(2200); return { cuts: [[t0, t1]] }
  }); else console.log('  left out: Ask is off here')
  for (const p of [a, b]) if (p.faults.length) throw new Error('the page had errors: ' + p.faults.join('; '))

  const n = LIVE ? measured() : '', page = await (await browser.newContext({ viewport: PLATE })).newPage(); await cut(page, n && [n, arg('words')].filter(Boolean).join('\n'))
  const s1 = await person(base, back, { width: 1280, height: 800 }, '/?showroom'); await s1.show('fits', /^Fits/); await wait(1500); await s1.page.evaluate(() => document.querySelector('#film-pointer').remove()); await s1.page.screenshot({ path: join(out, LIVE ? 'shot.jpg' : 'rehearsal.jpg'), type: 'jpeg', quality: 88 }) // the same link, read a minute ago, so no new reading
  const s = Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', target], { encoding: 'utf8' })); console.log(`${target}: ${s.toFixed(1)} s, ${(statSync(target).size / 1e6).toFixed(1)} MB${LIVE ? '' : '. A rehearsal, not the film'}`); if (s > 75) console.log('Longer than the script allows (60 s, 75 at most): shorten a shot before you use it.')
} catch (e) { failed = true; console.error('FAILED ' + e.message) } finally { await browser?.close(); srv?.kill(); rmSync(tmp, { recursive: true, force: true }) }
process.exit(failed ? 1 : 0)
