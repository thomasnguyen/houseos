const C = require('../web/core.js'), fs = require('fs'), path = require('path'), assert = require('assert');
const read = f => JSON.parse(fs.readFileSync(path.join(__dirname, f === 'one-room.json' ? '.' : '../web', f)));
const house = C.load(read('sample-scan.json')), room = C.roomsOf(C.load(read('one-room.json')))[0], cat = C.loadCatalog(read('catalog.json')), near = (a, b, t = .03) => assert(Math.abs(a - b) < t, `${a} vs ${b}`);
// Scan conversion
near(Math.abs(C.area(room.poly)), 5.6 * 4.4 - 2.2 * 1.1); assert.equal(room.poly.length, 6); assert.equal(room.openings.length, 3); assert.equal(room.items.length, 9);
near(room.openings.find(o => o.type === 'window').y, .85); near(room.openings.find(o => o.type === 'door').width, .86);
assert.deepEqual(C.check(room, { baseline: room }), []); console.log('sample issues:', C.check(room).map(i => i.text));
// Whole house: floors stack, doors pair up, nothing in the sample fails
assert.deepEqual(house.floors.map(f => [f.name, f.rooms.length]), [['Basement', 4], ['Main floor', 5], ['Upstairs', 4]]);
house.floors.forEach(f => { const b = C.bounds(f.rooms); near(b.x0, 0); near(b.z0, 0); near(b.x1, 9.2); near(b.z1, 7.6); f.rooms.forEach(r => { assert.deepEqual(C.check(r).map(i => i.text), [], f.name + ' / ' + r.name); }); });
{ const s = read('sample-scan.json'); s.rooms.forEach(r => { r.walls.concat(r.doors, r.windows, r.openings, r.objects).forEach(o => { o.transform[13] = 0; }); }); assert.equal(C.load(s).floors.length, 3); } // flat heights: uses Apple's floor numbers
{ const s = read('sample-scan.json'), st = s.rooms.find(r => r.name === 'Study'); st.doors = []; const h = C.load(s), q = C.roomsOf(h).find(r => r.name === 'Study'); assert.equal(q.openings.filter(o => o.type === 'door').length, 1); // door seen from the kitchen only
  const f = h.floors[1], n = C.addRoom(h, f.id, room); assert(C.bounds([n]).x0 > 9.2); C.moveRoom(f.rooms, n, .2, 0); near(C.bounds([n]).x0, 9.32); C.turnRoom(n); assert.deepEqual(C.check(n), []); C.rejoin(f.rooms); C.normaliseHouse(C.clone(h)); }
{ const j = C.houseJobs(house, 5000); console.log('makeover rooms:', j.map(x => `${x.room.name} $${x.budget}`).join(', ')); assert(j.reduce((s, x) => s + x.budget, 0) <= 5000); for (const x of j) for (const bold of [false, true]) { const p = C.basicPlan(x.room, 'cosy movie nights', x.budget, cat, bold); assert.deepEqual(p.issues.map(i => i.text), [], x.room.name); } }
// The showroom: every piece fits, nothing is priced that isn't in the catalog, and every room has a light
{ const data = read('showroom.json'), show = C.furnish(C.load(read('sample-scan.json')), data, cat), rooms = C.roomsOf(show), name = n => rooms.find(r => r.name === n);
  assert.deepEqual(show.floors.map(f => [f.name, f.rooms.length]), [['Main floor', 5], ['Upstairs', 4]]);
  rooms.forEach(r => { assert.deepEqual(C.check(r).map(i => i.text), [], r.name); assert(r.items.some(i => i.type === 'lamp' || i.type === 'tv') || r.fittings.length, r.name + ' has no light'); assert.equal(r.wall, data.walls[r.name]); });
  const bought = rooms.flatMap(r => r.items).filter(i => i.sku), asked = Object.values(data.rooms).flatMap(d => d.catalog || []); assert.equal(bought.length, asked.length);
  assert.equal(rooms.reduce((s, r) => s + C.spend(r), 0), asked.reduce((s, a) => s + cat.find(c => c.sku === a.sku).price, 0)); bought.forEach(i => { const c = cat.find(c => c.sku === i.sku); assert.deepEqual([i.name, i.price, i.w, i.d, i.h, i.color], [c.name, c.price, c.w, c.d, c.h, c.color]); });
  assert(rooms.flatMap(r => r.fittings).every(f => !f.sku && !f.price)); assert.equal(new Set(rooms.flatMap(r => [...r.items, ...r.fittings]).map(i => i.id)).size, rooms.flatMap(r => [...r.items, ...r.fittings]).length, 'ids repeat');
  near(name('Study').items.find(i => i.name === 'Bookshelf').rot, Math.PI * 1.5); assert.equal(C.furnish(C.load(read('sample-scan.json')), data, cat, true).floors.length, 3);
  const bare = C.lightUp(C.load(read('sample-scan.json'))); C.roomsOf(bare).forEach(r => assert.equal(r.fittings.length, 1, r.name)); assert.equal(C.roomsOf(bare).find(r => r.name === 'Powder room').fittings[0].power, .8);
  for (const [text, want] of [['Make the living room cosier for movie nights, under $1,500', 'Living room'], ['Calmer colours in the main bedroom', 'Main bedroom'], ['a bigger bed for the bedroom', 'Main bedroom'], ['more shelves for the kids', "Kids' room"], ['the kids’ bedroom needs a lamp, then the kitchen', "Kids' room"], ['new kitchen chairs', 'Kitchen'], ['make it cosy', 'Living room'], ['', 'Living room'], ['paint the entry hall', 'Living room']]) assert.equal(C.roomInText(show, text).name, want, text);
  // what the page says before it sends: [words, the room it opens, whether they named it, the room they named that makeovers skip]
  for (const [text, room, named, skipped] of [['New tiles for the upstairs bathroom', null, false, 'Upstairs bathroom'], ['paint the powder room', null, false, 'Powder room'], ['a rug for the hall', null, false, 'Entry hall'], ['make the whole house brighter', 'Living room', false, null], ['new kitchen chairs', 'Kitchen', true, null], ['a study lamp like the one in the bathroom', 'Study', true, null]]) {
    const a = C.requestRoom(show, text); assert.deepEqual([a.room && a.room.name, a.named, a.skipped && a.skipped.name], [room, named, skipped], text); } }
