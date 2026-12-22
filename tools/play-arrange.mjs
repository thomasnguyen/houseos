// Plays the showroom like a visitor, with a mouse at 1440x900 and a finger at 390x844: pick, move, turn, undo, redo, swap,
// put back, keep, lock, and moves that must be refused. After every step it checks the total against the catalog, and that
// no piece in the house stands in a wall, a doorway or another piece.
//   node tools/play-arrange.mjs [--bench] [--shots <dir>]      --bench: also the frame times at 2880x1800, on its own, last
import { spawn } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { createServer } from 'node:net'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..'), at = process.argv.indexOf('--shots'), dir = at > 0 ? resolve(process.argv[at + 1]) : null; if (dir) mkdirSync(dir, { recursive: true })
const port = await new Promise((ok) => { const s = createServer().listen(0, () => { const p = s.address().port; s.close(() => ok(p)) }) })
const srv = spawn('node', ['server.js'], { cwd: ROOT, env: { ...process.env, PORT: port, AI: 'off' }, stdio: 'ignore' }), url = `http://localhost:${port}/?focus=room:Living%20room`
const wait = (ms) => new Promise((r) => setTimeout(r, ms)); let browser, failed = 0

async function play(name, viewport, finger, { extra = false, still = false } = {}) {
  const ctx = await browser.newContext({ viewport, hasTouch: finger, isMobile: finger, deviceScaleFactor: finger ? 2 : 1, reducedMotion: still ? 'reduce' : 'no-preference' }), page = await ctx.newPage(), cdp = await ctx.newCDPSession(page), faults = [], lines = [], ok = (s) => lines.push(`  ok  ${s}`); page.on('pageerror', (e) => faults.push(e.message)); page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') faults.push(m.text()) })
  if (extra && !finger) await page.route(/sf-103\.glb/, (r) => r.abort())
  await page.goto(url); await page.waitForSelector("canvas[data-settled='1']")
  const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) })
  const down = ([x, y]) => (finger ? touch('touchStart', [[x, y]]) : page.mouse.move(x, y).then(() => page.mouse.down())), go = ([x, y]) => (finger ? touch('touchMove', [[x, y]]) : page.mouse.move(x, y)), up = () => (finger ? touch('touchEnd', []) : page.mouse.up())
  const item = (n) => page.evaluate((n) => { const r = window.__house.floors[0].rooms.find((r) => r.room.name === 'Living room').room; return r.items.find((i) => i.name === n || i.sku === n) }, n)
  const where = (n, o = [.5]) => item(n).then((i) => page.evaluate(([id, o]) => window.__house.whereIs(id, ...o), [i.id, o])), text = (s) => page.textContent(s), rest = async () => { await page.waitForFunction(() => window.__house.resting()); await wait(60) }
  const tap = async (n) => { const p = await where(n); await down(p); await wait(30); await up(); await rest() }, press = async (sel) => { const b = page.locator(sel).first(); await (finger ? b.tap() : b.click()); await wait(120); await rest() }
  const drag = async (n, dx, dz, { hold, release = true } = {}) => { const a = await where(n, [.3]), b = await where(n, [.3, dx, dz]); await down(a); for (let k = 1; k <= 14; k++) { await go([a[0] + (b[0] - a[0]) * k / 14, a[1] + (b[1] - a[1]) * k / 14]); await wait(16) } await wait(60); const seen = hold && await hold(); if (release) { await up(); await wait(40); await rest() } return seen }
  const sound = async (total, step) => { const s = await page.evaluate(() => { const C = window.Core, rooms = C.roomsOf(window.__house.house); return { bad: rooms.flatMap((r) => C.check(r).map((s) => s.text)), sum: rooms.flatMap((r) => r.items).reduce((s, i) => s + (i.sku ? i.price : 0), 0), drift: window.__house.floors.flatMap((f) => f.rooms.flatMap((r) => r.pieces.filter((p) => Math.hypot(p.position.x - p.userData.item.x, p.position.z - p.userData.item.z) > 1e-6 || !p.parent).map((p) => p.userData.item.name))) } }); assert.deepEqual(s.bad, [], step); assert.deepEqual(s.drift, [], step + ': drawn where the data says'); assert.equal(s.sum, total, step); await wait(260); assert.equal(await text('#total'), '$' + total.toLocaleString('en-US'), step); if (dir) await page.screenshot({ path: join(dir, `${name}-${step.replace(/\W+/g, '-')}.png`) }); ok(step) }
  const drawn = async (ms) => { const n = await page.evaluate(() => window.__house.stat.drawn); await wait(ms); return (await page.evaluate(() => window.__house.stat.drawn)) - n }, same = (a, b, m) => assert.ok(Math.hypot(a.x - b.x, a.z - b.z) < 1e-6 && Math.abs(a.rot - b.rot) < 1e-6, m), T = 1355; await wait(100)
  try {
    if (extra) { // the ways in that the main run does not take
      const c = await item('Armchair')
      if (finger) { // rest a finger on a piece that is not selected: it lifts, and moves
        const a = await where('Armchair', [.3]), b = await where('Armchair', [.3, -.4, .4]); await down(a); await wait(450); assert.equal(await page.evaluate(() => window.__house.held), true, 'press and hold lifts'); for (let k = 1; k <= 8; k++) { await go([a[0] + (b[0] - a[0]) * k / 8, a[1] + (b[1] - a[1]) * k / 8]); await wait(16) } await up(); await wait(40); await rest(); assert.ok(Math.abs((await item('Armchair')).x - c.x + .4) < .06); await sound(T, 'press and hold moves a piece'); await tap('Armchair'); await wait(300)
        const h = await page.evaluate(() => document.querySelector('.panel').offsetHeight); assert.ok(h < 844 * .42, `sheet ${h}`)
      } else {
        const tv = await item('TV'), sb = await item('Sideboard'); await drag('Sideboard', -.7, -.5); const tv2 = await item('TV'), sb2 = await item('Sideboard'); assert.ok(Math.hypot(sb2.x - sb.x, sb2.z - sb.z) > .3); assert.ok(Math.hypot(tv2.x - tv.x - sb2.x + sb.x, tv2.z - tv.z - sb2.z + sb.z) < 1e-6); await sound(T, 'the TV goes with its sideboard')
        await page.keyboard.press('Meta+z'); await wait(60); await rest(); same(await item('Sideboard'), sb, 'Cmd-Z'); await page.keyboard.press('Shift+Meta+z'); await wait(60); await rest(); same(await item('TV'), tv2, 'Shift-Cmd-Z'); await page.keyboard.press('Meta+z'); await wait(60); await rest(); await sound(T, 'undo and redo from the keyboard'); await page.keyboard.press('Escape')
        await tap('Armchair'); await page.keyboard.press('r'); await wait(60); await rest(); assert.ok(Math.abs(Math.cos((await item('Armchair')).rot - c.rot)) < 1e-6); await page.keyboard.press('l'); assert.equal((await text('[data-act=lock]')).trim(), 'Locked'); await page.keyboard.press('l'); await drag('Armchair', -.4, .4, { hold: () => page.keyboard.press('Escape') }); await sound(T, 'R turns, L locks, Escape lets a held piece go home'); await page.keyboard.press('Escape'); assert.equal(await text('#title'), 'Living room')
        await tap('Sofa'); await wait(900); await page.locator('[data-key="SF-103"]').click(); await wait(500); assert.equal(await text('#sub'), "That one didn't load. The sofa stays."); await sound(T, 'a model that does not load changes nothing'); 
        await page.locator('[data-key="SF-102"]').click(); await wait(100); await rest(); await sound(T + 540, 'and the next one still swaps')
        await page.evaluate(() => { const h = window.__house; h.focusRoom(h.floors[0].rooms.find((r) => r.room.name === 'Kitchen').room.id) }); await rest(); const lamp = await page.evaluate(() => { const h = window.__house, f = h.floors[0].rooms.find((r) => r.room.name === 'Kitchen').room.fittings.find((f) => f.kind === 'pendant'); return h.whereIs(f.id, .95) })
        await page.mouse.click(...lamp); await wait(250); assert.equal(await text('#title'), 'Pendant lamp'); assert.equal(await text('#sub'), 'Part of the house. It stays where it is.'); assert.equal(await page.locator('.cards').count(), 0); await sound(T + 540, 'a lamp that is part of the house says so')
      }
      assert.deepEqual(faults.filter((f) => finger || !/ERR_FAILED|SF-103|sf-103|Failed to fetch|TypeError/.test(f)), []); console.log([name, ...lines].join('\n')); return await ctx.close()
    }
    const chair = await item('Armchair'), az = await page.evaluate(() => window.__house.view.az)
    if (finger) { await drag('Armchair', -.6, .3); same(await item('Armchair'), chair, 'a finger moved a piece it had not tapped'); assert.notEqual(await page.evaluate(() => window.__house.view.az), az); await sound(T, 'a finger on a piece it has not tapped turns the camera') }
    await tap('Armchair'); assert.equal(await text('#title'), 'Armchair'); assert.match(await text('#sub'), /0\.80 × 0\.80 m · yours/); assert.match(await text('#fits'), /of 3 armchairs/); await sound(T, 'tap selects')
    await page.waitForSelector("canvas[data-settled='1']"); await wait(400); assert.equal(await drawn(1000), 0, 'draws at rest with a piece selected'); ok('0 frames in a second, selected')
    const still = await drag('Armchair', -.5, .4, { hold: async () => { await wait(300); return drawn(1000) } }); assert.equal(still, 0, 'draws while a held piece is still'); const moved = await item('Armchair'); assert.ok(Math.abs(moved.x - chair.x + .5) < .06 && Math.abs(moved.z - chair.z - .4) < .06, `asked for -0.5, 0.4 and got ${moved.x - chair.x}, ${moved.z - chair.z}`); await sound(T, 'move')
    await press('[data-act=turn]'); const turned = await item('Armchair'); assert.ok(Math.abs(Math.cos(turned.rot - moved.rot)) < 1e-6 && Math.sin(turned.rot - moved.rot) < 0); await sound(T, 'turn a quarter clockwise')
    await press('[data-act=undo]'); same(await item('Armchair'), moved, 'undo the turn'); await press('[data-act=undo]'); same(await item('Armchair'), chair, 'undo the move'); await sound(T, 'undo twice')
    await press('[data-act=redo]'); await press('[data-act=redo]'); same(await item('Armchair'), turned, 'redo'); await sound(T, 'redo twice')
    await press('[data-act=undo]'); await press('[data-act=undo]')
    const no = await drag('Armchair', 7.02 - 8.4, -.08, { hold: () => text('#sub') }); assert.equal(no, 'The coffee table is in the way.'); await sound(T, 'refused by the coffee table'); await press('[data-act=undo]'); same(await item('Armchair'), chair, 'undo what slid')
    const wall = await drag('Armchair', 2.4, 0, { hold: () => text('#sub') }); assert.equal(wall, "That's through the wall."); await sound(T, 'refused by the wall'); await press('[data-act=undo]')
    if (finger) { const c = await item('Armchair'); await drag('Armchair', -.4, .5, { release: false }); const p = await where('Armchair'); await touch('touchStart', [p, [p[0] + 80, p[1]]]); await touch('touchEnd', []); await wait(60); await rest(); same(await item('Armchair'), c, 'a second finger cancels'); await sound(T, 'a second finger cancels the move') }
    await press('[data-act=lock]'); assert.equal((await text('[data-act=lock]')).trim(), 'Locked'); const l = await item('Armchair'); await drag('Armchair', -.5, .4); same(await item('Armchair'), l, 'a locked piece moved'); assert.match(await text('#sub'), /The armchair is locked/); await press('[data-act=lock]'); await sound(T, 'lock')
    await press('#toroom'); assert.equal(await text('#title'), 'Living room'); await tap('Sofa'); await wait(900); const sofa = await item('Sofa')
    await press('[data-key="SF-104"]'); assert.equal(await text('#title'), 'Channelled curved sofa, rust'); assert.equal(await text('#diff'), '+$980'); await sound(T + 980, 'try the $980 sofa')
    await press('[data-key="SF-102"]'); assert.equal(await text('#diff'), '+$540'); await sound(T + 540, 'try the $540 sofa instead')
    await press('[data-act=back]'); same(await item('Sofa'), sofa, 'put back'); assert.equal((await item('Sofa')).id, sofa.id); assert.equal(await text('#diff'), ''); await sound(T, 'put the sofa back')
    await press('[data-key="SF-101"]'); await press('[data-act=keep]'); await wait(300); assert.equal(await text('#diff'), ''); await sound(T + 890, 'keep the $890 sofa')
    await press('[data-act=undo]'); await sound(T, 'undo the swap'); await press('[data-act=redo]'); await sound(T + 890, 'redo the swap'); assert.match(await text('.cards li:nth-child(2)'), /^Sofa.*yours/); await press(`[data-key="${sofa.id}"]`); assert.equal(await text('#diff'), '−$890'); same(await item('Sofa'), sofa, 'yours'); await sound(T, 'your own sofa from its card')
    await press('[data-act=keep]'); await press('#toroom'); const lamp = await item('LP-112'); await tap('LP-112'); await wait(700); await press('[data-key="LP-111"]'); assert.equal(await text('#diff'), '+$75'); assert.equal(lamp.price, 70); await sound(T + 75, 'swap a lamp'); await press('[data-act=back]')
    await page.evaluate(() => window.__house.focusHouse()); await rest(); await press('[data-act=undo]'); await wait(1200); await rest(); assert.equal(await text('#title'), 'Living room'); await sound(T + 75, 'undo from the whole house goes to the room')
    assert.deepEqual(faults, []); assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  } catch (e) { failed++; lines.push(`  FAILED ${e.message}\n${(e.stack || '').split('\n').find((l) => /play-arrange/.test(l))} ${faults.join(' | ')}`); if (dir) await page.screenshot({ path: join(dir, `${name}-FAILED.png`) }) }
  console.log([name, ...lines].join('\n')); await ctx.close()
}
try {
  for (let i = 0; i < 60; i++) { try { if ((await fetch(url)).ok) break } catch {} await wait(250) }
  browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu'] })
  await Promise.all([play('desktop', { width: 1440, height: 900 }, false), play('phone', { width: 390, height: 844 }, true), play('desktop, other ways in', { width: 1440, height: 900 }, false, { extra: true }), play('phone, other ways in, reduced motion', { width: 390, height: 844 }, true, { extra: true, still: true })]) // side by side: nothing here is timed, and --bench runs alone afterwards
  if (process.argv.includes('--bench')) { const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 }); await page.goto(url); await page.waitForSelector("canvas[data-settled='1']"); console.log('orbiting the room', await page.evaluate(() => window.__house.bench())); console.log('dragging a piece', await page.evaluate(() => window.__house.bench({ drag: true }))); await page.evaluate(() => window.__house.focusHouse()); await wait(3000); console.log('orbiting the house', await page.evaluate(() => window.__house.bench())) }
} finally { await browser?.close(); srv.kill() }
console.log(failed ? `${failed} run failed` : 'every run passed'); process.exit(failed ? 1 : 0)
