// Makes everything on the landing page that is a picture or a film of our own app, and the pictures of the page itself.
//   node tools/make-landing.mjs pack            the sample house's models in one compressed file, web/landing/house.pack (after any change to web/models or the sample house)
//   node tools/make-landing.mjs stills          web/landing/img: the resting house, the measurement, the living room
//   node tools/make-landing.mjs sofa            web/landing/img/sofa-*: one real sofa followed through the app, drawn by the showroom itself from the kept readings in convex/utils/examples.ts
//   node tools/make-landing.mjs share           web/landing/img/share.jpg, the picture a shared link shows (after stills)
//   node tools/make-landing.mjs tex             web/landing/tex: the haze in the film's light, copied from where it was delivered, and the page's grain, baked on the night colour
//   node tools/make-landing.mjs clips [room,swap] [wide,phone]    web/landing/clips: the showroom, recorded, AI off (needs ffmpeg). The third, ask, is filmed by tools/hands.mjs film: "clips ask" here would put back the older one, with the built-in planner
//   node tools/make-landing.mjs strip,pages     docs/design/pictures/18-build-*: the film in 24 frames, the page at five widths as a visitor passes through it, and its stills
//   node tools/make-landing.mjs scroll,leave    the track under a fast wheel and a thumb, and the way into the showroom, from the frames the browser showed
//   node tools/make-landing.mjs light           the phone turning and the lamps striking, close, one frame after another. BEFORE=http://localhost:8718 (another copy of the site, running) adds the side by side with it
//   node tools/make-landing.mjs watch           the film as it really plays, twelve frames a row a quarter of a second apart, in OUT
//   node tools/make-landing.mjs bench           how long the film's frames take, and how many are drawn at rest. Run it alone
// OUT=/tmp/x puts the pictures of the page somewhere else, CLIPS=/tmp/x the recordings. ONLY=1440x900 takes one size. Its own server on a free port. Pictures are JPEG.
import { execFileSync, spawn } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { crc32, deflateSync, gzipSync } from 'node:zlib'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright-core'
import { film } from './film.mjs'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..'), WEB = join(ROOT, 'web'), IMG = join(WEB, 'landing/img'), CLIPS = resolve(process.env.CLIPS || join(WEB, 'landing/clips')), OUT = resolve(process.env.OUT || join(ROOT, 'docs/design/pictures'))
const jobs = (process.argv[2] || '').split(','), want = (k) => jobs.includes(k), wait = (ms) => new Promise((r) => setTimeout(r, ms)), size1 = (s) => !process.env.ONLY || process.env.ONLY === s
if (!jobs[0]) { console.log(readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\n').filter((l) => l.startsWith('//')).join('\n')); process.exit(1) }
for (const d of [OUT, IMG, CLIPS]) mkdirSync(d, { recursive: true })
const port = await new Promise((ok) => { const s = createServer().listen(0, () => { const p = s.address().port; s.close(() => ok(p)) }) }), base = `http://localhost:${port}`
const srv = spawn('node', ['server.js'], { cwd: ROOT, env: { ...process.env, PORT: port, AI: 'off' }, stdio: 'ignore' }), tmp = mkdtempSync(join(tmpdir(), 'landing-'))
const jpg = (path) => ({ path, type: 'jpeg', quality: 80 }), ff = (...a) => execFileSync('ffmpeg', ['-loglevel', 'error', '-y', ...a]), settled = "canvas[data-settled='1']", b64 = (f) => 'data:image/jpeg;base64,' + readFileSync(f).toString('base64')
let browser, bad = 0
const fault = (...a) => { bad++; console.log('FAULT', ...a) }

async function open(size, path = '/landing.html?t=0', { dsf, media, ready = true } = {}) {
  const [width, height] = size.split('x').map(Number), page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: dsf || (width < 600 ? 2 : 1), reducedMotion: media || 'no-preference' })
  page.on('pageerror', (e) => fault(size, e.message)); page.on('response', (r) => { if (r.status() >= 400) fault(size, r.status(), r.url()) })
  await page.goto(path.startsWith('http') ? path : base + path, { waitUntil: 'load' }); if (ready) { await page.waitForFunction(() => window.__film, null, { timeout: 30000 }); await page.waitForTimeout(750) } // 750 ms: the lit picture has faded out under the film
  return { page, width, height, clip: { x: 0, y: 0, width, height } }
}
const hold = async (page, t) => { await page.evaluate((t) => window.__film.seek(t), t); await page.waitForTimeout(80) }
const still = (page) => page.locator(settled).first().waitFor({ timeout: 60000 })
const rest = async (page) => { await page.evaluate(() => { if (!window.__film.over) window.__rest() }); await still(page); await page.waitForTimeout(400) }
// Every picture on the page is in and decoded before the page is photographed: a full-page picture does not scroll, so without this the ones far down are blank
const pictures = async (page) => { await page.evaluate(async () => { for (const i of document.images) i.loading = 'eager'; await Promise.all([...document.images].map((i) => i.decode().catch(() => {}))) }); const blank = await page.evaluate(() => [...document.images].filter((i) => i.checkVisibility() && !i.naturalWidth).map((i) => i.currentSrc || i.src)); if (blank.length) fault('no picture', blank.join(' ')) }