// Opening a scan: what the page says about a file that is not one, and what it does with one that is not quite
{ const raw = f => fs.readFileSync(path.join(__dirname, f === 'one-room.json' ? '.' : '../web', f), 'utf8'), kind = d => { const r = C.readScan(typeof d === 'string' ? d : JSON.stringify(d)); return r.refused ? r.refused.kind : 'ok'; }, scan = () => read('sample-scan.json');
  for (const [d, want] of [['', 'not'], ['{', 'not'], ['null', 'not'], ['[]', 'not'], ['{"budget":[1,2]}', 'not'], [{ walls: [] }, 'not'], [{ floors: 'x' }, 'not'], [{ rooms: [] }, 'empty'], [{ floors: [] }, 'empty'], [{ floors: [{ rooms: [] }] }, 'empty'], [{ rooms: [{ walls: [] }, null] }, 'not'], [{ floors: [{ rooms: [null] }, null] }, 'not'],
    [{ rooms: Array(41).fill({}) }, 'big'], [{ walls: Array(300).fill({}) }, 'big'], [{ poly: [[0, 0], [5000, 0], [5000, 4], [0, 4]] }, 'big'], [{ poly: [[0, 0], [4, 0], [4, 3], [0, 3]], items: Array(601).fill({}) }, 'big'], [raw('one-room.json'), 'ok']]) assert.equal(kind(d), want, JSON.stringify(d).slice(0, 60));
  const a = C.readScan(raw('sample-scan.json')); assert.equal(a.house.name, 'Sample scan'); assert.deepEqual([a.house.floors.length, C.roomsOf(a.house).length], [3, 13]); assert.deepEqual(a.notes, ['This scan has no lamps, so each room has a ceiling light.']); assert(C.roomsOf(a.house).every(r => r.fittings.length === 1 && r.fittings[0].name === 'Ceiling light'));
  const one = C.readScan(raw('one-room.json')); assert.equal(one.house.name, 'Your house'); assert.equal(one.house.floors[0].rooms[0].fittings.length, 1); assert.deepEqual(one.notes, ['Your scan has no lamps, so the room has a ceiling light.']);
  { const s = scan(); s.rooms[6].walls = s.rooms[6].walls.slice(0, 2); s.rooms[6].name = 'Room 7'; const r = C.readScan(JSON.stringify(s)); assert.equal(C.roomsOf(r.house).length, 12); assert.equal(r.notes[0], "Opened 12 of 13 rooms. 'Room 7' had no closed outline."); }
  { const s = scan(); s.rooms.forEach(r => { r.objects = []; }); assert.match(C.readScan(JSON.stringify(s)).notes[0], /^This scan has no furniture\./); }
  { const h = C.clone(a.house); h.floors[0].rooms[0].poly = [[0, 0]]; h.floors[1].rooms[0].items.push(null, { type: 'sofa', x: 900, z: 0 }); const r = C.readScan(JSON.stringify(h)); assert.equal(C.roomsOf(r.house).length, 12); assert(C.roomsOf(r.house).every(q => q.items.every(i => i.x < 20))); }
  assert.equal(C.refusal('heavy', 48e6).head, 'That file is 48 MB.');
  const L = C.lightUp(C.normaliseHouse({ floors: [{ rooms: [{ poly: [[0, 0], [6, 0], [6, 1.5], [1.5, 1.5], [1.5, 6], [0, 6]] }] }] })).floors[0].rooms[0]; assert(C.inside([L.fittings[0].x, L.fittings[0].z], L.poly), 'the ceiling light hangs outside an L-shaped room');
  // the build: the designer's figures for the sample scan and one room, and never over 9 seconds
  const T = C.buildTimes(3, 13, 25); assert.deepEqual([T.stack, T.lines, T.walls, T.things, T.dark, T.lights, T.end], [500, 1300, 2880, 3780, 5380, 5780, 7460]); near(C.buildTimes(1, 1, 10).end, 3560, 1);
  for (const F of [1, 2, 5, 12]) for (const R of [1, 13, 40]) for (const P of [0, 10, 600]) assert(C.buildTimes(F, R, P).end <= 9000);
  // a room the house in view doesn't have
  const upper = C.furnish(C.load(scan()), read('showroom.json'), cat); assert.deepEqual([C.requestRoom(upper, 'make the games room darker').absent, C.requestRoom(upper, 'make the games room darker').room], ['games room', null]); assert.equal(C.requestRoom(a.house, 'make the games room darker').room.name, 'Games room');
  for (const t of ['make the whole house brighter', 'new kitchen chairs', 'a study lamp for the hall', 'cosier']) assert.equal(C.requestRoom(upper, t).absent, undefined, t); assert.equal(C.requestRoom(one.house, 'paint the kitchen').absent, 'kitchen'); assert.equal(C.requestRoom(one.house, 'better kitchen chairs').absent, undefined); }
