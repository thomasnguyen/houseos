// Plays the landing page (docs/design/15-landing.md) as a visitor does and checks it: what loads when, the film from start to rest, off screen, the beats, the clips,
// the keyboard, the stills, the front door, a line that fails, and the same page from a plain file server. AI off, its own servers, four browsers at once. Under a minute.
//   node tools/play-landing.mjs [--only <word in a part's name>]
import { spawn } from 'node:child_process'
import { cpSync, mkdirSync, mkdtempSync } from 'node:fs'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright-core'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..'), only = process.argv.includes('--only') ? process.argv[process.argv.indexOf('--only') + 1] : '', wait = (ms) => new Promise((r) => setTimeout(r, ms))
const free = () => new Promise((ok) => { const s = createServer().listen(0, () => { const p = s.address().port; s.close(() => ok(p)) }) }), port = await free(), plain = await free()
const started = [spawn('node', ['server.js'], { cwd: ROOT, env: { ...process.env, PORT: port, AI: 'off' }, stdio: 'ignore' })]
// the public copy: web/ with three.js beside it, handed out by a server that knows nothing
const copy = mkdtempSync(join(tmpdir(), 'public-')); cpSync(join(ROOT, 'web'), copy, { recursive: true }); for (const f of ['build/three.module.min.js', 'examples/jsm/loaders/GLTFLoader.js', 'examples/jsm/utils/BufferGeometryUtils.js']) { mkdirSync(dirname(join(copy, 'vendor/three', f)), { recursive: true }); cpSync(join(ROOT, 'node_modules/three', f), join(copy, 'vendor/three', f)) }
started.push(spawn('python3', ['-m', 'http.server', String(plain), '--bind', '127.0.0.1', '-d', copy], { stdio: 'ignore' }))
const base = `http://localhost:${port}`, STATIC = `http://127.0.0.1:${plain}`, GPU = ['--use-angle=metal', '--enable-gpu'], kb = (n) => (n / 1024).toFixed(0) + ' KB', settled = "canvas[data-settled='1']"
let fails = 0, passed = 0
const ok = (name, pass, note = '') => { if (pass) passed++; else fails++; console.log((pass ? '  ok  ' : '  FAILED ') + name + (note ? ': ' + note : '')) }

async function visit(browser, size = '1440x900', opts = {}, may = /$^/) { // may: failures this visit is about
  const [width, height] = size.split('x').map(Number), p = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: width < 600 ? 2 : 1, ...opts }); p.got = []
  p.on('pageerror', (e) => ok('no page error', false, e.message)); p.on('response', async (r) => { const url = r.url().replace(base, '').replace(STATIC, ''); if (r.status() >= 400 && !may.test(url)) ok('every file is there', false, `${r.status()} ${url}`); const g = { url, bytes: 0 }; p.got.push(g); try { g.bytes = (await r.body()).length } catch {} }); return p
}
const drawn = (p, ms = 1000) => p.evaluate(async (ms) => { const s = window.__view.stat, n = s.frames; await new Promise((r) => setTimeout(r, ms)); return s.frames - n }, ms) // every frame the house asked for, drawn or not
const playing = (p, timeout = 30000) => p.waitForFunction(() => window.__film && document.querySelector('#stage.playing'), null, { timeout }), film = (p) => p.evaluate(() => window.__film.time)
const atRest = (p, timeout = 30000) => p.waitForFunction(() => document.querySelector("#stage.rest canvas[data-settled='1']"), null, { timeout }), see = (p, id) => p.evaluate((id) => document.getElementById(id).scrollIntoView({ behavior: 'instant' }), id)

