// Plays the interface over the house (docs/design/14-ui.md): sheets that open, close and open again, a window that crosses 1024, a swap that is
// really refused, a scan that builds in one camera move, houses of many floors, the keyboard, and the page with no 3D. AI off, its own server. About half a minute.
//   node tools/play-dock.mjs [--only <word in a name>]
import { spawn } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { createServer } from 'node:net'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..'), only = process.argv.includes('--only') ? process.argv[process.argv.indexOf('--only') + 1] : '', wait = (ms) => new Promise((r) => setTimeout(r, ms))
const port = await new Promise((ok) => { const s = createServer().listen(0, () => { const p = s.address().port; s.close(() => ok(p)) }) })
const srv = spawn('node', ['server.js'], { cwd: ROOT, env: { ...process.env, PORT: port, AI: 'off' }, stdio: 'ignore' }), base = `http://localhost:${port}`; let browser, failed = 0
const LONG = readFileSync(join(ROOT, 'test/long-house.json')), BARE = Buffer.from(JSON.stringify({ floors: [{ rooms: [{ name: 'Spare room', poly: [[0, 0], [4, 0], [4, 4], [0, 4]], openings: [{ type: 'door', edge: 2, start: .2, width: .8 }], items: [] }] }] }))
const SIZES = [[390, 844], [360, 740], [768, 1024]]

async function run(name, [width, height], f, { path = '/', no3d = false } = {}) {
  if (only && !name.includes(only)) return
  const finger = width < 1024, ctx = await browser.newContext({ viewport: { width, height }, hasTouch: finger, isMobile: finger && !name.includes('1024'), deviceScaleFactor: 1 }), page = await ctx.newPage(), faults = [], label = `${name} at ${width}x${height}`
  page.on('pageerror', (e) => faults.push(e.message)); page.on('response', (r) => { if (r.status() >= 400) faults.push(`${r.status()} ${r.url()}`) }); page.on('console', (m) => { if (!no3d && (m.type() === 'error' || m.type() === 'warning')) faults.push(m.text()) })
  const h = {
    page, faults, height, phone: width <= 720, press: async (s) => { const b = page.locator(s).first(); await (finger ? b.tap() : b.click()); await wait(80) }, idle: async () => { await page.waitForFunction(() => window.__house.resting()); await wait(420) },
    slot: () => page.evaluate(() => { const s = document.querySelector('#slot'), r = s.getBoundingClientRect(), kids = [...s.querySelectorAll('section:not([hidden]) > *')].filter((e) => e.offsetParent), d = document.querySelector('#dock').getBoundingClientRect(); return { gap: Math.round(d.top - r.bottom), top: r.top, height: Math.round(r.height), slack: kids.length ? Math.round(r.bottom - kids[kids.length - 1].getBoundingClientRect().bottom) : 0, share: innerHeight - r.top, shown: r.width > 0 && !s.hidden } }),
    room: async (n) => { await page.evaluate((n) => { const h = window.__house; h.focusRoom(h.floors.flatMap((f) => f.rooms).find((r) => r.room.name === n).room.id) }, n); await h.idle() },
    pick: async (n) => { const p = await page.evaluate((n) => { const h = window.__house; return h.whereIs(window.Core.findRoom(h.house, h.focus.room).room.items.find((i) => i.name === n || i.sku === n).id, .5) }, n); await (finger ? page.touchscreen.tap(...p) : page.mouse.click(...p)); await h.idle() },
    file: async (buffer) => { await h.press('#which'); await h.press(`#menu [data-start="${await page.locator('#another').isVisible() ? 'another' : 'mine'}"]`); await page.setInputFiles('#file', { name: 'scan.json', mimeType: 'application/json', buffer }) },
    built: async (skip = true) => { await page.waitForSelector('body.building'); if (skip) await h.press("[data-start='skip']"); await page.waitForFunction(() => !document.body.matches('.building'), null, { timeout: 30000 }); await h.idle() },
    focus: () => page.evaluate(() => { const a = document.activeElement; return a.id || a.dataset.start || a.dataset.room || a.tagName }),
  }
  try {
    if (no3d) await page.addInitScript(() => { const g = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (t, ...a) { return /webgl/.test(t) ? null : g.call(this, t, ...a) } })
    await page.goto(base + path); await (no3d ? page.waitForSelector('body.plain') : page.waitForSelector("canvas[data-settled='1']")); await wait(300)
    const said = await f(h); assert.deepEqual(faults, []); assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'no sideways scroll'); console.log(`  ok  ${label}${said ? ': ' + said : ''}`)
  } catch (e) { failed++; console.log(`  FAILED ${label}: ${e.message} ${(e.stack || '').split('\n').find((l) => /play-dock/.test(l))?.trim()} ${faults.join(' | ')}`) }
  await ctx.close()
}