// The sample house comes furnished: the built-in planner counts what is already bought, so the page's own first example has an answer without the AI
{ const show = C.furnish(C.load(read('sample-scan.json')), read('showroom.json'), cat), lr = C.roomsOf(show).find(r => r.name === 'Living room'); assert(C.spend(lr) > 0);
  // the AI is told the same sum, and only when there is something to count
  const told = (r, budget) => C.makeoverPrompt({ room: r, request: 'cosier', budget, catalog: cat, house: show }); assert.equal(C.spend(lr), 520);
  assert(told(lr, 1500).includes('$520 is spent, so add at most $980 unless')); assert(told(lr, 400).includes('$520 is spent, so add at most $0 unless')); const plainRoom = C.roomsOf(C.load(read('sample-scan.json'))).find(r => r.name === 'Living room'); assert(!/already in the room count/.test(told(plainRoom, 1500)));
  // a budget below what is already there: everything stays, nothing is added, and it says so
  for (const bold of [false, true]) { const p = C.basicPlan(lr, 'cosier', 500, cat, bold); assert.deepEqual(p.room, lr); assert.deepEqual(p.issues, []); assert(p.kept); assert.match(p.summary, /cost \$520, more than your \$500 budget\. They stay, and nothing was added/); assert(!C.basicPlan(lr, 'cosier', 520, cat, bold).kept); }
  // the ceiling light we put in a scan is marked as ours; the sample house has none marked
  assert(C.roomsOf(C.readScan(JSON.stringify(read('sample-scan.json'))).house).every(r => r.fittings[0].added)); assert(C.roomsOf(show).every(r => !r.fittings.some(f => f.added)));
  for (const q of ['Make the living room cosier for movie nights, under $1,500', 'Swap the living room sofa for something smaller', 'More light for reading']) for (const bold of [false, true]) { const p = C.basicPlan(lr, q, 1500, cat, bold); assert.deepEqual(p.issues.map(i => i.text), [], q); assert(C.spend(p.room) <= 1500 && C.spend(p.room) > C.spend(lr), q); } }
