// Ask AI, without a network: hand-written answers, then every saved reply from both models, then server.js against a stand-in proxy.
const assert = require('node:assert'), http = require('node:http'), fs = require('node:fs'), os = require('node:os'), path = require('node:path'), { spawn } = require('node:child_process');
const C = require('../web/core.js'), Ask = require('../ask.js'), { cases, catalog, room } = require('./ask-cases.js');
const saved = JSON.parse(fs.readFileSync(path.join(__dirname, 'ask-replies.json'), 'utf8')), json = o => JSON.stringify(o), find = (r, t) => r.items.find(i => i.type === t);
const near = (a, b) => assert(Math.abs(a - b) < .03, `${a} vs ${b}`);
const play = (list, seen = []) => async m => { seen.push(m); const a = list[seen.length - 1]; if (a instanceof Error) throw a; if (a == null) throw new Error('asked too often'); return typeof a === 'string' ? a : json(a); };

// What must be true of every result, whatever the model said.
function sound(out, sent, budget) {
  const base = C.normalise(sent); let was = C.clone(base), steps = [...new Set(out.changes.map(c => c.step))];
  assert.deepEqual(steps, steps.map((_, k) => k + 1), 'steps count up from 1');
  for (const s of steps) { // the room is fine after each step, not only at the end
    const now = C.playChanges(base, out.changes, s); assert.deepEqual(C.check(now, { baseline: base }).map(i => i.text), []);
    assert(C.spend(now) <= Math.max(budget ?? Infinity, C.spend(was)), 'over budget'); was = now;
  }
  { const page = C.takeAnswer(base, JSON.parse(json(out)), catalog, ''), pose = r => r.items.map(i => [i.id, i.type, i.sku, i.x, i.z, i.rot, i.w, i.d]); assert(page, 'the page takes every answer the server gives'); assert.deepEqual(pose(page.room), pose(out.room)); assert.deepEqual([page.room.wall, page.room.floor, page.total.after, page.status], [out.room.wall, out.room.floor, out.total.after, out.status]); }
  assert.deepEqual(C.playChanges(base, out.changes), out.room); assert.deepEqual(C.check(out.room, { baseline: base, budget: budget ?? undefined }), []);
  base.items.filter(i => i.locked).forEach(i => assert.deepEqual(out.room.items.find(o => o.id === i.id), i, `${i.name} is locked`));
  assert.equal(out.room.items.filter(i => i.type === 'fixture').length, base.items.filter(i => i.type === 'fixture').length);
  out.room.items.filter(i => i.sku).forEach(i => { const c = catalog.find(x => x.sku === i.sku); assert(c, 'not in the catalog'); assert.deepEqual([i.w, i.d, i.h, i.price, i.type], [c.w, c.d, c.h, c.price, c.type]); });
  out.changes.forEach(c => { assert(/^\S.*[.!?…]$/.test(c.reason) && c.reason.length <= 161, c.reason); assert(c.name); });
  out.refused.forEach(r => { assert(r.why); assert(['locked', 'fit', 'budget', 'unknown', 'cannot'].includes(r.code)); });
  assert.equal(out.total.change, out.changes.reduce((s, c) => s + c.price, 0)); assert.equal(out.total.after, C.spend(out.room)); assert(out.reply.length > 5);
  assert.equal(out.status, !out.changes.length ? 'none' : out.refused.length ? 'partly' : 'done');
}
const run = async (r, answers, o = {}) => { const seen = [], out = await Ask.ask({ room: r, request: 'test', budget: 5000, catalog, send: play([].concat(answers), seen), ...o }); sound(out, r, o.budget === undefined ? 5000 : o.budget); return { out, seen }; };