try {
  for (let i = 0; ; i++) { try { if ((await fetch(base)).ok) break } catch {} if (i > 60) throw new Error('server did not start'); await wait(100) }
  browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu'] })

  // ---------- the sample house's models in one file. The format: a line of JSON [[address inside web/, bytes], …], a newline, the files one after another; all of it gzipped ----------
  if (want('pack')) {
    const page = await browser.newPage(), urls = new Set(); page.on('request', (r) => { const u = new URL(r.url()).pathname; if (u.endsWith('.glb')) urls.add(u.slice(1)) }) // the ones the house really asks for
    await page.goto(base + '/?bare'); await still(page); await page.close()
    const files = [...urls].sort().map((u) => [u, readFileSync(join(WEB, u))]), all = Buffer.concat([Buffer.from(JSON.stringify(files.map(([u, b]) => [u, b.length])) + '\n'), ...files.map(([, b]) => b)]), z = gzipSync(all, { level: 9 })
    writeFileSync(join(WEB, 'landing/house.pack'), z); console.log(`pack: ${files.length} models, ${(all.length / 1e6).toFixed(2)} MB as they are, ${(z.length / 1e6).toFixed(2)} MB packed`)
  }

  // ---------- the page's own stills ----------
  if (want('stills')) {
    const shot = async (size, dsf, t, file) => { const app = t === 'app', { page, clip } = await open(size, app ? '/?focus=room:Living%20room&bare' : '/landing.html?t=0&alone', { dsf, ready: !app }); if (app) { await still(page); await page.waitForTimeout(400) } else if (t === 'rest') await rest(page); else { await hold(page, t); await still(page) } await page.screenshot({ ...jpg(join(IMG, file)), clip }); await page.close(); console.log('still', file) }
    await Promise.all([['800x800', 2, 'rest', 'rest-1600.jpg'], ['800x800', 1, 'rest', 'rest-800.jpg'], ['1600x800', 1, 6400, 'measured-1600.jpg']].map((a) => shot(...a)))
    await Promise.all([['840x630', 1200 / 840, 6400, 'measured-phone.jpg'],  ['800x500', 1, 'app', 'room-800.jpg']].map((a) => shot(...a)))
    await Promise.all([['1600x1000', 1.5, 'app', 'room-2400.jpg'], ['1600x1000', 1, 'app', 'room-1600.jpg'], ['600x800', 1.5, 'app', 'room-phone.jpg']].map((a) => shot(...a)))
    ff('-i', join(IMG, 'measured-1600.jpg'), '-vf', 'scale=800:-1:flags=lanczos', '-q:v', '4', join(IMG, 'measured-800.jpg')) // the same picture made smaller: the stage is never under 620 px tall, so one shot at 800 by 400 is a piece of it, and the pins miss
  }

  // ---------- "Follow one sofa": the sample living room before, with the shop's sofa in it, with one that does not fit, moved, and with green walls. The sizes and colours are the kept
  // readings', the showroom's own code puts the pieces in and core.js passes every room that is shown. mine and theirs are the same house from two sides, for the two windows ----------
  if (want('sofa')) {
    const KEPT = JSON.parse(readFileSync(join(ROOT, 'convex/utils/examples.ts'), 'utf8').match(/KEPT: Kept\[\] = (\[[\s\S]*?\n\]);/)[1].replace(/([{,]\s*)(\w+):/g, '$1"$2":').replace(/'/g, '"').replace(/90"" Sofa/, '90 Sofa').replace(/90" Sofa/, '90 Sofa').replace(/,\s*\]/, ']')), kept = (shop) => KEPT.find((k) => k.shop === shop), WALLS = '#3f9a68'
    const shot = async (file, size, { az = '', piece, moved, walls } = {}) => {
      const { page, clip } = await open(size, '/?focus=room:Living%20room&bare' + az, { ready: false, dsf: 1 }); await still(page)
      const said = await page.evaluate(async ({ piece, moved, walls }) => { const C = window.Core, V = window.__house, r = C.findRoom(V.house, V.focus.room).room; if (!piece) return 'as it is'; const it = C.asItem({ ...piece, sku: 'link-x' }), o = C.whereFits([r], it)[0]
        if (!o.v.fits) { V.wrong(r.id, { at: o.v.at, old: o.old.id, door: null, other: o.v.why.other }); return 'does not fit' }
        const next = C.clone(o.v.room), i = next.items.find((i) => i.id === it.id); if (moved) Object.assign(i, moved); if (walls) next.wall = walls; const bad = C.check(next, { baseline: r })[0]; if (bad) throw new Error(bad.text); if (!await V.arranger.attempt(r, next, [[o.old.id, it.id]], it.id)) throw new Error('not put in'); V.mark(null); return 'fits' }, { piece, moved, walls })
      await page.waitForTimeout(1600); await still(page); await page.waitForTimeout(500); await page.screenshot({ path: join(IMG, `sofa-${file}.jpg`), type: 'jpeg', quality: 78, clip }); await page.close(); console.log('sofa', file, said)
    }
    const piece = kept('article.com'), MOVED = { x: 5.2, z: 6.2, rot: Math.PI / 2 }, BIG = '1120x840', PANE = '560x840', THEIRS = '&az=146'
    const all = [['room', BIG], ['fits', BIG, { piece }], ['no', BIG, { piece: kept('crateandbarrel.com') }], ['green', BIG, { piece, moved: MOVED, walls: WALLS }], ['mine', PANE, { piece }], ['mine-moved', PANE, { piece, moved: MOVED }], ['theirs', PANE, { piece, az: THEIRS }], ['theirs-moved', PANE, { piece, moved: MOVED, az: THEIRS }]]
    for (let k = 0; k < all.length; k += 4) await Promise.all(all.slice(k, k + 4).map((a) => shot(...a)))
    for (const f of ['room', 'fits', 'no', 'green']) ff('-i', join(IMG, `sofa-${f}.jpg`), '-vf', 'scale=720:-1:flags=lanczos', '-q:v', '5', join(IMG, `sofa-${f}-720.jpg`))
  }

  // ---------- the picture a shared link shows: our own house and the name, on the generated plate if there is one ----------
  if (want('share')) {
    const plate = join(ROOT, '.design/variants/17/astra/share-plate-2.jpg'), has = !process.env.NOPLATE && existsSync(plate), page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 })
    await page.setContent(`<style>body { margin: 0; width: 1200px; height: 630px; overflow: hidden; background: linear-gradient(#0c0e17, #08090e); color: #f4ead9; font: 500 24px/1.4 "Avenir Next", system-ui, sans-serif; -webkit-font-smoothing: antialiased; position: relative; }
      .bg { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; } .house { position: absolute; right: 16px; top: -12px; width: 654px; height: 654px; -webkit-mask-image: radial-gradient(closest-side, #000 80%, transparent); }
      .bg { filter: brightness(.8) saturate(.75); } /* the plate's pool of light is a little strong: our own lamps are the brightest thing here */
      .w { position: absolute; left: 72px; top: 0; bottom: 0; width: 520px; display: grid; align-content: center; gap: 26px; } .m { display: flex; align-items: center; gap: 12px; font-size: 26px; letter-spacing: -.01em; } .m svg { width: 30px; height: 30px; } .m b { font-weight: 650; } .m span { color: rgba(244,234,217,.66); margin-left: -12px; }
      h1 { margin: 0; font: 650 62px/1.04 "Avenir Next"; letter-spacing: -.028em; } p { margin: 0; color: rgba(244,234,217,.7); font-size: 23px; }</style>
      ${has ? `<img class="bg" src="${b64(plate)}">` : ''}<img class="house" src="${b64(join(IMG, 'rest-1600.jpg'))}">
      <div class="w"><div class="m"><svg viewBox="0 0 20 20"><path d="M3.2 9.2 10 3.4l6.8 5.8v6.6a1.2 1.2 0 0 1-1.2 1.2H4.4a1.2 1.2 0 0 1-1.2-1.2z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><rect x="6.6" y="12.4" width="6.8" height="2" rx="1" fill="currentColor"/></svg><b>House</b><span>OS</span></div><h1>Paste a sofa link.<br>See if it fits<br>your house.</h1><p>A real shop’s sofa, in a 3D house, at its real size.</p></div>`)
    await page.evaluate(() => Promise.all([...document.images].map((i) => i.decode()))); await page.screenshot({ path: join(IMG, 'share.jpg'), type: 'jpeg', quality: 85 }); await page.close(); console.log('share:', has ? 'on the generated plate' : 'our house alone')
  }

  // ---------- Astra's textures (docs/design/17-assets.md): the haze as it came, and the grain. Laid over the night in soft light the grain did nothing at all (soft light of a near-black is that near-black), so it is baked on the
  // night colour itself (18): the same average colour, a spread of GRAIN display levels, sixteen greys, one small tile that meets itself ----------
  if (want('tex')) {
    const from = join(ROOT, '.design/variants/17/astra'), to = join(WEB, 'landing/tex'), N = 192, GRAIN = 2.8, NIGHT = [8, 9, 14]; mkdirSync(to, { recursive: true }); copyFileSync(join(from, 'haze-512.jpg'), join(to, 'haze-512.jpg'))
    const px = execFileSync('ffmpeg', ['-loglevel', 'error', '-i', join(from, 'grain-512.jpg'), '-vf', `scale=${N}:${N}:flags=area,format=gray16le`, '-f', 'rawvideo', '-']), v = Array.from({ length: N * N }, (_, i) => px.readUInt16LE(i * 2)), mean = v.reduce((s, x) => s + x, 0) / v.length
    const near = (i, R = 14) => { let s = 0; const X = i % N, Y = (i / N) | 0; for (let b = -R; b <= R; b += 2) for (let a = -R; a <= R; a += 2) s += (v[((Y + b + N) % N) * N + (X + a + N) % N] - mean) ** 2; return Math.sqrt(s / (R + 1) ** 2) } // it came stronger at its edges than in its middle, which a repeated tile shows as patches: each grain is measured against its neighbours
    const step = (i) => Math.max(0, Math.min(15, Math.round((v[i] - mean) / near(i) * GRAIN) + 7)), rows = Buffer.alloc(N * (N / 2 + 1)); for (let y = 0; y < N; y++) for (let x = 0; x < N; x += 2) rows[y * (N / 2 + 1) + 1 + x / 2] = step(y * N + x) << 4 | step(y * N + x + 1)
    const chunk = (name, data) => { const b = Buffer.concat([Buffer.from(name), data]), n = Buffer.alloc(4), c = Buffer.alloc(4); n.writeUInt32BE(data.length); c.writeUInt32BE(crc32(b) >>> 0); return Buffer.concat([n, b, c]) }, head = Buffer.alloc(13); head.writeUInt32BE(N, 0); head.writeUInt32BE(N, 4); head[8] = 4; head[9] = 3
    const png = Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('PLTE', Buffer.from(Array.from({ length: 16 }, (_, k) => NIGHT.map((c) => Math.max(0, c + k - 7))).flat())), chunk('IDAT', deflateSync(rows, { level: 9 })), chunk('IEND', Buffer.alloc(0))]); writeFileSync(join(to, 'grain-night.png'), png); console.log(`tex: haze, and the grain on the night, ${(png.length / 1024).toFixed(0)} KB`)
  }

  // ---------- the three films of the showroom, one at a time so nothing steals their frames. Only the pointer is drawn for the camera ----------
  if (want('clips')) {
    const only = process.argv[3]?.split(','), kinds = process.argv[4]?.split(','), ROOM = '/?focus=room:Living%20room', REQUEST = 'Swap the sofa for something smaller and add a plant, under $700'
    const SIZES = { wide: { width: 1440, height: 900, dsf: 1, out: 1280 }, phone: { width: 390, height: 844, dsf: 2, out: 600 } }
    const FILMS = {
      room: { path: '/', play: async (a) => { await a.wait(700); await a.press("#chips [data-room]:has(.t:text-is('Living room'))"); await a.wait(700); await a.rest(); await a.wait(900) } },
      swap: { path: ROOM, play: async (a) => { await a.wait(500); await a.carry('Armchair', -.6, .5, 1100); await a.wait(700); await a.tap('Sofa'); await a.wait(900); if (a.narrow) { await a.press('#swap'); await a.wait(1100) } await a.press("[data-key='SF-102']"); await a.wait(1900); await a.press('[data-act=keep]'); await a.wait(600); await a.rest(); await a.wait(700) } },
      ask: { path: ROOM, play: async (a) => { await a.wait(500); await a.press('#orb'); await a.wait(500); await a.page.keyboard.type(REQUEST, { delay: 26 }); await a.wait(350); await a.press('#go'); await a.answered(); await a.wait(600); await a.rest(); await a.wait(1400) } },
    }
    for (const [name, clip] of Object.entries(FILMS)) for (const [size, z] of Object.entries(SIZES)) {
      if ((only && only[0] !== 'all' && !only.includes(name)) || (kinds && !kinds.includes(size))) continue
      const page = await browser.newPage({ viewport: { width: z.width, height: z.height }, deviceScaleFactor: z.dsf }); page.on('pageerror', (e) => fault(name, size, e.message))
      await page.addInitScript(() => { try { localStorage.setItem('showroom-picked', '1'); localStorage.setItem('showroom-turned', '1'); sessionStorage.setItem('showroom-opened', '1') } catch {} })
      await page.goto(base + clip.path, { waitUntil: 'load' }); await still(page); await page.waitForTimeout(500)
      await page.evaluate((touch) => { const d = document.createElement('div'), n = touch ? 34 : 22; d.style.cssText = `position:fixed;z-index:99999;left:0;top:0;width:${n}px;height:${n}px;margin:-${n / 2}px 0 0 -${n / 2}px;border-radius:50%;background:rgba(244,234,217,.3);border:1.5px solid rgba(244,234,217,.92);box-shadow:0 2px 10px rgba(2,3,8,.5);pointer-events:none;opacity:0;transition:opacity .2s, scale .12s`; document.body.append(d)
        addEventListener('pointermove', (e) => { d.style.opacity = 1; d.style.transform = `translate(${e.clientX}px, ${e.clientY}px)` }, true); addEventListener('pointerdown', () => { d.style.scale = .78 }, true); addEventListener('pointerup', () => { d.style.scale = 1 }, true) }, size === 'phone')
      let at = [z.width * .62, z.height * .5]; await page.mouse.move(...at)
      const glide = async (to, ms = 420) => { const from = at, n = Math.max(6, Math.round(ms / 16)), t0 = Date.now(); for (let k = 1; k <= n; k++) { const u = k / n, e = u * u * (3 - 2 * u); await page.mouse.move(from[0] + (to[0] - from[0]) * e, from[1] + (to[1] - from[1]) * e); await page.waitForTimeout(Math.max(0, t0 + ms * k / n - Date.now())) } at = to }
      const spot = (n, o) => page.evaluate(([n, o]) => { const h = window.__house, r = window.Core.findRoom(h.house, h.focus.room).room; return h.whereIs(r.items.find((i) => i.name === n || i.sku === n).id, ...o) }, [n, o]), click = async () => { await wait(140); await page.mouse.down(); await wait(90); await page.mouse.up() }
      const a = { page, narrow: z.width <= 1023, wait, rest: () => still(page), tap: async (n) => { await glide(await spot(n, [.5])); await click() },
        press: async (sel) => { const b = await page.locator(sel).first().boundingBox(); await glide([b.x + b.width / 2, b.y + b.height / 2]); await click() },
        carry: async (n, dx, dz, ms) => { const p = await spot(n, [.3]), q = await spot(n, [.3, dx, dz]); await glide(p); await wait(160); await page.mouse.down(); await wait(size === 'phone' ? 420 : 120); await glide(q, ms); await wait(180); await page.mouse.up() },
        answered: () => page.waitForFunction(() => { const on = (e) => !!e && e.checkVisibility({ visibilityProperty: true }); return document.querySelector('#lampline.fail') || on(document.querySelector('.lways')) || (on(document.querySelector('#anscard')) && /^(Changed|Nothing)/.test(document.querySelector('#ans-title').textContent)) }, null, { timeout: 60000 }) }
      const f = await film(page, { quality: 90 }); await clip.play(a); const frames = await f.stop(), end = frames.at(-1).t + 400, dir = mkdtempSync(join(tmp, 'clip-')), N = Math.ceil(end / 1000 * 30), to = join(CLIPS, `${name}-${size}`), scale = `scale=${z.out}:-2:flags=lanczos`
      for (let k = 0; k < N; k++) copyFileSync((frames.filter((x) => x.t <= k * 1000 / 30 + 1).at(-1) ?? frames[0]).file, join(dir, `${String(k).padStart(5, '0')}.jpg`))
      ff('-framerate', '30', '-i', join(dir, '%05d.jpg'), '-vf', scale, '-c:v', 'libx264', '-profile:v', 'high', '-pix_fmt', 'yuv420p', '-crf', '27', '-preset', 'slow', '-movflags', '+faststart', '-an', to + '.mp4')
      ff('-i', frames[0].file, '-vf', scale, '-q:v', '4', to + '.jpg'); ff('-i', frames.at(-1).file, '-vf', scale, '-q:v', '4', to + '-end.jpg')
      ff('-framerate', '30', '-i', join(dir, '%05d.jpg'), '-vf', `select=not(mod(n\\,${Math.max(1, Math.floor(N / 12))})),scale=${size === 'phone' ? 240 : 480}:-1,tile=${size === 'phone' ? '12x1' : '4x3'}`, '-frames:v', '1', '-q:v', '4', join(tmpdir(), `landing-clip-${name}-${size}.jpg`)) // to look at
      console.log('clip', name, size, `${frames.length} frames, ${(end / 1000).toFixed(1)} s`); await page.close()
    }
  }

  // ---------- the film, frame by frame: each held at its time, so a strip is the same every run ----------
  if (want('strip')) await Promise.all([['1440x900', 4], ['390x844', 8]].filter(([s]) => size1(s)).map(async ([size, cols]) => {
    const [width, height] = size.split('x').map(Number), l = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: width < 600 ? 2 : 1 }), loading = join(OUT, `18-build-loading-${size}.jpg`) // what is up while the house loads: the models are held back
    await l.route(/\.glb|\.pack/, () => {}); await l.goto(base + '/landing.html', { waitUntil: 'load' }); await l.evaluate(() => document.querySelector('img.still').decode()); await l.waitForTimeout(700); await l.screenshot({ ...jpg(loading) }); await l.close()
    const { page, clip } = await open(size), end = await page.evaluate(() => window.__film.T.end), files = [loading]
    for (const t of [0, 700, 1250, 2100, 3000, 3900, 4400, 4850, 5300, 5600, 6000, 6900, 7700, 8000, 8400, 9000, 9700, 10500, 11500, 12500, end]) { await hold(page, t); const f = join(tmp, `${size}-${String(t).padStart(5, '0')}.jpg`); await page.screenshot({ ...jpg(f), clip }); files.push(f) }
    await rest(page); const last = join(OUT, `18-build-rest-${size}.jpg`); await page.screenshot({ ...jpg(last), clip }); files.push(last, last); await page.close()
    const list = join(tmp, size + '.txt'); writeFileSync(list, files.map((f) => `file '${f}'\nduration 1`).join('\n')); ff('-f', 'concat', '-safe', '0', '-i', list, '-vf', `scale=${width < 600 ? 390 : 720}:-1,tile=${cols}x${24 / cols}:padding=4:color=0x05060a`, '-frames:v', '1', '-q:v', '4', join(OUT, `18-build-strip-${size}.jpg`)); console.log('strip', size)
  }))

  // ---------- 18: the two things to judge frame by frame, close and at 2x, and the same four moments of another copy of the page beside this one ----------
  if (want('light')) {
    const held = async (page, t) => { await page.evaluate((t) => { const v = window.__view; v.hush(); for (let k = 0; k < 2; k++) { window.__film.at(t); v.liveOnce() } v.onDraw?.() }, t); await page.waitForTimeout(50) }
    await Promise.all([['turn', 1300, 3600, 24, { x: 700, y: 430, width: 560, height: 420 }, 6], ['strike', 11180, 11985, 24, { x: 700, y: 60, width: 560, height: 420 }, 6]].map(async ([name, from, to, n, clip, cols]) => {
      const { page } = await open('1440x900', '/landing.html?t=' + from, { dsf: 2 }), files = []; for (let k = 0; k < n; k++) { const t = from + (to - from) * k / (n - 1), f = join(tmp, `${name}-${String(k).padStart(2, '0')}.jpg`); await held(page, t); await page.screenshot({ path: f, type: 'jpeg', quality: 92, clip }); files.push(f) }
      ff('-i', join(tmp, name + '-%02d.jpg'), '-vf', `scale=520:-1,tile=${cols}x${n / cols}:padding=4:color=0x05060a`, '-frames:v', '1', '-q:v', '3', join(OUT, `18-build-${name}-1440x900.jpg`)); await page.close(); console.log(name, files.length, 'frames,', ((to - from) / (n - 1)).toFixed(0), 'ms apart') }))
    if (process.env.BEFORE) for (const size of ['1440x900', '390x844'].filter(size1)) {
      const phone = size === '390x844', rows = []
      for (const [which, site] of [['before', process.env.BEFORE], ['after', base]]) { const { page } = await open(size, site === base ? '/landing.html?t=2600' : site + '/landing.html?t=2600', { dsf: 2 }), out = []; let k = 0; const snap = async () => { const f = join(tmp, `side-${which}-${size}-${k++}.jpg`); await page.screenshot({ path: f, type: 'jpeg', quality: 92 }); out.push(f) }
        await held(page, 2600); await snap(); const T = await page.evaluate(() => ({ lights: window.__film.T.lights, gap: window.__film.T.lampGap })); await held(page, T.lights + 3 * T.gap + 150); await snap(); await rest(page); await snap(); await page.evaluate(() => window.__scrub.at(.36)); await page.waitForTimeout(2400); await still(page); await snap(); await page.close(); rows.push(out) }
      const n = 4, all = phone ? rows.flat() : rows[0].flatMap((f, k) => [f, rows[1][k]]); ff(...all.flatMap((f) => ['-i', f]), '-filter_complex', phone ? `${[0, 1].map((r) => `${Array.from({ length: n }, (_, k) => `[${r * n + k}]`).join('')}hstack=${n}[r${r}]`).join(';')};[r0][r1]vstack,scale=1560:-1` : `${Array.from({ length: n }, (_, k) => `[${k * 2}][${k * 2 + 1}]hstack[r${k}]`).join(';')};${Array.from({ length: n }, (_, k) => `[r${k}]`).join('')}vstack=${n},scale=2200:-1`, '-frames:v', '1', '-q:v', '3', join(OUT, `18-build-side-by-side-${size}.jpg`)); console.log('side by side', size, phone ? '(before above, after below)' : '(before left, after right)')
    }
  }

  // ---------- the film as it plays, from the frames the browser showed ----------
  if (want('watch')) for (const size of ['1440x900', '390x844'].filter(size1)) {
    const { page, width } = await open(size, '/landing.html?t=0'), f = await film(page), t0 = Date.now(); await page.click('#pp'); await page.waitForFunction(() => window.__film.over, null, { timeout: 30000 }); const ms = Date.now() - t0, frames = await f.stop(), dir = mkdtempSync(join(tmp, 'watch-')), n = Math.floor(ms / 250)
    for (let k = 0; k < n; k++) copyFileSync((frames.filter((x) => x.t <= k * 250 + 1).at(-1) ?? frames[0]).file, join(dir, `${String(k).padStart(3, '0')}.jpg`))
    const crop = width < 600 ? 'crop=iw:ih*.56:0:ih*.44' : 'crop=iw*.62:ih:iw*.38:0'; for (const [part, from] of [['a', 0], ['b', 24], ['c', 48]]) if (from < n) ff('-start_number', String(from), '-i', join(dir, '%03d.jpg'), '-vf', `${crop},scale=420:-1,tile=6x4:padding=3`, '-frames:v', '1', '-q:v', '4', join(OUT, `18-watch-${size}-${part}.jpg`))
    console.log('watched', size, frames.length, 'frames shown in', ms, 'ms'); await page.close()
  }

  // ---------- the whole page at the five widths, its first screen while the film plays, and the two stills ----------
  if (want('pages')) {
    // The page is photographed as a visitor passes through it: the track at eight places, then the rest in slices, each taken while it is in the middle of the window. One tall picture of
    // it would show the track as five screens of night, and every section that rises with the scroll as not yet there
    const whole = async (size) => {
      const { page, width, height } = await open(size, '/landing.html?end'), files = [], keep = async (y, h) => { const f = join(tmp, `${size}-page-${String(files.length).padStart(2, '0')}.jpg`); await page.screenshot({ ...jpg(f), clip: { x: 0, y, width, height: h } }); files.push(f) }
      await still(page); await pictures(page); for (const u of [0, .05, .12, .22, .4, .62, .74, 1]) { await page.evaluate((u) => window.__scrub.at(u), u); await page.waitForTimeout(400); await still(page); await page.waitForTimeout(500); await keep(0, height) }
      const { from, all } = await page.evaluate(() => { const t = document.querySelector('#take'); return { from: t.offsetTop + t.offsetHeight, all: document.documentElement.scrollHeight } }), h = Math.round(height / 3)
      for (let y = from; y < all; y += h) { const top = Math.round(Math.min(all - height, Math.max(0, y - h))); await page.evaluate((y) => scrollTo({ top: y, behavior: 'instant' }), top); await page.waitForTimeout(220); await keep(y - top, Math.min(h, all - y)) }
      const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth); if (wide > 0) fault(size, 'scrolls sideways by', wide); await page.close()
      ff(...files.flatMap((f) => ['-i', f]), '-filter_complex', `vstack=inputs=${files.length},scale=${Math.min(960, width * 2)}:-2`, '-frames:v', '1', '-q:v', '4', join(OUT, `18-build-page-${size}.jpg`)); console.log('page', size, all, 'px tall')
      const b = await open(size, '/landing.html?t=4300'); await b.page.waitForTimeout(200); await b.page.screenshot({ ...jpg(join(OUT, `18-build-first-${size}.jpg`)), clip: b.clip }); await b.page.close()
    }
    const quiet = async (size, name, path, media) => { const { page, clip } = await open(size, path, { media, ready: false }); await page.evaluate(() => document.querySelector('img.still').decode()); await page.waitForTimeout(400); await page.screenshot({ ...jpg(join(OUT, `18-build-${name}-${size}.jpg`)), clip }); await page.close(); console.log('still', name, size) }
    await Promise.all([['1440x900', '360x740'], ['1024x768', '768x1024'], ['390x844']].map(async (l) => { for (const s of l.filter(size1)) await whole(s) }))
    await Promise.all(['1440x900', '390x844'].filter(size1).flatMap((s) => [quiet(s, 'reduced', '/landing.html', 'reduce'), quiet(s, 'no3d', '/landing.html?no3d')]))
    if (size1('1920x1080')) { const { page, clip } = await open('1920x1080', '/landing.html?t=4300'); await page.screenshot({ ...jpg(join(OUT, '18-build-first-1920x1080.jpg')), clip }); await page.close() }
  }

  // ---------- the track under a hand in a hurry, and the way into the showroom: real wheel and touch input, and the frames the browser showed ----------
  const tiles = (frames, times, size, name, cols) => { const dir = mkdtempSync(join(tmp, 'tiles-')); times.forEach((t, k) => copyFileSync((frames.filter((x) => x.t <= t + 1).at(-1) ?? frames[0]).file, join(dir, `${String(k).padStart(2, '0')}.jpg`))); ff('-i', join(dir, '%02d.jpg'), '-vf', `scale=${size === '390x844' ? 300 : 640}:-1,tile=${cols}x${times.length / cols}:padding=4:color=0x05060a`, '-frames:v', '1', '-q:v', '4', join(OUT, `18-build-${name}-${size}.jpg`)); console.log(name, size, frames.length, 'frames shown') }
  if (want('scroll')) for (const size of ['1440x900', '390x844'].filter(size1)) {
    const { page } = await open(size, '/landing.html?end'), cdp = await page.context().newCDPSession(page), thumb = size === '390x844'; await still(page); const f = await film(page), t0 = Date.now()
    if (thumb) for (let k = 0; k < 6; k++) { await cdp.send('Input.synthesizeScrollGesture', { x: 195, y: 560, yDistance: -430, speed: 2400, gestureSourceType: 'touch', preventFling: false }); await wait(160) } else { await page.mouse.move(1000, 450); for (let k = 0; k < 135; k++) { cdp.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: 1000, y: 450, deltaX: 0, deltaY: 27 }).catch(() => {}); await wait(Math.max(0, t0 + (k + 1) * 16 - Date.now())) } }
    await wait(1500); const ms = Date.now() - t0, n = thumb ? 16 : 20; tiles(await f.stop(), Array.from({ length: n }, (_, k) => ms * k / (n - 1)), size, 'scroll-strip', thumb ? 8 : 4); await page.close()
  }
  if (want('leave')) for (const [size, room] of [['1440x900', ''], ['390x844', ''], ['1440x900', 'Living room']].filter(([s]) => size1(s))) {
    const { page } = await open(size, '/landing.html?end'); await still(page); const f = await film(page), t0 = Date.now(); if (room) await page.evaluate((n) => { window.__view.onPick(window.__view.floors.flatMap((f) => f.rooms).find((r) => r.room.name === n).room) }, room); else await page.click('.say .go')
    await page.waitForURL(/showroom|focus/); const gone = Date.now() - t0; await page.waitForSelector('body.ready'); const up = Date.now() - t0; await still(page); await wait(300); const end = Date.now() - t0; tiles(await f.stop(), [0, 160, 320, 520, gone - 20, up - 60, up + 260, end], size, room ? 'leave-room-strip' : 'leave-strip', size === '390x844' ? 8 : 4); console.log(`  the page left after ${gone} ms, the dock rose at ${up}`); await page.close()
  }

  // ---------- how fast: every frame on its own, ended by a pixel read, so the clock stops when the graphics card has really finished ----------
  if (want('bench')) for (const [size, dsf] of [['1440x900', 2], ['1440x900', 1], ['390x844', 2]].filter(([s]) => size1(s))) {
    const { page } = await open(size, '/landing.html?t=0', { dsf }), r = await page.evaluate(() => window.__bench()); const idle = await page.evaluate(async () => { window.__rest(); await window.__view.settled(); const s = window.__view.stat, n = [s.drawn, s.frames]; await new Promise((ok) => setTimeout(ok, 2000)); return [s.drawn - n[0], s.frames - n[1]] })
    console.log('bench', size, 'x' + dsf, JSON.stringify(r), 'at rest, in two seconds:', idle[0], 'frames drawn,', idle[1], 'asked for'); await page.close()
  }
} finally { await browser?.close(); srv.kill() }
process.exit(bad ? 1 : 0)