// Arranging: the same functions the page calls. Nothing they allow leaves an issue, whatever is asked for.
{ const show = C.furnish(C.load(read('sample-scan.json')), read('showroom.json'), cat), rooms = C.roomsOf(show), byName = n => rooms.find(r => r.name === n), total = () => rooms.reduce((s, r) => s + C.spend(r), 0), price = sku => cat.find(c => c.sku === sku).price;
  const start = JSON.stringify(rooms.map(C.holds)), log = C.makeHistory(5000), floorOf = r => show.floors.find(f => f.rooms.includes(r)).rooms; let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const take = (r, id, out) => { const from = C.holds(r); Object.assign(r, C.holds(out.room)); log.push({ r, from, to: C.holds(r) }); };
  const count = { moved: 0, refused: 0, turned: 0, swapped: 0, sentBack: 0 }, says = new Set();
  for (let k = 0; k < 700; k++) {
    const r = rooms[Math.floor(rnd() * rooms.length)], able = r.items.filter(C.movable); if (!able.length) continue; const i = able[Math.floor(rnd() * able.length)], b = C.bounds([r]), what = rnd();
    if (what < .6) { const g = C.group(r, i.id).base; let at = { x: g.x, z: g.z, rot: g.rot }; const to = { x: b.x0 - .5 + rnd() * (b.x1 - b.x0 + 1), z: b.z0 - .5 + rnd() * (b.z1 - b.z0 + 1) };
      for (let s = 1; s <= 4; s++) { at = C.slide(r, i.id, { x: g.x + (to.x - g.x) * s / 4, z: g.z + (to.z - g.z) * s / 4 }, at); if (at.why) { count.refused++; says.add(C.reason(floorOf(r), r, at.why, at.asked)); } }
      const out = C.land(r, i.id, at); if (out.why) { count.sentBack++; says.add(C.reason(floorOf(r), r, out.why, i)); } else { take(r, i.id, out); count.moved++; } }
    else if (what < .8) { const out = C.turnPiece(r, i.id); if (out.why) says.add(C.reason(floorOf(r), r, out.why, i)); else { take(r, i.id, out); count.turned++; } }
    else { const f = C.fits(r, i.id, cat), all = [f.mine, ...f.list].filter(Boolean); assert(f.fit <= f.all); if (!all.length) continue; const out = C.swapPiece(r, i.id, all[Math.floor(rnd() * all.length)]); if (!out.why) { take(r, i.id, out); count.swapped++; } }
    assert.deepEqual(C.check(r).map(s => s.text), [], `step ${k} in ${r.name}`);
    assert.equal(total(), rooms.flatMap(r => r.items).reduce((s, i) => s + (i.sku ? price(i.sku) : 0), 0));
    r.fittings.filter(f => f.lift > 0).forEach(f => assert(r.items.some(i => Math.abs(i.h - f.lift) < .08 && C.overlap(C.corners(i), C.corners(f)) > 0), `${f.name} in ${r.name} hangs in the air after step ${k}`));
  }
  console.log('arranging:', JSON.stringify(count)); console.log('  it says:', [...says].slice(0, 12).join(' | ')); assert(count.moved > 150 && count.turned > 30 && count.swapped > 30 && count.refused > 50);
  const end = JSON.stringify(rooms.map(C.holds)); let n = 0; while (log.canUndo) { const s = log.undo(); Object.assign(s.r, C.holds(C.restore(s.r, s.from))); n++; } assert.equal(n, count.moved + count.turned + count.swapped);
  assert.equal(JSON.stringify(rooms.map(C.holds)), start, 'undo of every step gives back the same house'); while (log.canRedo) { const s = log.redo(); Object.assign(s.r, C.holds(C.restore(s.r, s.to))); } assert.equal(JSON.stringify(rooms.map(C.holds)), end, 'and redo of every step the end'); while (log.canUndo) { const s = log.undo(); Object.assign(s.r, C.holds(C.restore(s.r, s.from))); }
  // your sofa, swapped out twice, comes back with its own id and place; the total follows
  const lr = byName('Living room'), sofaOf = () => lr.items.find(i => i.type === 'sofa'), mine = C.clone(sofaOf()), t0 = total(), back = i => [i.x - Math.sin(i.rot) * i.d / 2, i.z - Math.cos(i.rot) * i.d / 2]; let f = C.fits(lr, mine.id, cat); assert.equal(f.mine, null); assert.deepEqual([f.fit, f.all], [4, 4]); assert.deepEqual(f.list.map(i => i.price), [540, 720, 890, 980]);
  for (const sku of ['SF-104', 'SF-102']) { const out = C.swapPiece(lr, sofaOf().id, C.fits(lr, sofaOf().id, cat).list.find(i => i.sku === sku)); assert.equal(out.why, null); Object.assign(lr, C.holds(out.room)); assert.equal(total(), t0 + price(sku)); back(sofaOf()).forEach((v, k) => near(v, back(mine)[k])); }
  f = C.fits(lr, sofaOf().id, cat); assert.deepEqual(f.mine, mine); Object.assign(lr, C.holds(C.swapPiece(lr, sofaOf().id, f.mine).room)); assert.deepEqual(sofaOf(), mine); assert.equal(total(), t0);
  // every card on offer is one that can be taken, in the furnished house and in the plain scan; what is left out for blocking the way is counted apart
  { let shown = 0, cut = 0; for (const h of [show, C.load(read('sample-scan.json'))]) for (const r of C.roomsOf(h)) for (const i of r.items.filter(C.movable)) { const f = C.fits(r, i.id, cat); cut += f.cut; for (const o of f.list) { shown++; assert.equal(C.swapPiece(r, i.id, o).why, null, `${o.name} for the ${i.name} in ${r.name}`); } assert(f.fit <= f.all); } assert(shown > 60 && cut > 0, `${shown} shown, ${cut} cut`); }
  // what stands on a piece goes with it, a quarter turn is clockwise from above, and each refusal has its words
  const st = byName('Study'), table = st.items.find(i => i.name === 'Table'); assert.equal(C.group(st, table.id).fittings.length, 2); assert.deepEqual(C.group(lr, lr.items.find(i => i.type === 'tv').id).items.map(i => i.name), ['Sideboard', 'TV']);
  { const chair = lr.items.find(i => i.name === 'Armchair'), out = C.turnPiece(lr, chair.id), t = out.room.items.find(i => i.id === chair.id); assert.equal(out.why, null); near(Math.sin(t.rot), 0); near(Math.cos(t.rot), -1); // it faced left on the plan and now faces up
    const say = (to) => { const s = C.slide(lr, chair.id, to, chair); return s.why && C.reason(floorOf(lr), lr, s.why, s.asked); }; assert.equal(say({ x: 7.02, z: 5.92 }), 'The coffee table is in the way.'); assert.equal(say({ x: 11, z: 6 }), "That's through the wall."); assert.equal(say({ x: 5.4, z: 3.9 }), 'That blocks the door to the entry hall.'); assert.equal(say({ x: 7, z: 3.9 }), null); }
  assert.equal(C.inWords('55-inch TV'), '55-inch TV'); assert.equal(C.inWords('Wool rug, berry'), 'wool rug');
}
// The product's name is one string, and the words that carry it say it
{ assert.equal(C.NAME, 'HouseOS'); const r = C.readScan('{"a":1}'); assert(/walls from the HouseOS scanner or Apple RoomPlan\./.test(JSON.stringify(r)), JSON.stringify(r));
  const fs = require('fs'), path = require('path'); for (const f of ['index.html', 'workbench.html']) assert(fs.readFileSync(path.join(__dirname, '../web', f), 'utf8').includes(`<title>${C.NAME}</title>`), f); for (const f of [...fs.readdirSync(path.join(__dirname, '../web')).filter((f) => /\.(js|html)$/.test(f)).map((f) => 'web/' + f), 'server.js']) assert(!/house makeover/i.test(fs.readFileSync(path.join(__dirname, '..', f), 'utf8')), f + ' says the old name'); }
