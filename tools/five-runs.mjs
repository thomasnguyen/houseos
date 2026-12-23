// Goes through the whole app five times, each from a fresh start: a new server, a new empty browser profile.
//   node tools/five-runs.mjs --out /tmp/five-runs                          AI off, free
//   node tools/five-runs.mjs --out /tmp/five-runs --ai <path to .env.local>   real AI: costs money, one request a run at most
// Each run asks for one change in one room. One /api/ask gets through (the server itself may ask the model up to three times); any more are answered "stopped".
// Writes runs.json (steps, times, what the AI answered) and pictures to --out. --only 2 does one run.
import { spawn } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:net'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright-core'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..'), Core = createRequire(import.meta.url)('../web/core.js')
const arg = (k) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : undefined }
const out = resolve(arg('out') ?? '/tmp/five-runs'), ai = arg('ai'), only = arg('only'); mkdirSync(out, { recursive: true })
const RUNS = [ // off: what is asked with AI off, where the built-in planner carries out only what its words name. The last one it cannot do, and has to say so
  { floor: 0, room: 'Living room', ask: 'Cosier for movie nights, under $1,500', off: 'Swap the sofa for something smaller, under $1,500', size: [1440, 900] },
  { floor: 1, room: 'Main bedroom', ask: 'Calmer colours in the main bedroom', off: 'Swap the bed for something bigger', size: [390, 844] },
  { floor: 0, room: 'Kitchen', ask: 'Swap the chairs for black ones', size: [1440, 900] },
  { floor: 0, room: 'Study', ask: 'More light for reading', size: [1440, 900] },
  { floor: 1, room: "Kids' room", ask: 'Make this room cosier, under $1,500', size: [390, 844] },
]
const free = () => new Promise((ok) => { const s = createServer().listen(0, () => { const p = s.address().port; s.close(() => ok(p)) }) })
const results = []
for (const [k, run] of RUNS.entries()) {
  if (only && +only !== k + 1) continue
  const n = k + 1, port = await free(), log = [], steps = [], errors = [], calls = [], profile = mkdtempSync(join(tmpdir(), 'fresh-')), began = new Date().toISOString()
  const env = { ...process.env, PORT: port }; if (!ai) env.AI = 'off'
  const srv = spawn('node', [...(ai ? [`--env-file=${resolve(ai)}`] : []), 'server.js'], { cwd: ROOT, env, stdio: ['ignore', 'pipe', 'pipe'] })
  srv.stdout.on('data', (d) => log.push(...String(d).split('\n').filter((l) => l.startsWith('ai ')))); srv.stderr.on('data', () => errors.push('the server wrote an error'))
  let ctx, t = Date.now(); const step = (name, saw) => { const now = Date.now(); steps.push({ name, seconds: +((now - t) / 1000).toFixed(2), saw }); t = now }
  const r = { n, began, ...run, size: run.size.join('x'), steps, errors, calls, log }; results.push(r)
  try {
    const base = `http://localhost:${port}`; for (let i = 0; ; i++) { try { if ((await fetch(base + '/api/health')).ok) break } catch {} if (i > 80) throw new Error('the server did not start'); await new Promise((ok) => setTimeout(ok, 50)) }
    r.health = await (await fetch(base + '/api/health')).json(); step('Server started')
    const phone = run.size[0] < 700
    ctx = await chromium.launchPersistentContext(profile, { channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu'], viewport: { width: run.size[0], height: run.size[1] }, hasTouch: phone, deviceScaleFactor: phone ? 2 : 1 })
    const page = ctx.pages()[0] ?? await ctx.newPage(); page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
    page.on('request', (q) => { if (!q.url().startsWith(base) && !/^(data|blob):/.test(q.url())) errors.push('asked another site: ' + new URL(q.url()).host) })
    await page.route('**/api/{makeover,ask,estimate}', async (route) => {
      const c = { at: route.request().url().split('/api/')[1] }; calls.push(c)
      if (calls.length > 1) { c.stopped = true; return route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ error: 'Stopped by the test: one AI request a run.', code: 'busy' }) }) }
      const s = Date.now(); try { const a = await route.fetch({ timeout: 130000, maxRetries: 0 }); c.status = a.status(); c.seconds = +((Date.now() - s) / 1000).toFixed(1); c.answer = await a.json().catch(() => null); await route.fulfill({ response: a }) } catch (e) { c.failed = e.message.split('\n')[0]; await route.abort().catch(() => {}) }
    })
    const shot = (name) => page.screenshot({ path: join(out, `run${n}-${name}.png`) }), text = (s) => page.locator(s).first().innerText(), rest = () => page.waitForFunction(() => document.querySelector('canvas').dataset.settled === '1', null, { timeout: 30000 })
    const level = (l) => page.waitForFunction((l) => document.body.classList.contains('lv-' + l), l, { timeout: 10000 }), list = '#chips', here = async () => `${await text('#path [aria-current="page"] .t')}, ${await page.locator('#meta').textContent()}`
    t = Date.now(); await page.goto(base + '/'); await rest(); step('Showroom open and at rest', await here())
    await page.locator(`${list} [data-floor="${run.floor}"]`).click(); await level('floor'); await rest(); step('Go to the floor', await text('#path [aria-current="page"] .t'))
    await page.locator(`${list} [data-room]`, { hasText: run.room }).click(); await level('room'); await rest(); step('Go into the room', await here()); await shot('room')
    // the request is answered in the room: the wait, the changes landing, the answer, the list, and one undo that puts it all back
    const holds = () => page.evaluate((n) => JSON.stringify(Core.holds(Core.roomsOf(window.__house.house).find((r) => r.name === n))), run.room), before = await holds()
    t = Date.now(); await page.locator('#orb').click(); await page.locator('#say').fill(r.asked = ai ? run.ask : run.off || run.ask); const about = await text('#scope'); if (about !== run.room) throw new Error(`the request is about ${about}`); await page.locator('#go').click(); await page.waitForTimeout(400); r.waiting = await text('#lrun'); await shot('sent')
    await page.waitForFunction(() => document.querySelector('#lampline.fail') || document.querySelector('.lways')?.checkVisibility() || (!document.querySelector('#anscard').hidden && /^(Changed|Nothing)/.test(document.querySelector('#ans-title').textContent)), null, { timeout: 140000 })
    if (await page.locator('#lampline.fail').count()) { r.message = await text('#lrun'); r.by = 'nobody'; throw new Error('no answer: ' + r.message) } await rest(); await shot('answered'); if (await page.locator('[data-ans=sheet]').count()) { await page.locator('[data-ans=sheet]').click(); await page.waitForTimeout(600); await shot('sheet') }
    r.message = await text('#ans-title'); r.answer = await text('#anscard'); r.by = /From the built-in planner/.test(r.answer) ? 'built-in planner' : 'AI'; const was = JSON.parse(before), now = JSON.parse(await holds()), like = (l) => l.map((i) => i.name)
    r.change = { wall: [was.wall, now.wall], floor: [was.floor, now.floor], added: like(now.items.filter((i) => !was.items.some((x) => x.id === i.id))), gone: like(was.items.filter((i) => !now.items.some((x) => x.id === i.id))), moved: like(now.items.filter((i) => was.items.some((x) => x.id === i.id && (Math.abs(x.x - i.x) > .01 || Math.abs(x.z - i.z) > .01 || Math.abs(x.rot - i.rot) > .01)))), spend: Core.spend(now), problems: await page.evaluate((n) => Core.check(Core.roomsOf(window.__house.house).find((r) => r.name === n)).map((p) => p.text), run.room) }
    step('Ask, and the room changes', `${r.message}, from the ${r.by}`); if (r.change.problems.length) throw new Error('the room does not pass check(): ' + r.change.problems.join('; '))
    if (await page.locator('[data-ans=undo]:visible').count()) { t = Date.now(); await page.locator('[data-ans=undo]:visible').click(); await page.waitForTimeout(500); await rest(); if (await holds() !== before) throw new Error('undo did not put the room back exactly'); step('Undo all', await here()); await shot('undone') }
    t = Date.now(); await page.locator('#anscard .x:visible').click().catch(() => {}); await page.locator('#stack [data-level=house], #path .first .to').first().click(); await level('house'); await rest(); await page.locator('#tally').click(); await page.waitForTimeout(500); r.shop = await text('#newcard'); step('Back to the house, open the list', (r.shop.match(/Whole house\s+(\$[\d,]+)/) || [])[1] ?? 'nothing to buy'); await shot('list')
    r.ok = !errors.length
  } catch (e) { r.ok = false; r.broke = e.message.split('\n')[0] } finally { await ctx?.close(); srv.kill(); rmSync(profile, { recursive: true, force: true }) }
  console.log(`run ${n}: ${r.ok ? 'ok' : 'BROKE ' + (r.broke ?? errors.join('; '))}. ${r.by ?? ''} ${calls.length} call(s), ${calls.filter((c) => c.stopped).length} stopped. ${r.message ?? ''}`); if (!r.ok) process.exitCode = 1
  writeFileSync(join(out, 'runs.json'), JSON.stringify(results, null, 2))
}
