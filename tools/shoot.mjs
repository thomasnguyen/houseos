// Starts this checkout's server on a free port, takes every picture in tools/shots.json, fails on any page error.
//   node tools/shoot.mjs --out <dir> [--only name,name] [--size 390x844,1440x900]
// Steps: {click}, {hover}, {key}, {type: text into what has the focus}, {fill:[sel,text]}, {upload:[sel,file]}, {drag:[x1,y1,x2,y2,ms]},
// {waitFor}, {wait: ms}, {eval}, {shot: suffix}. "under": this step only in a window no wider than this.
// "sizes" instead of "size": the same shot at each of them, saved as <name>-<size>.png (docs/design/pictures/14-b-* have the same names, as .jpg).
// "reduced": the visitor asked for less motion.
// In the showroom, by the name or sku of a piece: {pick: name} taps it, {carry: [name, dx, dz, ms]} drags it that many metres and
// lets go; {carry: [..., "hold"]} keeps it in the hand.
// "ask": a request to the lamp is answered in the browser's place by tools/ask-stub.mjs: {"name": a saved conversation}, {"error": [status, code, words]}, {"offline": true}, "ms": wait first,
// "ai": false for a server without AI. {send: words} opens the lamp, types and sends; {answered: true} waits until the answer is in and the house stands still.
// "live": a house that can be shared and links that can be read, played by tools/convex-stub.mjs: {} or {"status": {...}}. {paste: which of its pages} asks about a link and waits for the answer.
// "touch": the page is held in a hand. "blocked": the browser keeps nothing (no localStorage).
// "no3d": a browser that cannot draw the house. "nojs": one that runs no scripts.
// "block": a pattern of addresses that fail to load, for pictures of what happens then.
// "film": seconds → also saves <name>-strip.jpg, frames read left to right, for anything that moves. "play": steps that run while the film does. "clip": [x, y, w, h], the part of the page to film. "every": n → every nth frame, six across, for a move that is over in a moment.
import { spawn, execFileSync } from 'node:child_process'
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright-core'
import { stub } from './ask-stub.mjs'
import { fakeConvex } from './convex-stub.mjs'
import { evenly, film } from './film.mjs'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const arg = (k) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : undefined }
const out = resolve(arg('out') ?? '/tmp/house-shots'), only = arg('only')?.split(','), sizes = arg('size')?.split(',')
mkdirSync(out, { recursive: true })
const port = await new Promise((ok) => { const s = createServer().listen(0, () => { const p = s.address().port; s.close(() => ok(p)) }) })
// AI is off here, so pictures never cost money or wait on a network. --ai turns it on for a film of a real request.
const srv = spawn('node', ['--env-file-if-exists=.env.local', 'server.js'], { cwd: ROOT, env: { ...process.env, PORT: port, CONVEX_URL: '', ...(process.argv.includes('--ai') ? {} : { AI: 'off' }) }, stdio: 'ignore' })
const base = `http://localhost:${port}`, bad = [], t0 = Date.now(), min = () => ((Date.now() - t0) / 6e4).toFixed(1), busy = new Set()
let browser, left = 0
// Stopped from outside: the factory gives this check so many minutes, then sends SIGTERM. Left to itself Playwright answers that by closing Chrome, and every shot after it fails with "browser has been closed", as if a page had killed it.
process.on('SIGTERM', () => { bad.push(`STOPPED FROM OUTSIDE (SIGTERM) after ${min()} min, at ${[...busy].join(', ') || 'the start'}, ${left} shots not finished. Chrome and the page did not fail: the run needs more time than it was given`); writeFileSync(join(out, 'faults.json'), JSON.stringify(bad, null, 2)); console.log(bad.join('\n')); srv.kill(); process.exit(143) }) // Playwright takes Chrome down as the process ends
try {
  for (let i = 0; ; i++) {
    try { if ((await fetch(base)).ok) break } catch {}
    if (i > 60) throw new Error('server did not start')
    await new Promise((r) => setTimeout(r, 250))
  }
  browser = await chromium.launch({ channel: 'chrome', headless: true, handleSIGTERM: false, args: ['--use-angle=metal', '--enable-gpu'] })
  const take = async (s) => {
    busy.add(s.name)
    const [width, height] = s.size.split('x').map(Number)
    const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: width < 600 ? 2 : 1, ...(s.nojs ? { javaScriptEnabled: false } : {}), ...(s.touch && width < 1024 ? { hasTouch: true } : {}) })
    if (s.ask) await stub(page, () => s.ask, { ai: s.ask.ai !== false })
    if (s.live) await fakeConvex({ slow: 300, ...s.live }).give(page)
    if (s.blocked) await page.addInitScript(() => Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('no', 'SecurityError') } }))
    page.on('pageerror', (e) => bad.push(`${s.name}: ${e.message}`))
    if (s.reduced) await page.emulateMedia({ reducedMotion: 'reduce' })
    if (s.no3d) await page.addInitScript(() => { const g = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (t, ...a) { return /webgl/.test(t) ? null : g.call(this, t, ...a) } })
    if (s.block) await page.route(new RegExp(s.block), (r) => r.abort()) // a file that never arrives
    try {
      await page.goto(base + s.path, { waitUntil: 'load' })
      await page.waitForTimeout(s.settle ?? 2500)
      const spot = (n, o) => page.evaluate(([n, o]) => { const h = window.__house, r = window.Core.findRoom(h.house, h.focus.room).room; return h.whereIs(r.items.find((i) => i.name === n || i.sku === n).id, ...o) }, [n, o])
      const run = async (steps) => { for (const t of steps ?? []) { if (t.under && width > t.under) continue
        if (t.pick) await page.mouse.click(...await spot(t.pick, [.5]))
        if (t.carry) { const [n, dx, dz, ms, hold] = t.carry, a = await spot(n, [.3]), b = await spot(n, [.3, dx, dz]), k = Math.max(8, Math.round(ms / 16)), t0 = Date.now(); await page.mouse.move(...a); await page.mouse.down(); for (let j = 1; j <= k; j++) { const u = j / k, e = u * u * (3 - 2 * u); await page.mouse.move(a[0] + (b[0] - a[0]) * e, a[1] + (b[1] - a[1]) * e); await page.waitForTimeout(Math.max(0, t0 + ms * u - Date.now())) } if (!hold) await page.mouse.up() }
        if (t.click) await page.locator(t.click).first().click()
        if (t.hover) await page.locator(t.hover).first().hover()
        if (t.key) await page.keyboard.press(t.key)
        if (t.type) await page.keyboard.type(t.type, { delay: 8 })
        if (t.fill) await page.locator(t.fill[0]).first().fill(t.fill[1])
        if (t.upload) await page.locator(t.upload[0]).first().setInputFiles(join(ROOT, t.upload[1]))
        if (t.drag) { const [a, b, c, d, ms = 190] = t.drag, k = Math.round(ms / 16), t0 = Date.now(); await page.mouse.move(a, b); await page.mouse.down(); for (let j = 1; j <= k; j++) { await page.mouse.move(a + (c - a) * j / k, b + (d - b) * j / k); await page.waitForTimeout(Math.max(0, t0 + ms * j / k - Date.now())) } await page.mouse.up() }
        if (t.send) { if (!await page.locator('#say').isVisible()) await page.locator('#orb').click(); await page.locator('#say').fill(t.send); await page.waitForTimeout(150); await page.locator('#go').click() }
        if (t.answered) { await page.waitForFunction(() => { const on = (e) => !!e && e.checkVisibility({ visibilityProperty: true }); return document.querySelector('#lampline.fail') || on(document.querySelector('.lways')) || (on(document.querySelector('#anscard')) && /^(Changed|Nothing)/.test(document.querySelector('#ans-title').textContent)) }, null, { timeout: 60000 }); await page.waitForTimeout(400); await page.locator("canvas[data-settled='1']").waitFor({ timeout: 30000 }) }
        if (t.paste) { if (!await page.locator('#linkline').isVisible()) await page.locator('#linkbtn').click(); await page.locator('#url').fill('https://www.nice-sofas.example.com/p/' + t.paste); await page.locator('.go-fit').click(); await page.waitForFunction(() => { const c = document.querySelector('#linkcard'); return c.checkVisibility() && !/^Reading/.test(c.innerText.trim()) }, null, { timeout: 20000 }); await page.waitForTimeout(400); await page.locator("canvas[data-settled='1']").waitFor({ timeout: 30000 }) }
        if (t.waitFor) await page.locator(t.waitFor).first().waitFor({ timeout: 90000 })
        if (t.eval) await page.evaluate(t.eval)
        if (t.shot) await page.screenshot({ path: join(out, `${s.name}-${t.shot}.png`) })
        await page.waitForTimeout(t.wait ?? 500)
      } }
      await run(s.steps)
      if (s.film && !s.clip) { // the frames the browser showed, twelve of them, evenly apart
        const f = await film(page), playing = run(s.play); await page.waitForTimeout(s.film * 1000); await playing; const seen = await f.stop(), dir = mkdtempSync(join(tmpdir(), 'cut-')), cols = width < 600 ? 6 : 3
        evenly(seen, 12, 0, s.film * 1000).forEach((x, k) => copyFileSync(x.file, join(dir, `${String(k).padStart(2, '0')}.jpg`)))
        execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', join(dir, '%02d.jpg'), '-vf', `scale=${width < 600 ? 340 : 640}:-1,tile=${cols}x${12 / cols}`, '-frames:v', '1', join(out, `${s.name}-strip.jpg`)])
      } else if (s.film) {
        const dir = mkdtempSync(join(tmpdir(), 'film-')), end = Date.now() + s.film * 1000
        let n = 0; const playing = run(s.play)
        while (Date.now() < end) await page.screenshot({ path: join(dir, `${String(n++).padStart(4, '0')}.jpg`), type: 'jpeg', quality: 80, ...(s.clip ? { clip: { x: s.clip[0], y: s.clip[1], width: s.clip[2], height: s.clip[3] } } : {}) })
        await playing; if (s.clip) console.log(`${s.name}: ${n} frames in ${s.film} s`); const pick = s.every ?? Math.max(1, Math.floor(n / 12)), cols = s.every || width < 600 ? 6 : 3, rows = s.every ? Math.ceil(n / pick / cols) : width < 600 ? 2 : 4
        execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', join(dir, '%04d.jpg'), '-vf', `select=not(mod(n\\,${pick})),scale=${s.every || width < 600 ? 340 : 640}:-1,tile=${cols}x${rows}`, '-frames:v', '1', join(out, `${s.name}-strip.jpg`)])
      }
      if (!JSON.stringify([s.steps ?? [], s.play ?? []]).match(/hover|carry/)) await page.mouse.move(width / 2, 2) // nothing under the pointer in a still
      const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
      if (wide > 1) bad.push(`${s.name}: page scrolls sideways by ${wide}px`)
      await page.screenshot({ path: join(out, `${s.name}.png`) })
      console.log(`shot ${s.name}`)
    } catch (e) { bad.push(`${s.name}: ${e.message.split('\n')[0]}`) }
    await page.close(); busy.delete(s.name); left--
  }
  // stills five at a time, for most of a still is waiting; films one by one, so nothing else steals their frames
  const all = JSON.parse(readFileSync(join(ROOT, 'tools/shots.json'), 'utf8')).filter((s) => !only || only.includes(s.name)).flatMap((s) => (s.sizes ? s.sizes.map((size) => ({ ...s, size, name: `${s.name}-${size}` })) : s)).filter((s) => !sizes || sizes.includes(s.size))
  const stills = all.filter((s) => !s.film); left = all.length
  await Promise.all([0, 1, 2, 3, 4].map(async () => { while (stills.length) await take(stills.shift()) }))
  console.log(`stills done after ${min()} min`)
  for (const s of all.filter((s) => s.film)) await take(s)
  console.log(`${all.length} shots in ${min()} min`)
} catch (e) { bad.push(e.message) } finally { await browser?.close(); srv.kill() }
writeFileSync(join(out, 'faults.json'), JSON.stringify(bad, null, 2))
if (bad.length) { console.log(`FAULTS\n${bad.join('\n')}`); process.exit(1) }
