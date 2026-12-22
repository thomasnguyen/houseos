// Starts this checkout's server on a free port, takes every picture in tools/shots.json, fails on any page error.
//   node tools/shoot.mjs --out <dir> [--only name,name]
// Steps: {click}, {fill:[sel,text]}, {upload:[sel,file]}, {drag:[x1,y1,x2,y2]}, {waitFor}, {wait: ms}, {eval}, {shot: suffix}
// "reduced": the visitor asked for less motion.
// "block": a pattern of addresses that fail to load, for pictures of what happens then.
// "film": seconds → also saves <name>-strip.jpg, frames read left to right, for anything that moves.
import { spawn, execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright-core'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const arg = (k) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : undefined }
const out = resolve(arg('out') ?? '/tmp/house-shots'), only = arg('only')?.split(',')
mkdirSync(out, { recursive: true })
const port = await new Promise((ok) => { const s = createServer().listen(0, () => { const p = s.address().port; s.close(() => ok(p)) }) })
// AI is off here, so pictures never cost money or wait on a network. --ai turns it on for a film of a real request.
const srv = spawn('node', ['--env-file-if-exists=.env.local', 'server.js'], { cwd: ROOT, env: { ...process.env, PORT: port, ...(process.argv.includes('--ai') ? {} : { AI: 'off' }) }, stdio: 'ignore' })
const base = `http://localhost:${port}`, bad = []
let browser
try {
  for (let i = 0; ; i++) {
    try { if ((await fetch(base)).ok) break } catch {}
    if (i > 60) throw new Error('server did not start')
    await new Promise((r) => setTimeout(r, 250))
  }
  browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu'] })
  const take = async (s) => {
    const [width, height] = s.size.split('x').map(Number)
    const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: width < 600 ? 2 : 1 })
    page.on('pageerror', (e) => bad.push(`${s.name}: ${e.message}`))
    if (s.reduced) await page.emulateMedia({ reducedMotion: 'reduce' })
    if (s.block) await page.route(new RegExp(s.block), (r) => r.abort()) // a file that never arrives
    try {
      await page.goto(base + s.path, { waitUntil: 'load' })
      await page.waitForTimeout(s.settle ?? 2500)
      for (const t of s.steps ?? []) {
        if (t.click) await page.locator(t.click).first().click()
        if (t.fill) await page.locator(t.fill[0]).first().fill(t.fill[1])
        if (t.upload) await page.locator(t.upload[0]).first().setInputFiles(join(ROOT, t.upload[1]))
        if (t.drag) { const [a, b, c, d] = t.drag; await page.mouse.move(a, b); await page.mouse.down(); await page.mouse.move(c, d, { steps: 12 }); await page.mouse.up() }
        if (t.waitFor) await page.locator(t.waitFor).first().waitFor({ timeout: 90000 })
        if (t.eval) await page.evaluate(t.eval)
        if (t.shot) await page.screenshot({ path: join(out, `${s.name}-${t.shot}.png`) })
        await page.waitForTimeout(t.wait ?? 500)
      }
      if (s.film) {
        const dir = mkdtempSync(join(tmpdir(), 'film-')), end = Date.now() + s.film * 1000
        let n = 0
        while (Date.now() < end) await page.screenshot({ path: join(dir, `${String(n++).padStart(4, '0')}.jpg`), type: 'jpeg', quality: 80 })
        const pick = Math.max(1, Math.floor(n / 12))
        execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', join(dir, '%04d.jpg'), '-vf', `select=not(mod(n\\,${pick})),scale=640:-1,tile=3x4`, '-frames:v', '1', join(out, `${s.name}-strip.jpg`)])
      }
      const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
      if (wide > 1) bad.push(`${s.name}: page scrolls sideways by ${wide}px`)
      await page.screenshot({ path: join(out, `${s.name}.png`) })
      console.log(`shot ${s.name}`)
    } catch (e) { bad.push(`${s.name}: ${e.message.split('\n')[0]}`) }
    await page.close()
  }
  // stills three at a time; films one by one, so nothing else steals their frames
  const all = JSON.parse(readFileSync(join(ROOT, 'tools/shots.json'), 'utf8')).filter((s) => !only || only.includes(s.name))
  const stills = all.filter((s) => !s.film)
  await Promise.all([0, 1, 2].map(async () => { while (stills.length) await take(stills.shift()) }))
  for (const s of all.filter((s) => s.film)) await take(s)
} catch (e) { bad.push(e.message) } finally { await browser?.close(); srv.kill() }
writeFileSync(join(out, 'faults.json'), JSON.stringify(bad, null, 2))
if (bad.length) { console.log(`FAULTS\n${bad.join('\n')}`); process.exit(1) }