// Rows of rooms over the dock: the floor in view with its neighbours, top floor first, never more than three
assert.deepEqual(C.rowsShown(1, null), [0]); assert.deepEqual(C.rowsShown(2, 0), [1, 0]); assert.deepEqual(C.rowsShown(3, 1), [2, 1, 0]); assert.deepEqual(C.rowsShown(5, null), [4, 3, 2]); assert.deepEqual(C.rowsShown(5, 0), [2, 1, 0]); assert.deepEqual(C.rowsShown(5, 2), [3, 2, 1]); assert.deepEqual(C.rowsShown(5, 4), [4, 3, 2]);
// The bar on a picked piece: over it, pointing at it, always inside its frame, and under the piece when there is no height above
{ const f = { w: 400, h: 48, left: 8, right: 1000, top: 52, bottom: 700 }, at = (x, y, y0 = y, y1 = y + 120) => C.barSpot({ x, y, y0, y1, ...f }); assert.deepEqual(at(500, 400), { x: 300, y: 336, under: false, tip: 200 }); assert.equal(at(500, 60).under, true); assert.equal(at(500, 60).y, 194);
  for (let x = -300; x <= 1500; x += 37) for (let y = -200; y <= 900; y += 41) { const p = at(x, y); assert(p.x >= f.left && p.x + f.w <= f.right && p.y >= f.top && p.y + f.h <= f.bottom && p.tip >= 22 && p.tip <= f.w - 22, `${x}, ${y}: ${JSON.stringify(p)}`); } }