// Every sheet: how much of the window it takes with the dock (42 percent, the old panel's limit), and that it stands on the dock each time it opens.
const sheets = async (h) => {
  const total = '#tally', gap = h.phone ? 8 : 10, out = []
  const see = async (what, open, close) => { const seen = []; for (let k = 0; k < 3; k++) { await open(); await wait(420); const s = await h.slot(); assert.equal(s.shown, true, what); assert.equal(s.gap, gap, `${what}, opened ${k + 1} times: the gap to the dock`); assert.ok(s.share <= h.height * .42 + .5, `${what}: ${s.share} of ${h.height}`); seen.push(s.share); await close(); await wait(260); assert.equal((await h.slot()).shown, false, what + ' closed') } assert.equal(new Set(seen).size, 1, `${what}: ${seen}`); out.push(`${what} ${(seen[0] / h.height * 100).toFixed(1)}%`) }
  await see('house list', () => h.press(total), () => h.press(total)); await h.room('Living room'); await see('room list', () => h.press(total), () => h.press('#newcard .x'))
  for (const n of ['Sofa', 'Armchair']) { await h.pick(n); await see(`${n.toLowerCase()} catalog`, () => h.press('#swap'), () => h.press('#fitcard .x')); await h.press('.act.done') }
  return out.join(', ')
}
const crossing = async (h) => { // a sheet was used, then the window grows past 1024 and comes back
  await h.press('#tally'); await wait(420); await h.press('#tally'); await wait(300); await h.page.setViewportSize({ width: 1440, height: 900 }); await wait(700); let s = await h.slot(); assert.equal(s.shown, false, 'at the house the list waits to be asked for'); await h.press('#tally'); await wait(450); s = await h.slot(); assert.equal(s.shown, true); assert.equal(s.top, 16); assert.ok(s.slack <= 8, `the list ends where its words do: ${s.slack} px left over`); await h.press('#tally'); await wait(300); await h.room('Living room'); await wait(450); s = await h.slot(); assert.equal(s.shown, true, 'in a room the card opens by itself'); assert.equal(s.top, 16); assert.ok(s.slack <= 8, `the card ends where its words do: ${s.slack} px left over`)
  await h.press('#tally'); await wait(300); await h.press('#tally'); await wait(450); s = await h.slot(); assert.equal(s.top, 16); assert.ok(s.slack <= 8); await h.page.setViewportSize({ width: 768, height: 1024 }); await wait(600); await h.press('#tally'); await wait(450); s = await h.slot(); assert.equal(s.gap, 10)
}
const refusals = async (h) => { // a file that is not a house, twice, with a visit to the house between
  for (let k = 0; k < 2; k++) { await h.file(Buffer.from('nope')); await wait(700); assert.equal(await h.focus(), 'other'); if (h.phone) assert.equal((await h.slot()).gap, 8); await h.page.keyboard.press('Escape'); await wait(500); assert.equal(await h.focus(), 'which', 'the keyboard is back where it was') }
}
// Your own sofa, put back after the new one was moved: it fits there, and would cut the bookshelf off. Nothing is stubbed.
const refused = async (h) => {
  await h.pick('Sofa'); if (h.phone) await h.press('#swap'); await h.press('[data-key="SF-102"]'); await h.idle(); await h.press('[data-act=keep]'); await wait(300)
  const at = (o) => h.page.evaluate((o) => { const h = window.__house, i = window.Core.findRoom(h.house, h.focus.room).room.items.find((i) => i.sku === 'SF-102'); return { p: h.whereIs(i.id, ...o), x: i.x, z: i.z, id: i.id } }, o); if (h.phone) { await h.press('#fitcard .x'); await h.idle() } const a = await at([.3]), b = await at([.3, .6, -.9])
  await h.page.mouse.move(...a.p); await h.page.mouse.down(); for (let k = 1; k <= 14; k++) { await h.page.mouse.move(a.p[0] + (b.p[0] - a.p[0]) * k / 14, a.p[1] + (b.p[1] - a.p[1]) * k / 14); await wait(16) } await wait(80); await h.page.mouse.up(); await h.idle(); const moved = await at([.5]); assert.ok(Math.hypot(moved.x - a.x - .6, moved.z - a.z + .9) < .1, `moved to ${moved.x - a.x}, ${moved.z - a.z}`)
  const total = () => h.page.textContent('#roomsum'), was = await total(); if (h.phone) await h.press('#swap'); const mine = h.page.locator('.card:not([aria-current]):has(.mine)'); assert.equal(await mine.count(), 1, 'your own sofa is offered'); await (h.phone ? mine.tap() : mine.click()); await wait(200)
  assert.equal(await h.page.textContent('#line'), 'That one would cut the bookshelf off from the door.'); assert.equal(await h.page.locator(h.phone ? '#bubble' : '#line').isVisible(), true); assert.equal(await mine.getAttribute('aria-disabled'), 'true'); assert.equal(await total(), was); const now = await at([.5]); assert.deepEqual([now.id, now.x, now.z], [moved.id, moved.x, moved.z], 'the sofa that was there stays')
}
// A scan builds, and the camera has one move: where the build leaves it is where it stays when the chips and the card arrive.
const oneMove = (buffer) => async (h) => {
  await h.press('#which'); await h.press("#menu [data-start='mine']"); if (buffer) await h.page.setInputFiles('#file', { name: 'scan.json', mimeType: 'application/json', buffer }); else await h.press("#ways [data-start='scan']"); await h.page.waitForSelector('body.building'); await wait(1500)
  await h.page.evaluate(() => { const at = [], b = document.body, go = () => { const v = window.__house.view; at.push([b.matches('.building'), v.dist, v.pan.x, v.pan.y]); window.__at = at; requestAnimationFrame(go) }; go() }); await h.page.waitForFunction(() => !document.body.matches('.building'), null, { timeout: 30000 }); await wait(900)
  const [end, last] = await h.page.evaluate(() => { const at = window.__at, k = at.findIndex((a) => !a[0]); return [at[k], at[at.length - 1]] }); for (let k = 1; k < 4; k++) assert.ok(Math.abs(end[k] - last[k]) < .01, `the camera moved again: ${end.slice(1)} then ${last.slice(1)}`); return `distance ${end[1].toFixed(1)}, then ${last[1].toFixed(1)}`
}
// Every floor and every room, without the 3D scene. Where a slab can be pressed, its middle is its own.
const floors = async (h) => {
  await h.file(LONG); await h.built(); const n = await h.page.evaluate(() => window.__house.floors.length); let rooms = 0; assert.equal(n, 5); assert.equal(await h.page.textContent('#mine-line'), 'The scan you opened: five floors, 19 rooms')
  const slabs = await h.page.locator('#stack .slab[data-floor]').count(); if (slabs) assert.deepEqual(await h.page.$$eval('#stack .slab', (l) => l.map((s) => { const r = s.getBoundingClientRect(); return [.15, .5, .85].every((q) => document.elementFromPoint(r.x + r.width / 2, r.y + r.height * q).closest('.slab') === s) })), Array(5).fill(true))
  for (let k = 0; k < n; k++) {
    if (slabs) await h.press(`#stack [data-floor="${k}"]`); else { await h.press('#which-floor'); await wait(260); await h.press(`#floors [data-floor="${k}"]`) } await h.idle(); assert.equal(await h.page.evaluate(() => window.__house.focus.floor), k); const chips = h.page.locator('.row.cur .chip'), c = await chips.count()
    for (const j of new Set([0, c - 1])) { await (h.phone ? chips.nth(j).tap() : chips.nth(j).click()); await h.idle(); const s = await h.page.evaluate(() => { const c = document.querySelector('.chip[aria-current]'), a = c.getBoundingClientRect(), b = c.parentElement.getBoundingClientRect(), long = c.closest('.long'), t = document.querySelector('#path .fl .t'); return { name: c.querySelector('.t').textContent, is: window.Core.findRoom(window.__house.house, window.__house.focus.room).room.name, seen: !long || (a.left >= b.left + 9 && a.right <= b.right - 21), whole: !t || !t.offsetParent || t.scrollWidth <= t.clientWidth + 1 } }); assert.equal(s.name, s.is); assert.ok(s.seen, `${s.name}: the lit chip is in view`); assert.ok(s.whole, 'the floor in the path is whole') } rooms += c
  } return `${n} floors, ${rooms} rooms`
}
const row = async (h) => { // eleven rooms on one floor: the wheel, a drag and the keyboard move the row
  await h.file(LONG); await h.built(); await h.page.evaluate(() => window.__house.focusFloor(window.__house.floors.find((f) => f.rooms.length > 9).k)); await h.idle(); const run = h.page.locator('.row.cur .run'), x = () => run.evaluate((e) => Math.round(e.scrollLeft)), b = await run.boundingBox(); assert.equal(await x(), 0)
  await h.page.mouse.move(b.x + 200, b.y + 20); await h.page.mouse.wheel(0, 90); await wait(150); const a = await x(); assert.ok(a > 60, 'the wheel: ' + a); await h.page.mouse.down(); await h.page.mouse.move(b.x + 260, b.y + 20, { steps: 6 }); await h.page.mouse.up(); await wait(150); assert.ok(Math.abs(a - 60 - await x()) < 3, 'the drag'); assert.equal(await h.page.evaluate(() => window.__house.focus.level), 'floor', 'the end of a drag opens nothing')
  for (const which of ['last', 'first']) { await h.page.evaluate((w) => document.querySelector(`.row.cur .chip:${w}-child`).focus(), which); await wait(150); assert.ok(await h.page.evaluate(() => { const a = document.activeElement.getBoundingClientRect(), b = document.activeElement.parentElement.getBoundingClientRect(); return a.left >= b.left + 9 && a.right <= b.right - 21 }), `the ${which} chip, by keyboard`) }
}
const keys = async (h) => { // the name is the first stop; the menu hands the keyboard to the card; the two lamps take turns
  await h.page.keyboard.press('Tab'); assert.equal(await h.focus(), 'mark'); await h.press('#news button:has-text("floor lamp")'); const a = await h.page.evaluate(() => window.__house.arranger.selected); await h.page.keyboard.press('Escape'); await wait(200); await h.press('#news button:has-text("floor lamp")'); const b = await h.page.evaluate(() => window.__house.arranger.selected); assert.ok(a && b && a !== b, `${a}, ${b}`); await h.page.keyboard.press('Escape')
  assert.equal(await h.page.textContent('#sample-line'), 'The dressed showroom: two floors, nine rooms'); await h.page.focus('#which'); await h.page.keyboard.press('Enter'); await h.page.keyboard.press('ArrowDown'); await h.page.keyboard.press('Enter'); await h.idle(); assert.equal(await h.page.evaluate(() => document.activeElement.closest('#startcard') !== null), true, 'the card has the keyboard'); await h.page.keyboard.press('Escape'); await wait(300); assert.equal(await h.focus(), 'which')
}
const bare = async (h) => { await h.file(BARE); await h.built(); await h.room('Spare room'); assert.equal(await h.page.textContent('#news .empty'), 'Nothing new here yet. There is no piece here to swap. Tap Ask and say what you would like in this room.') }
const measured = async (h) => {
  await h.press('#which'); await h.press("#menu [data-start=mine]"); await h.press('[data-start=measure]');
  await h.page.fill('#room-form [name=width]', '1'); await h.page.fill('#room-form [name=length]', '1'); await h.press('#room-form [type=submit]'); assert.match(await h.page.textContent('#room-form .bad'), /floor area/); assert.equal(await h.page.locator('#room-form').isVisible(), true);
  await h.page.selectOption('#room-form [name=unit]', 'ft'); await h.page.fill('#room-form [name=width]', '12'); await h.page.fill('#room-form [name=length]', '15'); await h.page.fill('#room-form [name=height]', '2'); await h.press('#room-form [type=submit]'); assert.match(await h.page.textContent('#room-form .bad'), /ceiling height/i); await h.page.fill('#room-form [name=height]', '8'); await h.press('#room-form [type=submit]'); await h.built();
  const r = await h.page.evaluate(() => window.Core.roomsOf(window.__house.house)[0]); assert.equal(r.source, 'measured-ceiling'); assert.ok(Math.abs(r.height - 2.4384) < 1e-6); assert.ok(Math.abs(r.poly[1][0] - 3.6576) < 1e-6); assert.ok(Math.abs(r.poly[2][1] - 4.572) < 1e-6); assert.equal(r.openings.length, 0); assert.equal(r.items.length, 0); assert.match(await h.page.textContent('#said'), /without doors/i);
  await h.page.reload(); await h.page.waitForSelector("canvas[data-settled='1']"); const saved = await h.page.evaluate(() => window.Core.roomsOf(window.__house.house)[0]); assert.equal(saved.source, 'measured-ceiling'); assert.ok(Math.abs(saved.height - 2.4384) < 1e-6); assert.ok(Math.abs(saved.poly[1][0] - 3.6576) < 1e-6);
}
const measuredDoor = async (h) => {
  await h.press('#which'); await h.press("#menu [data-start=mine]"); await h.press('[data-start=measure]'); await h.page.selectOption('#room-form [name=unit]', 'ft');
  for (const [field, value] of Object.entries({width:'12', length:'15', height:'8'})) await h.page.fill(`#room-form [name=${field}]`, value);
  await h.press('#room-form summary'); const edge = h.phone ? 0 : 2; await h.page.selectOption('#room-form [name=doorWall]', String(edge)); await h.page.fill('#room-form [name=doorWidth]', '2.5'); await h.page.fill('#room-form [name=doorStart]', '20'); await h.press('#room-form [type=submit]'); assert.match(await h.page.textContent('#room-form .bad'), /door must fit/i);
  await h.page.fill('#room-form [name=doorStart]', '1'); await h.page.selectOption('#room-form [name=doorWall2]', String(edge)); await h.page.fill('#room-form [name=doorWidth2]', '2.5'); await h.page.fill('#room-form [name=doorStart2]', '2'); await h.press('#room-form [type=submit]'); assert.match(await h.page.textContent('#room-form .bad'), /doors overlap/i);
  await h.page.selectOption('#room-form [name=doorWall2]', String(edge === 0 ? 2 : 0)); await h.press('#room-form [type=submit]'); await h.built();
  const check = () => h.page.evaluate(() => { const C = window.Core, r = C.roomsOf(window.__house.house)[0]; return r.openings.map((o) => { const item = { id: 'x', name:'Chair', type:'chair', x:o.edge === 0 ? o.start + o.width / 2 : r.poly[1][0] - o.start - o.width / 2, z:o.edge === 0 ? .3 : r.poly[2][1] - .3, rot:0, w:.4, d:.4, h:.8 }; return { o, bad:C.itemIssues(r,item).map(x => x.kind) }; }); });
  let r = await check(); assert.equal(r.length, 2); assert.deepEqual(r.map((x) => x.o.edge), [edge, edge === 0 ? 2 : 0]); assert.ok(Math.abs(r[0].o.width - .762) < 1e-6); assert.ok(Math.abs(r[0].o.start - .3048) < 1e-6); assert(r.every((x) => x.bad.includes('door')));
  await h.page.reload(); await h.page.waitForSelector("canvas[data-settled='1']"); r = await check(); assert.equal(r.length, 2); assert(r.every((x) => x.bad.includes('door')))
}
const plain = async (h) => { assert.deepEqual(await h.page.$$eval('button, a', (l) => l.filter((e) => e.offsetParent).map((e) => e.textContent)), ['Open the plan view'], 'one control, and it works'); assert.equal(await h.page.textContent('.mark'), 'HouseOS'); await h.press('#plain a'); await h.page.waitForURL('**/workbench.html') }

