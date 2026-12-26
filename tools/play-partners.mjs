// Plays the two things HouseOS keeps, in the page: what Ask remembers (Supermemory) and "My houses" (WorkOS AuthKit). At 1440x900 and 390x844.
//   node tools/play-partners.mjs [--shots <dir>]
// The house server is tools/convex-stub.mjs and WorkOS is tools/workos-stub.mjs; WorkOS's own browser package is the real one, so the PKCE
// exchange, the state and the way back are played for real. What the server does with a token is played in tools/play-convex.mjs.
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { createServer } from 'node:net'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright-core'
import { fakeConvex } from './convex-stub.mjs'
import { CLIENT, fakeWorkOS } from './workos-stub.mjs'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..'), dir = process.argv.includes('--shots') && resolve(process.argv[process.argv.indexOf('--shots') + 1]); if (dir) mkdirSync(dir, { recursive: true })
const wait = (ms) => new Promise((r) => setTimeout(r, ms)), until = async (what, f, ms = 15000) => { let e; for (const end = Date.now() + ms; Date.now() < end; await wait(60)) { try { const v = await f(); if (v) return v } catch (x) { e = x } } throw new Error(`waited too long: ${what}${e ? ' (' + e.message.slice(0, 200) + ')' : ''}`) }
const port = await new Promise((ok) => { const s = createServer().listen(0, () => { const p = s.address().port; s.close(() => ok(p)) }) }), base = `http://localhost:${port}`, env = { ...process.env, PORT: String(port), AI: 'off' }; for (const k of Object.keys(env)) if (/^(ANTHROPIC_API_KEY|AI_PROXY_|CONVEX_)/.test(k)) delete env[k]
const server = spawn('node', ['server.js'], { cwd: ROOT, env, stdio: 'ignore' }), workos = await fakeWorkOS(); let browser, failed = false