// Same scan with walls listed backwards
const back = read('one-room.json'); back.walls.reverse(); near(C.area(C.roomsOf(C.load(back))[0].poly), C.area(room.poly));
// Clockwise room files keep their openings in place
const cw = C.clone(room); const mid = (r, o) => { const s = C.openingEnds(r, o); return [(s.a[0] + s.b[0]) / 2, (s.a[1] + s.b[1]) / 2]; };
{ const n = cw.poly.length, es = C.edges(room.poly); cw.poly.reverse(); cw.openings.forEach(o => { const e = es[o.edge]; o.start = e.len - o.start - o.width; o.edge = (2 * n - 2 - o.edge) % n; }); const r = C.normalise(cw); r.openings.forEach((o, i) => mid(r, o).forEach((v, k) => near(v, mid(room, room.openings[i])[k]))); }
// Fit check catches each kind of problem
const bad = f => { const r = C.clone(room); f(r); return C.check(r, { baseline: room }).map(i => i.kind); }, sofa = r => r.items.find(i => i.type === 'sofa'), door = mid(room, room.openings.find(o => o.type === 'door'));
assert(bad(r => { sofa(r).x = -1; }).includes('wall')); assert(bad(r => { const t = r.items.find(i => i.type === 'shelf'); sofa(r).x = t.x; sofa(r).z = t.z; }).includes('overlap'));
assert(bad(r => { [sofa(r).x, sofa(r).z] = door; }).includes('door')); assert(C.check({ ...room, items: [C.asItem(cat[0])] }, { budget: 10 }).some(i => i.kind === 'budget'));
{ const r = C.clone(room), e = r.poly.find(p => r.poly.every(q => q === p || true) && C.inside([p[0] + .1, p[1] + .1], r.poly) && C.inside([p[0] - .1, p[1] - .1], r.poly)); if (e) { r.items = [{ ...sofa(room), x: e[0], z: e[1] }]; assert(C.check(r).some(i => i.kind === 'wall')); } }
// Basic planner gives valid layouts across requests, rooms and locks
const rect = C.normalise({ poly: [[0, 0], [3.6, 0], [3.6, 3.2], [0, 3.2]], openings: [{ type: 'door', edge: 2, start: .3, width: .8 }, { type: 'window', edge: 0, start: 1, width: 1.4 }], items: [{ type: 'bed', w: 1.5, d: 2, h: .9, x: 1.8, z: 1.05 }, { type: 'desk', w: 1.1, d: .55, h: .74, x: .3, z: 1, rot: 1.57 }] });
for (const base of [room, rect]) for (const q of ['movie nights', 'work from home, bright', 'host dinner for friends', 'more open space']) for (const b of [0, 400, 1500, 4000]) for (const bold of [false, true]) {
  const r = C.clone(base); const lock = r.items.find(i => i.type === 'shelf' || i.type === 'bed'); lock.locked = true;
  const p = C.basicPlan(r, q, b, cat, bold); assert.deepEqual(p.issues.map(i => i.text), [], q + b); const l = p.room.items.find(i => i.id === lock.id); assert.equal(l.x, lock.x); assert(C.spend(p.room) <= b);
}
// Claude loop: bad answer, then a failing layout, then a good one
(async () => {
  const lock = C.clone(room); lock.items.find(i => i.type === 'shelf').locked = true; const shelf = lock.items.find(i => i.type === 'shelf'), s = sofa(lock); let calls = [];
  const ans = ['sorry', JSON.stringify({ options: [{ title: 'x', add: [{ sku: 'SF-101', x: 3, z: 2, rot: 180 }, { sku: 'AC-203', x: 1, z: 1, rot: 0 }] }] }), 'Here: ' + JSON.stringify({ options: [{ title: 'Good', add: [{ sku: 'RG-121', x: 3.4, z: 1.7, rot: 0 }], move: [{ id: s.id, x: 3.6, z: 2.4, rot: 180 }], remove: [shelf.id] }] })];
  const out = await C.makeover({ room: lock, request: 'movie', budget: 900, catalog: cat, ask: async p => { calls.push(p); C.makeoverPrompt(p); return ans[calls.length - 1]; } });
  assert.equal(calls.length, 3); assert(calls[2].issues.some(i => /budget/.test(i))); assert.equal(out[0].title, 'Good'); assert(out[0].room.items.some(i => i.id === shelf.id)); assert.deepEqual(out[0].issues, []);
  const est = C.fromEstimate({ poly: [[0, 0], [4, 0], [4, 3], [0, 3]], items: [{ type: 'sofa', x: 2, z: 0, rot: 0, w: 2, d: .9, h: .8 }] }); assert.deepEqual(C.check(est), []); near(C.scale(est, 1.5).poly[1][0], 6);
  assert.throws(() => C.load('{"a":1}')); assert.throws(() => C.load({ walls: [] }));
  console.log('all checks passed');
})();
