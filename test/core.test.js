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