try {
  for (let i = 0; i < 60; i++) { try { if ((await fetch(base)).ok) break } catch {} await wait(250) }
  browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu'] }); const desk = [1440, 900], living = { path: '/?focus=room:Living%20room' }
  const all = [...[desk, [390, 844]].map((s) => () => run('measured door', s, measuredDoor, { path: '/?showroom' })), ...[desk, [390, 844]].map((s) => () => run('measured room', s, measured, { path: '/?showroom' })), ...SIZES.map((s) => () => run('sheets', s, sheets)), () => run('crossing 1024', [768, 1024], crossing), () => run('a file refused twice', [390, 844], refusals), ...[desk, [390, 844]].map((s) => () => run('a refused swap', s, refused, living)), () => run('build, one move', desk, oneMove()), () => run('build, one move', [390, 844], oneMove()), () => run('build, one move, five floors', desk, oneMove(LONG)), ...[desk, [390, 844], [360, 740]].map((s) => () => run('every floor and room', s, floors)), () => run('a long row', desk, row), () => run('keyboard', desk, keys, living), () => run('a room with nothing in it', desk, bare), () => run('no 3D', desk, plain, { no3d: true }), () => run('three floors', desk, async (h) => { assert.equal(await h.page.textContent('#sample-line'), 'The dressed showroom: three floors, 13 rooms') }, { path: '/?floors=all' })]
  await Promise.all(Array.from({ length: 5 }, async () => { while (all.length) await all.shift()() })) // five at a time: nothing here is timed
} finally { await browser?.close(); srv.kill() }
console.log(failed ? `${failed} failed` : 'every check passed'); process.exit(failed ? 1 : 0)
