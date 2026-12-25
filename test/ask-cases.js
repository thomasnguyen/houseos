// The 12 requests both models were tried on, in rooms of the sample house. good(out, base) lists what is wrong with a result.
// Used by tools/try-ai.mjs (live) and test/ask.test.js (saved replies, no network).
const fs = require('node:fs'), path = require('node:path'), C = require('../web/core.js');
const web = f => JSON.parse(fs.readFileSync(path.join(__dirname, '../web', f), 'utf8'));
const catalog = C.loadCatalog(web('catalog.json')), house = C.load(web('sample-scan.json'));
const room = (name, fn) => { const r = C.clone(C.roomsOf(house).find(x => x.name === name)); if (fn) fn(r); return r; };
const first = (r, type) => r.items.find(i => i.type === type), id = (name, type) => first(room(name), type).id;
const kinds = o => o.changes.map(c => c.kind), only = (o, ...k) => (kinds(o).every(x => k.includes(x)) ? [] : [`also did: ${kinds(o).filter(x => !k.includes(x)).join(', ')}`]);
const want = (ok, text) => (ok ? [] : [text]), rgb = h => [1, 3, 5].map(k => parseInt(h.slice(k, k + 2), 16));
const windows = r => r.openings.filter(o => o.type === 'window').map(o => { const s = C.openingEnds(r, o); return { x: (s.a[0] + s.b[0]) / 2, z: (s.a[1] + s.b[1]) / 2, n: s.e.n }; });
const find = r => first(r, 'shelf');
const lit = (t, words) => words.some(w => t.toLowerCase().includes(w));
module.exports = { catalog, room, cases: [
  { name: 'Warmer sofa', room: room('Living room'), budget: 1500, request: 'swap the sofa for something warmer',
    good: o => [...only(o, 'swap'), ...want(o.changes.length === 1 && o.changes[0].from.type === 'sofa' && ['SF-101', 'SF-104'].includes(o.changes[0].sku), 'not one swap to a warm-coloured sofa')] },
  { name: 'Movie nights under $1,500', room: room('Living room'), budget: 3000, request: 'make it cosier for movie nights under $1,500',
    good: o => [...want(o.changes.length >= 2, 'fewer than two changes'), ...want(o.total.bought <= 1500, 'over $1,500'), ...want(first(o.room, 'sofa') && first(o.room, 'tv'), 'lost the sofa or the TV')] },
  { name: 'Bed to the window', room: room('Main bedroom', r => { const b = first(r, 'bed'), n = first(r, 'nightstand'), o = C.bounds([r]); Object.assign(b, { x: o.x0 + 3.9, z: o.z1 - .02 - b.d / 2, rot: Math.PI }); Object.assign(n, { x: o.x0 + 4.98, z: o.z1 - .24, rot: Math.PI }); }), budget: 1000, request: 'turn the bed to face the window',
    good: o => { const b = first(o.room, 'bed'); return [...only(o, 'turn', 'move'), ...want(windows(o.room).some(w => Math.sin(b.rot) * w.n[0] + Math.cos(b.rot) * w.n[1] < -.9), 'the bed doesn’t face a window'), ...want(C.edges(o.room.poly).some(e => C.segDist([b.x - Math.sin(b.rot) * b.d / 2, b.z - Math.cos(b.rot) * b.d / 2], e.a, e.b) < .3), 'the head isn’t against a wall')]; } },
  { name: 'This, in leather', room: room('Living room'), selected: id('Living room', 'armchair'), budget: 800, request: 'swap this for something in leather',
    good: o => [...only(o, 'swap'), ...want(o.changes.length === 1 && o.changes[0].sku === 'AC-203', 'not the leather club chair')] },
  { name: 'Plant by the window', room: room('Living room'), budget: 500, request: 'add a plant by the window',
    good: o => [...only(o, 'add'), ...want(o.changes.length === 1 && o.changes[0].to.type === 'plant' && windows(o.room).some(w => Math.hypot(w.x - o.changes[0].to.x, w.z - o.changes[0].to.z) < 1.5), 'no plant within 1.5 m of a window')] },
  { name: 'Green walls, darker floor', room: room('Main bedroom'), budget: 0, request: 'paint the walls a calm green and give me a darker floor',
    good: o => { const [r, g, b] = rgb(o.room.wall); return [...only(o, 'wall', 'floor'), ...want(g > r && g > b, 'walls aren’t green'), ...want(o.room.floor === 'walnut', 'floor isn’t the dark one')]; } },
  { name: 'More space', room: room('Study'), budget: 500, request: 'take out the bookshelf, I need more space',
    good: o => [...only(o, 'remove'), ...want(!first(o.room, 'shelf') && o.changes.length === 1, 'not just the bookshelf')] },
  { name: 'Locked sofa', room: room('Living room', r => { first(r, 'sofa').locked = true; }), budget: 2000, request: 'replace the sofa with a bigger one and move the bookshelf to the opposite wall',
    good: o => [...only(o, 'move', 'turn'), ...want(find(o.room).x - C.bounds([o.room]).x0 < .3, 'the bookshelf isn’t against the opposite wall'), ...want(o.refused.some(r => /lock/i.test(r.why + r.name)), 'doesn’t say the sofa is locked')] },
  { name: 'Fridge and chairs', room: room('Kitchen'), budget: 400, request: 'get me a bigger fridge and swap the chairs for black ones',
    good: o => [...only(o, 'swap'), ...want(o.changes.length === 4 && o.changes.every(c => c.sku === 'CH-302'), 'not four black chairs'), ...want(o.refused.some(r => lit(r.why + r.name, ['fridge', 'built in', 'locked'])), 'doesn’t say why the fridge stays')] },
  { name: 'Nonsense', room: room('Living room'), budget: 1500, request: 'purple monkey dishwasher seventeen',
    good: o => want(!o.changes.length && o.reply.length > 20, 'changed something, or gave no answer') },
  { name: 'Impossible', room: room('Study'), budget: 5000, request: 'put two king size beds in here and keep everything else',
    good: o => [...want(!o.changes.length, 'claims to have done it'), ...want(o.reply.length > 20 && lit(o.reply + o.refused.map(r => r.why).join(' '), ['small', 'space', 'fit', 'room', 'overlap', 'wide', 'wall']), 'doesn’t say why')] },
  { name: 'More than the money allows', room: room('Main bedroom'), budget: 200, request: 'add a big rug and a floor lamp',
    good: o => [...only(o, 'add'), ...want(o.changes.length >= 1 && o.total.after <= 200, 'nothing added, or over $200'), ...want(o.changes.length >= 2 || o.refused.length, 'doesn’t say what was left out')] },
] };