async function play(name, [width, height]) {
  const back = fakeConvex({ slow: 60, answer: () => ({ reply: 'Fine as it is.', changes: [], cannot: [] }), status: { ask: true, memory: true, workos: { clientId: CLIENT, api: workos.base } } }), phone = width < 600
  const visitor = async (path = '/?showroom', more = {}) => {
    const ctx = await browser.newContext({ viewport: { width, height }, isMobile: phone, hasTouch: phone, deviceScaleFactor: phone ? 2 : 1, reducedMotion: 'reduce', ...more }), page = await ctx.newPage(), faults = []; page.on('pageerror', (e) => faults.push(e.message)); await (more.back || back).give(page); await page.goto(base + path)
    const v = { ctx, page, faults, ready: () => until('the house', () => page.evaluate(() => document.body.classList.contains('ready') && !document.getElementById('top').hidden)), text: () => page.locator('#keepcard').innerText(), says: (words) => until(`the card to say ${words}`, async () => words.test(await v.text())), does: (what) => page.click(`[data-keep="${what}"]`), shot: async (s) => { if (dir) { await wait(250); await page.screenshot({ path: join(dir, `${name}-${s}.png`) }) } }, houses: async () => { await page.click('#which'); await page.click('#my-houses') } }
    v.fits = async () => { const b = await page.locator('#keepcard').boundingBox(); assert(b.x >= 0 && b.y >= 0 && b.x + b.width <= width + 1 && b.y + b.height <= height + 1, `the card is off the screen: ${JSON.stringify(b)}`) }; await v.ready(); return v
  }
  // ---------- Ask opened before the house server has answered: a late "no AI here" doesn't put Ask on the built-in planner ----------
  { let status, health; const gate = () => { let open; const shut = new Promise((ok) => { open = ok }); return { open, shut } }; status = gate(); health = gate(); let asked = false
    const early = { give: async (page) => { await back.give(page); await page.route('**/vendor/live.js', async (r) => { await status.shut; await r.fallback() }); await page.route('**/api/health', async (r) => { asked = true; await health.shut; await r.continue() }) } }, e = await visitor('/?showroom', { back: early })
    await e.page.click('#orb'); await until('the old check to be on its way', () => asked); status.open(); await until('the house server', () => e.page.isVisible('#lmem')); const late = e.page.waitForResponse('**/api/health'); health.open(); await (await late).finished(); await wait(200)
    await e.page.fill('#say', 'Something warmer'); await e.page.click('#go'); await until('Ask to reach the house server', () => /house=/.test(e.page.url())); assert.deepEqual(e.faults, []); await e.ctx.close(); back.log.length = 0 }
  // ---------- what Ask remembers ----------
  const a = await visitor(); await a.page.click('#orb'); await until('the line under Ask', () => a.page.isVisible('#lmem')); assert.match(await a.page.innerText('#lmem'), /Supermemory keeps what you ask here/); await a.shot('ask-line')
  await a.page.click('#lmem button'); await a.says(/Nothing yet/); await a.says(/another company/); await a.fits(); await a.shot('memory-empty'); await a.page.keyboard.press('Escape'); assert(await a.page.isHidden('#keepcard'))
  await a.page.click('#orb'); await a.page.fill('#say', 'We have a cat, so no glass tables in the living room'); await a.page.click('#go'); const slug = await until('the house to have a link', () => /house=([\w-]+)/.exec(a.page.url())?.[1]); await until('the answer', () => back.log.some((l) => l.name === 'asks.start')); await wait(500); back.houses.get(slug).memories = ['Has a cat and wants no glass tables', 'Prefers oak and other warm woods <b>always</b>']
  await until('Ask to be open again', async () => { if (await a.page.isVisible('#lmem')) return true; await a.page.keyboard.press('Escape'); await a.page.click('#orb', { timeout: 500 }); return false })
  await a.page.click('#lmem button'); await a.says(/no glass tables/); await a.says(/<b>always<\/b>/); await a.fits(); await a.shot('memory'); await a.does('clear'); await a.says(/can’t be undone/); await a.fits(); await a.shot('memory-clear'); await a.does('no'); await a.says(/Clear what it remembers/); await a.does('clear'); await a.does('forget'); await a.says(/Cleared/); assert.deepEqual(back.houses.get(slug).memories, []); await a.does('close')
  // ---------- signing in, and back in the same house ----------
  await a.houses(); await a.says(/Every link works without it/); await a.fits(); await a.shot('signed-out'); assert.equal(workos.log.length, 0, 'WorkOS hears nothing before the button is pressed'); await a.does('in'); await until('to be back', () => a.page.url().startsWith(base) && !/signed-in/.test(a.page.url())); await a.ready(); assert(a.page.url().includes(slug), 'back in the same house'); await a.says(/No houses kept yet/); await a.fits(); await a.shot('houses-none')
  const way = workos.log.find((l) => l.path === '/user_management/authorize').search; assert(!way.includes(slug), 'the house’s link is not told to WorkOS'); assert.match(way, /code_challenge_method=S256/); assert(way.includes(encodeURIComponent(base + '/signed-in.html'))); assert(!/code=|state=/.test(a.page.url()))
  await a.does('keep'); await a.says(/Kept/); await a.says(/open now/); await a.fits(); await a.shot('houses'); assert.deepEqual(back.kept.map((k) => [k.user, k.slug]), [['user_standin_ann', slug]])
  await a.page.reload(); await a.ready(); await a.houses(); await a.says(/open now/); // still signed in after a reload
  // ---------- another device: the house is there ----------
  const b = await visitor(); await b.houses(); await b.does('in'); await b.page.waitForSelector('#keepcard a.mem'); await b.shot('other-device'); assert(!/open now/.test(await b.text())); await b.page.click('#keepcard a.mem'); await until('the house to open', () => b.page.url().includes(slug)); await b.ready()
  await b.houses(); await b.says(/open now/); await b.does('drop'); await b.says(/Removed from your account/); assert.equal(back.kept.length, 0); assert(back.houses.has(slug)); await b.does('out'); await b.says(/Signed out/); assert.deepEqual(await b.page.evaluate(() => Object.keys(localStorage).filter((k) => /workos|signed/.test(k))), []); await b.page.reload(); await b.ready(); await b.houses(); await b.says(/Sign in to find/)
  // ---------- what was changed in a house without a link is still there after signing in ----------
  const c = await visitor('/?focus=room:Living%20room'); await c.page.evaluate(() => { const r = window.Core.roomsOf(window.__house.house ?? window.__house.view?.house).find((r) => r.name === 'Living room'); r.wall = '#123456' }).catch(() => {}); await c.page.keyboard.press('Escape'); await c.houses(); await c.does('in'); await until('to be back', () => c.page.url().startsWith(base) && !/signed-in/.test(c.page.url())); await c.ready(); await c.says(/My houses/)
  const at = /house=([\w-]+)/.exec(c.page.url())?.[1]; assert(at, 'it was given a link first'); assert.equal(back.room(at, 'Living room').wall, '#123456')
  // ---------- not signed in: refused at WorkOS, a code from elsewhere, a wrong state ----------
  const d = await visitor(); workos.me.refuse = true; await d.houses(); await d.does('in'); await until('it to say so', async () => /You are not signed in/.test(await d.page.innerText('body'))); await d.shot('refused'); workos.me.refuse = false; await d.page.click('#back'); await d.ready()
  const exchanged = () => workos.log.filter((l) => l.method === 'POST' && l.path === '/user_management/authenticate').length, n = exchanged();
  await d.page.goto(`${base}/signed-in.html?code=code_of_somebody_else&state=${encodeURIComponent('{"n":"guess"}')}`); await until('it to be turned away', async () => /You are not signed in/.test(await d.page.innerText('body')));
  await d.page.evaluate(() => sessionStorage.setItem('houseos-signing-in', JSON.stringify({ n: 'mine', workos: {}, to: '//evil.example/x' }))); await d.page.goto(`${base}/signed-in.html?code=x&state=${encodeURIComponent('{"n":"not mine"}')}`); await until('a wrong state to be turned away', async () => /You are not signed in/.test(await d.page.innerText('body'))); assert.equal(new URL(await d.page.getAttribute('#back', 'href'), base).origin, base); assert.equal(exchanged(), n, 'neither code was used')
  // ---------- WorkOS down: said plainly, and the house goes on ----------
  workos.me.down = true; await a.page.reload(); await a.ready(); await a.houses(); await a.says(/didn’t work|can’t be reached/); await a.does('close'); workos.me.down = false
  // ---------- a view-only link, and a server without the keys ----------
  const view = back.does['houses.viewLink']({ slug }).viewSlug, e = await visitor(`/?house=${view}`); assert(await e.page.isHidden('#lmem')); await e.houses(); await e.does('in'); await until('to be back', () => e.page.url().startsWith(base) && !/signed-in/.test(e.page.url())); await e.ready(); await e.says(/can only look/); assert.equal(await e.page.locator('[data-keep="keep"]').count(), 0); await e.fits()
  const bare = fakeConvex({ status: { ask: true } }), f = await visitor('/?showroom', { back: bare }); await f.page.click('#orb'); await wait(300); assert(await f.page.isHidden('#lmem'), 'no key, no line'); await f.page.keyboard.press('Escape'); await f.page.click('#which'); assert(await f.page.isHidden('#my-houses'), 'no client id, no way to sign in'); assert(!(await f.page.evaluate(() => performance.getEntriesByType('resource').some((r) => /vendor\/account/.test(r.name)))), 'and WorkOS’s package is not fetched')
  for (const v of [a, b, c, d, e, f]) { assert.deepEqual(v.faults, []); await v.ctx.close() }
  console.log(`${name}: memory shown, cleared; signed in, kept, found on another device, removed, signed out; refused, forged and broken sign-ins; view-only; no keys`)
}
try {
  await until('the page', async () => (await fetch(base)).ok); browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu'] })
  for (const [name, size] of [['desktop', [1440, 900]], ['phone', [390, 844]]]) { workos.log.length = 0; await play(name, size) }
} catch (e) { failed = true; console.error(e) } finally { await browser?.close(); workos.stop(); server.kill() }
process.exit(failed ? 1 : 0)