const PARTS = {
  // ---------- on a line of 9 Mbit/s with 60 ms each way (a good phone line), then 4 and 150 (a poor one) ----------
  'first load': async (b) => { for (const [mbit, lag] of [[9, 60], [4, 150]]) {
    const p = await visit(b), cdp = await p.context().newCDPSession(p), asked = {}; await cdp.send('Network.enable'); await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: lag, downloadThroughput: mbit * 1e6 / 8, uploadThroughput: 1e6 / 8 })
    await p.addInitScript(() => Object.defineProperty(navigator, 'connection', { get: () => undefined })) // Chrome would call the slow line 3G and ask first; this part times the film itself
    const t0 = Date.now(); p.on('request', (r) => { const k = /three\.module/.test(r.url()) ? 'three' : /\.pack/.test(r.url()) ? 'pack' : /\.glb/.test(r.url()) ? 'glb' : ''; if (k) asked[k] ??= Date.now() - t0 }); await p.goto(base + '/landing.html', { waitUntil: 'commit' })
    const paint = await p.evaluate(() => new Promise((done) => { const o = {}; new PerformanceObserver((l) => { for (const e of l.getEntries()) if (e.name === 'first-contentful-paint') o.fcp = Math.round(e.startTime) }).observe({ type: 'paint', buffered: true }); new PerformanceObserver((l) => { for (const e of l.getEntries()) { o.lcp = Math.round(e.startTime); o.what = e.url ? e.url.split('/').pop() : e.element?.tagName } }).observe({ type: 'largest-contentful-paint', buffered: true }); setTimeout(() => done(o), 2500) }))
    ok(`${mbit} Mbit/s: the words do not wait for the house`, paint.fcp < asked.three && paint.fcp < 1000, `words at ${paint.fcp} ms, the largest paint (${paint.what}) at ${paint.lcp} ms, three.js first asked for at ${asked.three} ms`)
    await playing(p, 60000); const t = Date.now() - t0; ok(`${mbit} Mbit/s: the film starts by itself`, !asked.glb, `${(t / 1000).toFixed(1)} s after the address was opened; ${kb(p.got.reduce((a, g) => a + g.bytes, 0))} in ${p.got.length} requests by then`); await p.close()
  } },
  // ---------- the whole film, and the live house after it ----------
  'the film': async (b) => {
    const p = await visit(b); await p.goto(base + '/landing.html'); await playing(p); const t0 = Date.now(); await p.waitForTimeout(3000)
    ok('it plays in real time', Math.abs(await film(p) - 3000) < 400, `${Math.round(await film(p))} ms of film after 3000 ms`); await atRest(p)
    ok('it ends and rests', /A sample house/.test(await p.textContent('#now')) && await p.getAttribute('#pp', 'aria-label') === 'Play the film again', `still ${((Date.now() - t0) / 1000).toFixed(1)} s after it began`)
    for (let k = 0; k < 4; k++) { await p.screenshot({ fullPage: true, type: 'jpeg' }); await p.setViewportSize({ width: 1440, height: k % 2 ? 900 : 3000 }) } await atRest(p, 8000).then(() => ok('a window that changes size quickly at rest gets its house back', true), () => ok('a window that changes size quickly at rest gets its house back', false))
    ok('nothing draws at rest', await drawn(p, 2000) === 0, 'frames asked for in two seconds: 0'); ok('nothing on the page moves by itself', await p.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running').length === 0))
    ok('the film took its things away', await p.evaluate(() => { let n = 0; window.__view.scene.traverse((o) => { if (o.isPoints) n++ }); return n === 0 && Math.abs(window.__view.camera.fov - 24) < .01 && !document.querySelector('.size') }))
    const d0 = await p.evaluate(() => window.__view.view.dist); await p.mouse.move(1000, 450); await p.mouse.wheel(0, 400); await p.waitForTimeout(500); ok('the wheel over the house scrolls the page and never zooms', await p.evaluate(() => scrollY) > 100 && await p.evaluate(() => window.__view.view.dist) === d0); await p.evaluate(() => scrollTo(0, 0)); await p.waitForTimeout(600)
    const az = await p.evaluate(() => window.__view.view.az); await p.mouse.move(1000, 450); await p.mouse.down(); await p.mouse.move(1100, 450, { steps: 8 }); await p.mouse.up(); await p.waitForTimeout(200); ok('a drag turns the house', Math.abs(await p.evaluate(() => window.__view.view.az) - az) > 2); await atRest(p)
    let named = ''; for (const [x, y] of [[980, 560], [1000, 600], [1040, 520], [960, 300], [1000, 250]]) { await p.mouse.move(x, y); await p.mouse.move(x + 2, y + 1); await p.waitForTimeout(250); if (await p.locator('#hint.on').count()) { named = await p.textContent('#hint'); await p.mouse.click(x + 2, y + 1); break } }
    await p.waitForURL(/focus=room/, { timeout: 10000 }).catch(() => {}); await p.locator(settled).waitFor({ timeout: 60000 }); ok('a room is named under the pointer, and a tap opens it in the showroom', /^Open the/.test(named) && /\/\?focus=room:/.test(p.url()), `“${named}” → ${decodeURIComponent(p.url().replace(base, ''))}`); await p.close()
  },
  // ---------- away and back, pause, the beats, a resize, again ----------
  'stopping': async (b) => {
    const p = await visit(b); await p.goto(base + '/landing.html'); await playing(p); await p.waitForTimeout(1500); await see(p, 'change'); await p.waitForTimeout(500)
    const t1 = await film(p), n = await drawn(p); ok('scrolled away: it holds and not one frame is asked for', n === 0 && t1 === await film(p), `held at ${Math.round(t1)} ms`)
    await p.evaluate(() => { const d = document.documentElement; for (let k = 0; k < 3; k++) { scrollTo(0, d.scrollHeight); d.getBoundingClientRect(); scrollTo(0, 0) } }); await p.waitForTimeout(700); ok('back in view: it goes on from there', await film(p) > t1 && await p.locator('#stage.playing').count() === 1)
    await p.click('#pp'); await p.waitForTimeout(200); const h = await film(p); await p.locator(settled).waitFor({ timeout: 9000 }); ok('pause holds the frame, then nothing draws', h === await film(p) && await drawn(p, 800) === 0 && await p.getAttribute('#pp', 'aria-label') === 'Play the film'); await p.click('#pp'); await p.waitForTimeout(300); ok('play goes on', await film(p) > h)
    await p.click('.beat[data-at="2"]'); await p.waitForTimeout(400); const tb = await film(p), pull = await p.evaluate(() => window.__film.T.pull); ok('a beat jumps the film there', tb >= pull && tb < pull + 1500); await p.setViewportSize({ width: 1100, height: 760 }); await atRest(p); ok('a resize while it plays still ends at rest', await drawn(p) === 0)
    await p.click('.beat[data-at="3"]'); await p.waitForTimeout(500); ok('a beat at rest plays the film again from there', await p.evaluate(() => !window.__film.over && window.__film.time >= window.__film.T.dark)); await atRest(p)
    await p.click('#pp'); await p.waitForTimeout(500); ok('“Play the film again” does', await p.evaluate(() => !window.__film.over && window.__film.time < 2000)); await p.click('.beat[data-at="3"]'); await p.waitForFunction(() => window.__film.over, null, { timeout: 9000 }); await see(p, 'change'); await p.waitForTimeout(250); ok('scrolled away as it ends: even the soft shadows wait', await drawn(p) === 0); await p.evaluate(() => scrollTo(0, 0)); await atRest(p); await p.close()
  },
  // ---------- the clips, the pictures, the keyboard ----------
  'below': async (b) => {
    const p = await visit(b); await p.goto(base + '/landing.html?end'); await p.waitForFunction(() => window.__film); await p.waitForTimeout(1200)
    ok('every picture down the page is in, without a scroll', await p.evaluate(() => [...document.images].filter((i) => i.checkVisibility()).every((i) => i.complete && i.naturalWidth > 0)), `${await p.evaluate(() => document.images.length)} pictures`); ok('no clip is fetched before it is in view', !p.got.some((g) => /\.mp4/.test(g.url)))
    const stops = []; for (let k = 0; k < 12; k++) { await p.keyboard.press('Tab'); stops.push(await p.evaluate(() => { const a = document.activeElement; return (a.getAttribute('aria-label') || a.textContent.trim().replace(/\s+/g, ' ').slice(0, 22)) + (a.matches(':focus-visible') ? '' : ' NO RING') })) }
    ok('the tab key reaches everything in order', stops[0] === 'Skip the film' && stops.at(-1) === 'Open the showroom' && !stops.some((s) => /NO RING/.test(s)), stops.join(' › '))
    await see(p, 'screen'); await p.waitForFunction(() => document.querySelector('#screen video')?.currentTime > .3, null, { timeout: 8000 }); ok('the first clip plays when it is in view', true); await p.waitForFunction(() => document.querySelector('#step-1').getAttribute('aria-selected') === 'true', null, { timeout: 12000 }); ok('the second follows it', true)
    await p.focus('#step-1'); await p.keyboard.press('ArrowDown'); await p.waitForFunction(() => document.querySelector('#screen video')?.src.includes('ask') && document.querySelector('#screen video').currentTime > .2); ok('an arrow key chooses the next', await p.evaluate(() => document.activeElement.id === 'step-2')); await p.waitForFunction(() => document.querySelector('#screen video').ended, null, { timeout: 20000 }); ok('the last one stops on its last frame', await p.evaluate(() => document.querySelectorAll('#screen video').length === 1)); await p.close()
  },
  // ---------- the stills, and a house that will not load ----------
  'stills': async (b) => {
    for (const [name, path, opts] of [['less motion', '', { reducedMotion: 'reduce' }], ['saving data', '?light', {}], ['no WebGL', '?no3d', {}]]) for (const size of ['1440x900', '390x844']) {
      const p = await visit(b, size, opts); await p.goto(base + '/landing.html' + path); await p.waitForTimeout(700); const button = await p.locator('#pp').isVisible()
      ok(`${name}, ${size}: a still and no 3D`, await p.locator('img.still').isVisible() && !p.got.some((g) => /three|house\.(js|pack)|core\.js|\.glb|\.mp4/.test(g.url)) && button === (path !== '?no3d') && await p.evaluate(() => document.getAnimations().every((a) => a.playState !== 'running')), `${p.got.length} requests, ${kb(p.got.reduce((a, g) => a + g.bytes, 0))}`)
      if (name === 'less motion' && size === '1440x900') { await p.click('#pp'); await playing(p); ok('less motion: the film plays when it is asked for', true) } await p.close()
    }
    { const p = await visit(b, '1440x900', {}, /pack/); await p.route(/house\.pack/, (r) => r.abort()); await p.goto(base + '/landing.html'); await playing(p); ok('without the one compressed file the models come one by one', p.got.some((g) => /\.glb/.test(g.url))); await p.close() }
    { const p = await visit(b, '1440x900', {}, /./); await p.route(/house\.js|pack/, (r) => r.abort()); await p.goto(base + '/landing.html'); await p.waitForSelector('#stage.plain'); ok('a house that will not load leaves the lit picture, the words and the way in', await p.locator('img.still').isVisible() && await p.locator('.say .go').isVisible() && !await p.locator('#pp').isVisible()); await p.close() }
  },
  // ---------- the front door, from both servers. A browser that a tool drives is let through, so this one says it is not ----------
  'the front door': async (b, human) => {
    { const p = await visit(b); await p.goto(base + '/'); await p.waitForTimeout(500); ok('a tool on the bare address gets the showroom', !/landing/.test(p.url())); await p.close() }
    for (const [who, at] of [['our server', base], ['a plain file server', STATIC]]) {
      const p = await visit(human, '1440x900', {}, /api\/health/); await p.goto(at + '/'); await p.waitForURL(/landing\.html$/, { timeout: 8000 }); await playing(p); ok(`${who}: a visitor on the bare address sees the landing page, and the film plays`, true)
      await p.click('.say .go'); await p.waitForURL(/\?showroom$/, { timeout: 8000 }); await p.locator(settled).waitFor({ timeout: 60000 }); await p.waitForTimeout(300); ok(`${who}: one click opens the showroom, and it stays`, /\/\?showroom$/.test(p.url()) && await p.evaluate(() => !!document.querySelector('#dock'))); await p.goBack(); await p.waitForURL(/landing\.html/, { timeout: 8000 }); ok(`${who}: Back returns to the landing page`, true)
      for (const a of ['/?focus=room:Kitchen', '/?bare', '/#room=Kitchen']) { await p.goto('about:blank'); await p.goto(at + a); await p.waitForTimeout(400); ok(`${who}: ${a} is kept`, p.url() === at + a) }
      if (at === STATIC) { await p.goto(at + '/landing.html'); await see(p, 'screen'); await p.waitForFunction(() => document.querySelector('#screen video')?.currentTime > .3, null, { timeout: 8000 }); ok(`${who}: the clips play`, true) }
      await p.goto(at + '/landing.html'); await p.evaluate(() => { location.href = './' }); await p.waitForTimeout(700); ok(`${who}: a bare link from inside the site opens the showroom`, !/landing/.test(p.url())); await p.close()
    }
  },
}
const browsers = []
try {
  for (const u of [base, STATIC]) for (let i = 0; ; i++) { try { if ((await fetch(u)).ok) break } catch {} if (i > 80) throw new Error('server did not start: ' + u); await wait(100) }
  { const r = await fetch(base + '/landing/clips/room-wide.mp4', { headers: { range: 'bytes=0-99' } }), tail = await fetch(base + '/landing/clips/room-wide.mp4', { headers: { range: 'bytes=-10' } }), past = await fetch(base + '/landing/clips/room-wide.mp4', { headers: { range: 'bytes=999999999-' } }); ok('our server answers a part of a clip, as Safari asks for it', r.status === 206 && (await r.arrayBuffer()).byteLength === 100 && r.headers.get('content-type') === 'video/mp4' && (await tail.arrayBuffer()).byteLength === 10 && past.status === 416, r.headers.get('content-range')) }
  const list = Object.entries(PARTS).filter(([n]) => n.includes(only)); let next = 0
  await Promise.all([0, 1, 2, 3].map(async () => { while (next < list.length) { const [name, f] = list[next++], b = await chromium.launch({ channel: 'chrome', headless: true, args: GPU }), human = await chromium.launch({ channel: 'chrome', headless: true, args: [...GPU, '--disable-blink-features=AutomationControlled'] }); browsers.push(b, human); try { await f(b, human) } catch (e) { ok(name, false, e.message.split('\n')[0] + ' ' + (e.stack || '').split('\n').find((l) => /play-landing/.test(l))?.trim()) } await b.close(); await human.close() } }))
} finally { for (const b of browsers) await b.close().catch(() => {}); for (const s of started) s.kill() }
console.log(fails ? `${fails} FAILED, ${passed} passed` : `all ${passed} passed`); process.exit(fails ? 1 : 0)