async function logic() {
  const living = room('Living room'), sofa = find(living, 'sofa'), shelf = find(living, 'shelf'), b = C.bounds([living]);
  // Limits said in the request
  [['cosier for movie nights under $1,500', 1500], ['budget of 2k', 2000], ['up to 1500 dollars', 1500], ['a rug under 1500 mm', null], ['a desk for 2 people', null], ['a lamp under the window', null]].forEach(([q, v]) => assert.equal(Ask.limitIn(q), v, q));
  // Explicit US-dollar budgets are enforced; a named foreign currency is never guessed as USD.
  for (const q of ['under USD 500', 'under US$500', 'for 500 dollars', 'I have $500 to spend', '$500 budget', '500 USD maximum', 'budget: $500']) assert.equal(Ask.limitIn(q), 500, q);
  for (const q of ['under £500', 'under €500', 'under 500€', '500£ budget', 'under 500 euros', 'budget 500 pesos', 'under 500 yen', 'budget of CAD 500', 'under $500 CAD', '€500 budget', '500 CAD to spend', '€2k budget', '2k CAD to spend', 'under $500 Canadian', 'under CAD500', 'EUR500 budget', 'budget: €500']) { assert(C.foreignBudget(q), q); assert.equal(Ask.limitIn(q), null, q); let called = 0; await assert.rejects(Ask.ask({ room: living, request: `Swap the sofa ${q}`, catalog, send: async () => { called++; return '{}'; } }), e => e.code === 'bad_request' && /US-dollar/.test(e.message)); assert.equal(called, 0, q); const planned = C.planAnswer(living, `Swap the sofa ${q}`, catalog); assert.equal(planned.status, 'none'); assert.match(planned.reply, /Only US-dollar/); }
  assert.equal(Ask.limitIn('a rug under 500 square feet'), null);
  { const planned = C.planAnswer(living, 'Swap the sofa for something smaller, $1000 budget', catalog); assert.equal(planned.status, 'done'); assert.equal(planned.changes[0].sku, 'SF-102'); }
  for (const q of ['under 1500 mm', 'a desk for 2 people', 'under $500', 'small500 budget']) assert.equal(C.foreignBudget(q), false, q); assert.equal(Ask.limitIn('small500 budget'), null); for (const q of ['for 2 top chairs', 'for 2 cup holders', 'for 4 pen holders', 'for 3 mop handles', 'under 500 all items']) assert.equal(C.foreignBudget(q), false, q); assert.equal(Ask.limitIn('under 500 all items'), 500); assert(C.foreignBudget('under 500 TRY'));
  { const answer = { reply: 'Changed.', changes: [{ do: 'swap', id: sofa.id, sku: 'SF-104', why: 'x' }] }; const { out } = await run(living, [answer, answer, answer], { request: 'Swap the sofa under USD 100' }); assert.equal(out.changes.length, 0); assert.equal(out.refused[0].code, 'budget'); }
  // A swap keeps the place, the old piece's id is remembered, and the price is the whole new piece
  { const { out } = await run(living, { reply: 'Swapped.', changes: [{ do: 'swap', id: sofa.id, sku: 'SF-104', why: 'Rust is warmer' }] }); const c = out.changes[0]; assert.equal(c.kind, 'swap'); assert.equal(c.to.replaces, sofa.id); assert.equal(c.price, 980); assert.equal(c.reason, 'Rust is warmer.'); assert.equal(out.status, 'done'); assert(Math.hypot(c.to.x - sofa.x, c.to.z - sofa.z) < .3);
    const again = await run(out.room, { reply: 'Swapped.', changes: [{ do: 'swap', id: c.id, sku: 'SF-102', why: 'Lighter' }] }); assert.equal(again.out.changes[0].price, 540 - 980); assert.equal(again.out.changes[0].to.replaces, sofa.id); // buying a different one gives the first one's money back
    const spoof = C.clone(out.room); spoof.items.find(i => i.sku).price = 1; assert.equal((await Ask.ask({ room: spoof, request: 'x', budget: 5000, catalog, send: play([{ reply: 'Nothing to do.', changes: [] }]) })).total.before, 980); }
  // Locked pieces and fixtures: refused at once, without another call, and said plainly
  { const r = C.clone(living); find(r, 'sofa').locked = true; for (const kind of ['swap', 'move', 'turn', 'remove']) { const { out, seen } = await run(r, { reply: 'I changed the sofa!', changes: [{ do: kind, id: sofa.id, sku: 'SF-101', x: 1, z: 1, rot: 90, why: 'x' }] }); assert.equal(seen.length, 1); assert.equal(out.refused[0].code, 'locked'); assert(/locked/.test(out.reply) && !/I changed/.test(out.reply)); } }
  { const k = room('Kitchen'), fridge = k.items.find(i => i.name === 'Fridge'); fridge.locked = false; const { out } = await run(k, { reply: 'ok', changes: [{ do: 'remove', id: fridge.id, why: 'x' }, { do: 'move', id: fridge.id, x: 1, z: 1, rot: 0, why: 'x' }] }); assert.equal(out.changes.length, 0); assert(/built in/.test(out.reply)); }
  // Unknown codes and ids go back to the model with the reason, then it gets it right
  { const { out, seen } = await run(living, [{ reply: 'a', changes: [{ do: 'swap', id: sofa.id, sku: 'SF-999', why: 'x' }, { do: 'remove', id: 'ghost', why: 'x' }] }, { reply: 'Swapped it.', changes: [{ do: 'swap', id: sofa.id, sku: 'SF-101', why: 'x' }] }]); assert.equal(seen.length, 2); assert(/SF-999/.test(seen[1].at(-1).content) && /ghost/.test(seen[1].at(-1).content)); assert.equal(out.status, 'done'); }
  // Never more than two retries. What works is kept, the rest is explained
  { const a = { reply: 'All done!', changes: [{ do: 'wall', colour: '#6D4257', name: 'plum', why: 'x' }, { do: 'add', sku: 'BD-903', x: 2.8, z: 2.2, rot: 0, why: 'x' }] }, { out, seen } = await run(living, [a, a, a]); assert.equal(seen.length, 3); assert.equal(out.status, 'partly'); assert.equal(out.room.wall, '#6d4257'); assert.equal(out.refused[0].code, 'fit'); assert(!/All done/.test(out.reply)); }
  // Budget: the room's budget and a limit in the sentence both hold
  { const a = { reply: 'Changed.', changes: [{ do: 'swap', id: sofa.id, sku: 'SF-104', why: 'x' }, { do: 'add', sku: 'PL-141', x: .5, z: 4, rot: 0, why: 'x' }] }; const { out } = await run(living, [a, a, a], { budget: 500 }); assert.deepEqual(out.changes.map(c => c.sku), ['PL-141']); assert.equal(out.refused[0].code, 'budget');
    const { out: said } = await run(living, [a, a, a], { request: 'nicer, under $990' }); assert.equal(said.total.bought, 980); assert.equal(said.refused[0].code, 'budget'); assert.equal((await run(living, [a, a, a], { budget: 0 })).out.changes.length, 0); }
  // A TV goes with its stand and chairs with their table, in the same step
  { const side = find(living, 'sideboard'), { out } = await run(living, { reply: 'Changed.', changes: [{ do: 'move', id: side.id, x: side.x - b.x0 - .5, z: side.z - b.z0, rot: 180, why: 'x' }] }); assert.deepEqual(out.changes.map(c => [c.step, c.to.type]), [[1, 'sideboard'], [1, 'tv']]); assert(Math.abs(out.changes[1].to.x - out.changes[0].to.x - (find(living, 'tv').x - side.x)) < .01); }
  // The far wall is mostly a doorway: the bookshelf slides along to the solid part instead of standing in the room
  { const { out } = await run(living, { reply: 'Moved.', changes: [{ do: 'move', id: shelf.id, x: .5, z: 1.5, rot: 90, why: 'x' }] }), n = find(out.room, 'shelf'); near(n.x - b.x0, n.d / 2 + .02); assert(n.z - b.z0 > 2); }
  // Blocked ways. Hand-written answers in a narrow room, door at the top and the sofa at the far end. Each piece overlaps nothing; only the whole-room check can refuse the table
  { const hall = C.normalise({ poly: [[0, 0], [2.2, 0], [2.2, 5], [0, 5]], openings: [{ type: 'door', edge: 0, start: .7, width: .8 }], items: [{ id: 'sofa', type: 'sofa', name: 'Sofa', x: 1.1, z: 4.53, rot: Math.PI, w: 1.8, d: .9, h: .8 }] }), add = (sku, x, z) => ({ reply: 'I added it.', changes: [{ do: 'add', sku, x, z, rot: 0, why: 'x' }] });
    const wide = add('DT-502', 1.1, 2.5), table = catalog.find(c => c.sku === 'DT-502'); assert.deepEqual(C.itemIssues(hall, C.asItem(table, { x: 1.1, z: 2.5 })), []);
    { const { out, seen } = await run(hall, [wide, wide, wide]); assert.equal(seen.length, 3); assert.equal(out.status, 'none'); assert.deepEqual(out.room, hall); assert.equal(out.refused[0].code, 'fit'); assert(/No clear path from the door to Sofa/.test(out.refused[0].why) && /No clear path/.test(out.reply) && /No clear path/.test(seen[1].at(-1).content)); }
    { const { out, seen } = await run(hall, [wide, add('DT-503', .5, 2.5)]); assert.equal(seen.length, 2); assert.equal(out.status, 'done'); assert.deepEqual(out.changes.map(c => c.sku), ['DT-503']); } // told why, it picks one you can walk past
    { const shelf = add('SH-702', 1.1, .19), { out } = await run(hall, [shelf, shelf, shelf]); assert.equal(out.changes.length, 0); assert.equal(out.refused[0].code, 'fit'); assert(/blocks a doorway/.test(out.refused[0].why)); }
    // The last look at the finished room, on its own: even if placing let the table through, nothing may be applied
    { const real = C.check; C.check = (r, o) => (o && 'budget' in o ? real(r, o) : []); try { await assert.rejects(Ask.ask({ room: hall, request: 'x', budget: 5000, catalog, send: play([wide, wide, wide]) }), e => e.code === 'bad_answer'); } finally { C.check = real; } } }
  // "Moving" a piece to where it stands isn't a change, and must not be reported as one
  { const at = { x: shelf.x - b.x0 + .03, z: shelf.z - b.z0, rot: C.deg(shelf.rot) }, a = { reply: 'I moved the bookshelf.', changes: [{ do: 'move', id: shelf.id, ...at, why: 'x' }] }, { out, seen } = await run(living, [a, a, a]); assert.equal(seen.length, 3); assert.equal(out.changes.length, 0); assert(/already there/.test(out.reply)); }
  // One piece swapped twice costs what it is in the end, inside the amount too; one that leaves again costs nothing
  { const twice = { reply: 'Swapped.', changes: [{ do: 'swap', id: sofa.id, sku: 'SF-102', why: 'x' }, { do: 'swap', id: sofa.id, sku: 'SF-103', why: 'x' }] }, { out, seen } = await run(living, twice, { request: 'a new sofa, under $800' }); assert.equal(seen.length, 1); assert.deepEqual(out.changes.map(c => c.sku), ['SF-102', 'SF-103']); assert.equal(out.total.bought, 720); assert.equal(out.changes.reduce((s, c) => s + c.price, 0), 720);
    const { out: gone } = await run(living, { reply: 'Removed.', changes: [twice.changes[0], { do: 'remove', id: sofa.id, why: 'x' }] }); assert.deepEqual(gone.changes.map(c => c.kind), ['swap', 'remove']); assert.equal(gone.total.bought, 0); assert.equal(gone.total.after, gone.total.before); }
  // The same piece again in the same spot is left out, said, and no reason to ask the model once more. The model is told what is there
  { const show = C.furnish(C.load(JSON.parse(fs.readFileSync(path.join(__dirname, '../web/sample-scan.json'), 'utf8'))), JSON.parse(fs.readFileSync(path.join(__dirname, '../web/showroom.json'), 'utf8')), catalog), r = C.roomsOf(show).find(r => r.name === 'Living room'), b = C.bounds([r]), rug = find(r, 'rug'), at = { x: rug.x - b.x0, z: rug.z - b.z0 - .05, rot: C.deg(rug.rot) };
    const { out, seen } = await run(r, { reply: 'I added a soft rug.', changes: [{ do: 'add', sku: 'RG-121', ...at, why: 'x' }, { do: 'floor', floor: 'walnut', why: 'x' }] }); assert.equal(seen.length, 1); assert.deepEqual(out.changes.map(c => c.kind), ['floor']); assert.deepEqual(out.refused.map(x => [x.name, x.why]), [['Wool rug, berry', 'The same wool rug already stands in that spot, so a second one was left out.']]); assert(!/added a soft rug/.test(out.reply));
    assert(seen[0].at(-1).content.includes('Already in the room from the catalog: 2 of LP-112 (Paper shade floor lamp); RG-121 (Wool rug, berry);')); assert(!/Already in the room from the catalog/.test(Ask.messages({ room: living, request: 'x', catalog, budget: null, cap: null }).at(-1).content), 'nothing to say in a room with none');
    const words = saved['@cf/openai/gpt-oss-120b']['Movie nights under $1,500'].replies.map(x => x.text), { out: film } = await run(r, [words[0]], { request: 'make it cosier for movie nights under $1,500', budget: null }); assert.deepEqual(film.changes.map(c => c.sku), ['SF-104', 'LP-112'], 'its lamp stands beside the other one, not in it'); assert.deepEqual(film.refused.map(x => x.name), ['Wool rug, berry']); assert.equal(film.total.bought, 1050); assert(!/rug and|added/.test(film.reply)); assert.equal(film.reply, '2 changes were made, but not everything could be done. The same wool rug already stands in that spot, so a second one was left out.');
    // side by side is not twice in one spot: chairs, side tables and shelves 2 to 4 cm apart all land, and one inside another does not
    const wide = C.normalise({ poly: [[0, 0], [7, 0], [7, 6], [0, 6]], openings: [{ type: 'door', edge: 2, start: .3, width: .8 }], items: [] }); for (const type of ['chair', 'nightstand', 'shelf']) for (const gap of [.02, .03, .04]) { const p = catalog.find(c => c.type === type), add = x => ({ do: 'add', sku: p.sku, x, z: .02 + p.d / 2, rot: 0, why: 'x' });
      const { out: two } = await run(wide, { reply: 'Two of them.', changes: [add(3), add(3 + p.w + gap)] }, { budget: null }); assert.equal(two.changes.length, 2, `${type}, ${gap}`); assert.deepEqual(two.refused, []); assert.equal(two.reply, 'Two of them.'); const [m, n] = two.room.items; assert(Math.abs(Math.abs(m.x - n.x) - p.w - gap) < .03, `${type} stands where it was asked`);
      if (gap === .02) { const { out: one } = await run(wide, { reply: 'Two of them.', changes: [add(3), add(3 + p.w * .3)] }, { budget: null }); assert.equal(one.changes.length, 1); assert.match(one.refused[0].why, /already stands in that spot/); } } }
  // The model's sums are never shown
  { const { out } = await run(living, { reply: 'I painted. You have $55 left.', changes: [{ do: 'floor', floor: 'walnut', why: 'Only $5' }], cannot: [{ what: 'a rug', why: 'All rugs exceed the remaining $55 budget' }] }); assert(!/\$/.test(out.reply + out.refused[0].why + out.changes[0].reason)); assert.equal(out.reply, 'I painted.'); }
  // Two pieces trading places move together
  { const chair = find(living, 'armchair'), at = i => ({ x: i.x - b.x0, z: i.z - b.z0 }), { out } = await run(living, { reply: 'Changed.', changes: [{ do: 'move', id: shelf.id, ...at(chair), rot: 270, why: 'x' }, { do: 'move', id: chair.id, ...at(shelf), x: 4.98, rot: 270, why: 'x' }] }); assert.deepEqual(out.changes.map(c => c.step), [1, 1]); assert.equal(out.refused.length, 0); }
  // A bed turned round gets its head to a wall, not the middle of the room
  { const { room: r } = cases.find(c => c.name === 'Bed to the window'), bed = find(r, 'bed'), { out } = await run(r, { reply: 'Turned.', changes: [{ do: 'turn', id: bed.id, rot: 0, x: 3.9, z: 3.285, why: 'x' }] }), n = find(out.room, 'bed'); assert(n.z - n.d / 2 - C.bounds([r]).z0 < .3); }
  // Bad JSON, a refusal in prose, a timeout, and an empty request
  { const { out, seen } = await run(living, ['I would love to help!', '{"reply":"x","changes":[', { reply: 'Painted.', changes: [{ do: 'floor', floor: 'walnut', why: 'x' }] }]); assert.equal(seen.length, 3); assert.equal(out.room.floor, 'walnut'); }
  await assert.rejects(run(living, ['Sorry, no.', 'Sorry, no.', 'Sorry, no.']), e => e.code === 'bad_answer' && /nothing has changed/i.test(e.message));
  const late = Object.assign(new Error('late'), { code: 'timeout' }); await assert.rejects(run(living, [late]), e => e.code === 'timeout');
  { const { out } = await run(living, [{ reply: 'Changed.', changes: [{ do: 'floor', floor: 'ash', why: 'x' }, { do: 'swap', id: sofa.id, sku: 'nope', why: 'x' }] }, late]); assert.equal(out.room.floor, 'ash'); assert.equal(out.status, 'partly'); } // a late retry doesn't lose what already worked
  await assert.rejects(run(living, [], { request: '  ' }), e => e.status === 400);
  // Junk of every type changes nothing and never throws
  { const { out } = await run(living, Array(3).fill({ reply: { a: 1 }, changes: [null, 7, { do: 'explode' }, { do: 'move', id: sofa.id, x: 'abc', z: {}, rot: true }, { do: 'wall', colour: 'red;}' }, { do: 'add', sku: 'RG-121', x: 1e9, z: -1e9, rot: 0 }, { do: 'swap', id: '__proto__', sku: 'SF-101' }], cannot: 'no' })); assert.equal(out.changes.length, 0); }
  // Rooms away from 0,0 come back in house coordinates
  { const far = C.shift(C.clone(living), 20, 30), { out } = await run(far, { reply: 'Changed.', changes: [{ do: 'swap', id: sofa.id, sku: 'SF-101', why: 'x' }] }); assert(out.changes[0].to.x > 20 && out.changes[0].from.z > 30); }
}

