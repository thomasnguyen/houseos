// Films the two requests brief 07 asks for, in the living room: one swap, and one change of the whole room. Then one Undo all, and the room compared before and after.
//   node tools/film-ask.mjs --out <dir>                               saved replies: free, nothing leaves this computer. At 1440x900 and 390x844
//   node tools/film-ask.mjs --out <dir> --real <path to .env.local>   the real AI: costs money. Exactly two requests, both at 1440x900
// With --real the page sends two requests to our server, one each, and a second one from the same page is stopped here. For one request the server asks
// the models for three answers at most, and once more if the first model fails and the backup takes over: four calls at most for one request, eight for both.
// The file with the key is handed to the server and never read here. --only swap or --only room films one of them, and sends one request.
// Writes <film>-strip.jpg (frames read left to right: 3 of the wait, 9 of the answer landing), <film>-answered.jpg and films.json (what was answered, how long, what changed).
import { spawn, execFileSync } from 'node:child_process'
import { copyFileSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright-core'
import { stub } from './ask-stub.mjs'
import { evenly, film } from './film.mjs'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..'), wait = (ms) => new Promise((r) => setTimeout(r, ms)), arg = (k) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : undefined }
const real = process.argv.includes('--real'), key = arg('real'), only = arg('only'), out = resolve(arg('out') ?? '/tmp/film-ask'); if (real && (!key || key.startsWith('--'))) { console.log('--real needs the path to .env.local'); process.exit(1) } mkdirSync(out, { recursive: true })
const ASKS = [{ id: 'swap', saved: 'Warmer sofa', words: 'swap the sofa for something warmer' }, { id: 'room', saved: 'Movie nights under $1,500', words: 'make it cosier for movie nights under $1,500' }].filter((a) => !only || a.id === only), SIZES = real ? [[1440, 900]] : [[1440, 900], [390, 844]]
const port = await new Promise((ok) => { const s = createServer().listen(0, () => { const p = s.address().port; s.close(() => ok(p)) }) }), log = []
const env = { ...process.env, PORT: port }; if (!real) env.AI = 'off'
const srv = spawn('node', [...(real ? [`--env-file=${resolve(key)}`] : []), 'server.js'], { cwd: ROOT, env, stdio: ['ignore', 'pipe', 'ignore'] }), base = `http://localhost:${port}`; srv.stdout.on('data', (d) => log.push(...String(d).split('\n').filter((l) => l.startsWith('ai ')))) // which model, how long, ok or not
let browser, broke = 0; const films = []
try {
  for (let i = 0; ; i++) { try { if ((await fetch(base + '/api/health')).ok) break } catch {} if (i > 80) throw new Error('the server did not start'); await wait(100) }
  const health = await (await fetch(base + '/api/health')).json(); if (real && !health.claude) throw new Error('the server has no AI, so nothing was sent')
  browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu'] })
  for (const a of ASKS) for (const [width, height] of SIZES) { // one at a time, so nothing else steals the film's frames
    const phone = width < 600, name = `${a.id}-${real ? 'real' : 'saved-reply'}-${width}x${height}`, r = { film: name, words: a.words, answers: real ? health.ai : 'a reply saved on 2026-12-22' }, faults = []; films.push(r); log.length = 0
    const ctx = await browser.newContext({ viewport: { width, height }, hasTouch: phone, isMobile: phone, deviceScaleFactor: phone ? 2 : 1 }), page = await ctx.newPage(); page.on('pageerror', (e) => faults.push(e.message))
    await page.addInitScript(() => { for (const k of ['showroom-picked', 'showroom-turned']) localStorage.setItem(k, '1') })
    let sent = 0; if (real) await page.route('**/api/ask', async (route) => { if (sent++) return route.fulfill({ status: 503, json: { error: 'Stopped by the tool: one request a film.', code: 'busy' } }); const t = Date.now(); try { const got = await route.fetch({ timeout: 130000, maxRetries: 0 }); r.status = got.status(); r.seconds = +((Date.now() - t) / 1000).toFixed(1); r.answer = await got.json().catch(() => null); await route.fulfill({ response: got }) } catch { await route.abort().catch(() => {}) } }); else await stub(page, () => ({ name: a.saved, ms: 2600 }))
    const press = (s) => { const b = page.locator(s).filter({ visible: true }).first(); return phone ? b.tap() : b.click() }, settled = () => page.waitForFunction(() => window.__house?.resting() && document.querySelector('canvas').dataset.settled === '1', null, { timeout: 25000 })
    const data = () => page.evaluate(() => JSON.stringify(Core.holds(Core.roomsOf(window.__house.house).find((r) => r.name === 'Living room'))))
    const at = () => page.evaluate(() => { const vis = (e) => !!e && e.checkVisibility({ visibilityProperty: true }), t = document.querySelector('#ans-title').textContent; return document.querySelector('#lampline.fail') ? 'failed' : (vis(document.querySelector('#anscard')) && /^(Changed|Nothing)/.test(t)) || vis(document.querySelector('.lways')) ? 'answered' : vis(document.querySelector('#stop')) ? 'waiting' : 'landing' })
    try {
      await page.goto(`${base}/?focus=room:Living%20room`); await page.waitForSelector("canvas[data-settled='1']", { timeout: 25000 }); const was = await data(); await press('#orb'); await page.fill('#say', a.words); await wait(500)
      const f = await film(page, { quality: 82 }), t0 = f.t0; let now = 'waiting', landed = 0, last = null; await press('#go') // landed: when the answer began to land
      while (Date.now() - t0 < 150000 && !(last && Date.now() - last > 1100)) { now = await at(); if (!landed && now !== 'waiting') landed = Date.now() - t0; if (!last && ['answered', 'failed'].includes(now)) last = Date.now(); await wait(40) }
      const frames = await f.stop(), end = Date.now() - t0, cut = mkdtempSync(join(tmpdir(), 'cut-')); [...evenly(frames, 3, 0, Math.max(0, (landed || end) - 150)), ...evenly(frames, 9, landed || end, end)].forEach((x, k) => copyFileSync(x.file, join(cut, `${String(k).padStart(2, '0')}.jpg`)))
      execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', join(cut, '%02d.jpg'), '-vf', `scale=${phone ? 340 : 640}:-1,tile=${phone ? '6x2' : '3x4'}`, '-frames:v', '1', '-q:v', '3', join(out, `${name}-strip.jpg`)])
      r.frames = frames.length; r.said = (await page.locator('#lrun').innerText().catch(() => '')).replace(/\s+/g, ' ').trim(); if (await at() === 'failed') throw new Error('no answer: ' + r.said)
      await settled(); await page.screenshot({ path: join(out, `${name}-answered.jpg`), type: 'jpeg', quality: 88 }); r.card = (await page.evaluate(() => document.querySelector('#anscard').innerText)).replace(/\s+/g, ' ').trim(); r.changed = await data() !== was; r.problems = await page.evaluate(() => Core.check(Core.roomsOf(window.__house.house).find((r) => r.name === 'Living room')).map((p) => p.text)); if (r.problems.length) throw new Error('the room does not pass check(): ' + r.problems.join('; '))
      if (r.changed) { await press('[data-ans=undo]'); await wait(300); await settled(); r.undone = await data() === was; if (!r.undone) throw new Error('one Undo all did not put the room back exactly') }
      if (faults.length) throw new Error(faults.join('; ')); console.log(`  ok  ${name}: ${r.changed ? 'the room changed, and one undo put it back exactly' : 'nothing changed'}${r.seconds ? `, answered in ${r.seconds} s` : ''}`)
    } catch (e) { broke++; r.broke = e.message.split('\n')[0]; console.log(`  FAILED ${name}: ${r.broke}`) }
    r.models = [...log]; await ctx.close()
  }
} catch (e) { broke++; console.log(e.message.split('\n')[0]) } finally { await browser?.close(); srv.kill() }
writeFileSync(join(out, 'films.json'), JSON.stringify(films, null, 2)); console.log(`pictures and films.json are in ${out}`); process.exit(broke ? 1 : 0)