async function replies() {
  let n = 0;
  for (const [model, set] of Object.entries(saved)) for (const c of cases) {
    const s = set[c.name]; assert(s, `${model} has no saved reply for ${c.name}`); if (!s.replies.length) continue; n++;
    const o = await Ask.ask({ room: c.room, request: c.request, selected: c.selected, budget: c.budget, catalog, send: play([...s.replies.map(r => r.text), ...(s.replies.length < 3 ? [Object.assign(new Error('late'), { code: 'timeout' })] : [])]) }).catch(e => { if (e.code !== 'bad_answer' && e.code !== 'timeout') throw e; });
    if (o) sound(o, c.room, c.budget);
  }
  return n;
}

// server.js with a stand-in for the proxy on this computer. The made-up token must never come back or be logged.
async function server() {
  const token = 'made_up_' + Math.random().toString(36).slice(2), seen = []; let next = [];
  const proxy = http.createServer((q, s) => { let b = ''; q.on('data', d => { b += d; }).on('end', () => { seen.push({ auth: q.headers.authorization, body: JSON.parse(b), url: q.url }); const a = next.shift(); if (a === 'hang') return; s.writeHead(a.status || 200, { 'content-type': 'application/json' }); s.end(a.raw ?? json(a.body ? a.body : a.status ? { error: { message: `bad ${q.headers.authorization}` } } : { choices: [{ message: { content: a.text } }] })); }); });
  await new Promise(ok => proxy.listen(0, '127.0.0.1', ok)); const url = `http://127.0.0.1:${proxy.address().port}/v1`; let said = '', got = '';
  const start = async env => { const port = await new Promise(ok => { const s = http.createServer().listen(0, () => { const p = s.address().port; s.close(() => ok(p)); }); }), clean = { ...process.env }; ['AI', 'AI_MODEL', 'AI_RECORD', 'AI_PROXY_URL', 'AI_PROXY_TOKEN', 'ANTHROPIC_API_KEY'].forEach(k => delete clean[k]);
    const p = spawn(process.execPath, [path.join(__dirname, '../server.js')], { env: { ...clean, PORT: port, ...env } }); [p.stdout, p.stderr].forEach(o => o.on('data', d => { said += d; })); await new Promise((ok, no) => { p.stdout.once('data', ok); p.once('exit', no); });
    return { port, stop: () => p.kill(), get: async u => { const r = await fetch(`http://127.0.0.1:${port}${u}`), t = await r.text(); got += t; return [r.status, t]; }, post: async (u, b) => { const r = await fetch(`http://127.0.0.1:${port}${u}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: json(b) }), t = await r.text(); got += t + json([...r.headers]); return [r.status, JSON.parse(t)]; } }; };
  const living = room('Living room'), sofa = find(living, 'sofa'), good = { text: 'Sure:\n' + json({ reply: 'A warmer sofa.', changes: [{ do: 'swap', id: sofa.id, sku: 'SF-104', why: 'Rust feels warmer' }], cannot: [] }) };
  const s = await start({ AI_PROXY_URL: url, AI_PROXY_TOKEN: token }), slow = await start({ AI_PROXY_URL: url, AI_PROXY_TOKEN: token, AI_ASK_MS: 1500 }), off = await start({});
  try {
    assert.deepEqual(JSON.parse((await s.get('/api/health'))[1]), { claude: true, ai: 'proxy', backup: true }); assert.deepEqual(JSON.parse((await off.get('/api/health'))[1]), { claude: false, ai: null, backup: false });
    next = [good]; let [code, o] = await s.post('/api/ask', { room: living, request: 'warmer sofa', budget: 1500 }); assert.equal(code, 200); sound(o, living, 1500); assert.equal(o.changes[0].sku, 'SF-104'); assert(o.seconds >= 0);
    assert.equal(seen[0].auth, 'Bearer ' + token); assert.equal(seen[0].url, '/v1/chat/completions');
    next = [good]; [code, o] = await s.post('/api/makeover', { room: living, request: 'x', budget: 900, catalog, images: ['aGk='] }); assert.equal(code, 200); assert.equal(o.text, good.text); assert.equal(typeof seen[1].body.messages.at(-1).content, 'string');
    next = [good]; [code] = await s.post('/api/estimate', { images: ['aGk='] }); assert.equal(code, 200); assert(/scout/.test(seen[2].body.model)); assert.equal(seen[2].body.messages.at(-1).content[0].type, 'image_url');
    for (const [status, want, c] of [[401, 502, 'key'], [429, 503, 'busy'], [500, 502, 'ai_error']]) { next = [{ status }, { status }]; [code, o] = await s.post('/api/ask', { room: living, request: 'x' }); assert.deepEqual([code, o.code], [want, c]); assert(!/bad|Bearer/.test(o.error)); next = []; }
    { const before = said.length; next = [{ raw: 'null' }, { raw: 'null' }, { raw: 'null' }, { raw: 'null' }]; [code, o] = await s.post('/api/makeover', { room: living, request: 'x', budget: 900, catalog }); assert.deepEqual([code, o.text], [200, '']); [code, o] = await s.post('/api/ask', { room: living, request: 'x' }); assert(code < 500 || o.code !== 'server', o.code); next = [{ raw: 'null', status: 500 }]; [code, o] = await s.post('/api/estimate', { images: ['aGk='] }); assert.deepEqual([code, o.code], [502, 'ai_error']); assert(!/TypeError/.test(said.slice(before))); next = []; } // a body of JSON `null`
    // The first model hangs: the backup answers. The person never sees the difference
    { const n = seen.length; next = ['hang', good]; [code, o] = await slow.post('/api/ask', { room: living, request: 'warmer sofa' }); assert.equal(code, 200); assert.equal(o.changes[0].sku, 'SF-104'); assert(/gpt-oss/.test(seen[n].body.model) && /scout/.test(seen[n + 1].body.model)); }
    { next = ['hang', 'hang']; const p = slow.post('/api/ask', { room: living, request: 'x' }); [code, o] = await p; assert.deepEqual([code, o.code], [504, 'timeout']); }
    [code, o] = await s.post('/api/ask', { request: 'x' }); assert.deepEqual([code, o.code], [400, 'bad_request']); [code, o] = await s.post('/api/ask', { room: living, request: '' }); assert.equal(code, 400); [code] = await s.post('/api/ask', null); assert.equal(code, 400);
    // Too big: a plain answer, not a dropped connection, whether or not the size is given up front. The AI is never asked
    { const n = seen.length, big = json({ room: living, request: 'x', pad: 'x'.repeat(26e6) }), say = [413, 'bad_request', 'That’s too much to send at once. The limit is 25 MB.'];
      [code, o] = await s.post('/api/ask', { room: living, request: 'x', pad: 'x'.repeat(26e6) }); assert.deepEqual([code, o.code, o.error], say);
      const raw = await new Promise((ok, no) => { const q = http.request({ port: s.port, method: 'POST', path: '/api/ask', headers: { 'content-type': 'application/json' } }, r => { let t = ''; r.on('data', d => { t += d; }).on('end', () => ok([r.statusCode, JSON.parse(t).code, JSON.parse(t).error, r.headers.connection])); }); q.on('error', no); q.write(big.slice(0, 1e6)); q.end(big.slice(1e6)); }); assert.deepEqual(raw, [...say, 'close']);
      assert.equal(seen.length, n); next = [good]; [code] = await s.post('/api/ask', { room: living, request: 'warmer sofa' }); assert.equal(code, 200); }
    [code, o] = await off.post('/api/ask', { room: living, request: 'x' }); assert.deepEqual([code, o.code], [503, 'off']);
    for (const u of ['/.env.local', '/../.env.local', '/%2e%2e/.env.local', '/..%2f.env.local', '/ask.js', '/../server.js']) assert.equal((await s.get(u))[0], 404, u);
    next = ['hang']; const p = s.post('/api/ask', { room: living, request: 'x' }); await new Promise(r => setTimeout(r, 300)); proxy.closeAllConnections(); [code, o] = await p; assert.deepEqual([code, o.code], [502, 'offline']); assert.match(said, /not reached [A-Z_]+\n/); // the log says why, as a code
    assert(!said.includes(token) && !said.includes(url), 'the log leaked');
    // Outside words that look like a code: the key or a host name echoed as the error's type or code, or as a network failure's code. Only listed words are logged
    for (const word of [token, 'localhost']) for (const error of [{ type: word }, { code: word }, { type: word, code: word, message: word }]) { said = ''; next = [{ status: 500, body: { error } }, { status: 500, body: { error } }]; [code, o] = await s.post('/api/ask', { room: living, request: 'x' }); assert.deepEqual([code, o], [502, { error: 'The AI had a problem. Try again.', code: 'ai_error' }]); assert(!said.includes(word), 'an outside word reached the log'); assert.match(said, /error 500\n/); }
    said = ''; next = [{ status: 429, body: { error: { type: 'insufficient_quota' } } }, { status: 429, body: {} }]; await s.post('/api/ask', { room: living, request: 'x' }); assert.match(said, /error 429 insufficient_quota\n/);
    { const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ask-')), f = path.join(dir, 'broken.js'); let b;
      try { for (const [cause, want] of [[{ code: token }, 'unknown'], [{ errors: [{ code: token }], name: token }, 'unknown'], [{ code: 'ENOTFOUND' }, 'ENOTFOUND']]) { fs.writeFileSync(f, `globalThis.fetch = async () => { throw Object.assign(new TypeError('fetch failed'), { cause: ${json(cause)} }); };`); said = ''; b = await start({ AI_PROXY_URL: url, AI_PROXY_TOKEN: token, NODE_OPTIONS: `--require ${json(f)}` }); [code, o] = await b.post('/api/ask', { room: living, request: 'x' }); b.stop(); assert.deepEqual([code, o.code], [502, 'offline']); assert(!said.includes(token)); assert(said.includes(`not reached ${want}\n`)); }
      } finally { if (b) b.stop(); fs.rmSync(dir, { recursive: true }); } }
    assert(!said.includes(token) && !got.includes(token), 'the token leaked'); assert(!said.includes(url) && !got.includes(url), 'the proxy address leaked');
  } finally { s.stop(); slow.stop(); off.stop(); proxy.closeAllConnections(); proxy.close(); }
}

(async () => { await logic(); const n = await replies(); await server(); console.log(`ask: logic, ${n} saved conversations and the server passed`); })().catch(e => { console.error(e); process.exit(1); });
