// Shared logic: house file (floors > rooms > items), scan conversion, fit check, layout planning, prompts.
// Runs in the browser (window.Core) and in Node (require).
// Units are metres. Every room's corners are in house coordinates, so floors line up. x runs right and z runs down on the plan.
// rot is radians about the vertical axis; an item's front faces (sin rot, cos rot).
(function (root, make) {
  if (typeof module === 'object' && module.exports) module.exports = make();
  else root.Core = make();
})(typeof self !== 'undefined' ? self : this, function () {
  const NAME = 'HouseOS'; // the product's name, typed here and in the two pages' <title>, nowhere else
  const TYPES = ['sofa', 'armchair', 'chair', 'coffee table', 'dining table', 'nightstand', 'desk', 'shelf', 'sideboard', 'bed', 'lamp', 'rug', 'tv', 'plant', 'fixture'];
  const BACK_TO_WALL = new Set(['sofa', 'shelf', 'sideboard', 'bed', 'tv', 'desk', 'nightstand', 'fixture']);
  const DOOR_CLEAR = 0.75, BODY = 0.25, TOL = 0.03, RUGS = 0.1; // RUGS: how far one rug may lie over another
  const clone = o => JSON.parse(JSON.stringify(o));
  const num = (v, d) => (typeof v === 'number' && isFinite(v) ? v : d);
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const uid = p => p + Math.random().toString(36).slice(2, 8);

  // ---------- geometry ----------
  const spin = (x, z, r) => [x * Math.cos(r) + z * Math.sin(r), -x * Math.sin(r) + z * Math.cos(r)];
  function corners(i) {
    return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => {
      const [x, z] = spin(a * i.w / 2, b * i.d / 2, i.rot);
      return [i.x + x, i.z + z];
    });
  }
  function area(p) { let s = 0; p.forEach((a, i) => { const b = p[(i + 1) % p.length]; s += a[0] * b[1] - b[0] * a[1]; }); return s / 2; }
  function edges(poly) {
    return poly.map((a, i) => {
      const b = poly[(i + 1) % poly.length], len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1e-6;
      const u = [(b[0] - a[0]) / len, (b[1] - a[1]) / len];
      return { i, a, b, len, u, n: [-u[1], u[0]] }; // n points into the room (positive area)
    });
  }
  function segDist(p, a, b) {
    const dx = b[0] - a[0], dz = b[1] - a[1], l = dx * dx + dz * dz || 1e-9;
    const t = clamp(((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / l, 0, 1);
    return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dz);
  }
  function inside(p, poly, tol = 0) {
    let c = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const [xi, zi] = poly[i], [xj, zj] = poly[j];
      if ((zi > p[1]) !== (zj > p[1]) && p[0] < (xj - xi) * (p[1] - zi) / (zj - zi) + xi) c = !c;
    }
    return c || (tol > 0 && poly.some((a, i) => segDist(p, a, poly[(i + 1) % poly.length]) <= tol));
  }
  // Depth of overlap between two convex quads; 0 when apart.
  function overlap(A, B) {
    let min = Infinity;
    for (const q of [A, B]) for (let i = 0; i < 2; i++) {
      const a = q[i], b = q[i + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1e-9;
      const n = [-(b[1] - a[1]) / l, (b[0] - a[0]) / l];
      const pr = Q => { const v = Q.map(p => p[0] * n[0] + p[1] * n[1]); return [Math.min(...v), Math.max(...v)]; };
      const [a0, a1] = pr(A), [b0, b1] = pr(B), d = Math.min(a1, b1) - Math.max(a0, b0);
      if (d <= 0) return 0;
      min = Math.min(min, d);
    }
    return min;
  }
  function openingEnds(room, o) {
    const e = edges(room.poly)[o.edge];
    if (!e) return null;
    const at = t => [e.a[0] + e.u[0] * t, e.a[1] + e.u[1] * t];
    return { e, a: at(o.start), b: at(o.start + o.width) };
  }
  function doorZones(room) {
    return room.openings.filter(o => o.type !== 'window').map(o => {
      const s = openingEnds(room, o); if (!s) return null;
      const n = s.e.n, k = DOOR_CLEAR;
      return [s.a, s.b, [s.b[0] + n[0] * k, s.b[1] + n[1] * k], [s.a[0] + n[0] * k, s.a[1] + n[1] * k]];
    }).filter(Boolean);
  }

  // ---------- fit check ----------
  const surf = t => t === 'dining table' || t === 'desk';
  const stand = t => t === 'sideboard' || t === 'shelf';
  // A scan's wall height is not automatically a measured ceiling. Only a person's explicit value or a measured-room height counts.
  const ceilingOf = r => typeof r.ceiling === 'number' && Number.isFinite(r.ceiling) && r.ceiling >= 1.8 && r.ceiling <= 6 ? r.ceiling : r.source === 'measured-ceiling' ? r.height : null;
  function allowed(a, b) { // overlap depth that is fine for this pair
    if (a.type === 'rug' && b.type === 'rug') return RUGS;
    if (a.type === 'rug' || b.type === 'rug') return Infinity;
    if ((a.type === 'tv' && stand(b.type)) || (b.type === 'tv' && stand(a.type))) return Infinity;
    if ((a.type === 'chair' && surf(b.type)) || (b.type === 'chair' && surf(a.type))) return 0.35;
    return TOL;
  }
  const above = (a, b) => a.lift > 0 && a.lift >= (b.lift || 0) + b.h - TOL; // a cabinet on the wall, over a sofa
  function itemIssues(room, it, others) {
    const out = [], c = corners(it);
    const pts = c.concat(c.map((p, i) => [(p[0] + c[(i + 1) % 4][0]) / 2, (p[1] + c[(i + 1) % 4][1]) / 2]));
    const ceiling = ceilingOf(room); if (ceiling != null && (it.lift || 0) + it.h > ceiling + 1e-6) out.push({ id: it.id, kind: 'ceiling', text: `${it.name} is taller than the ceiling` });
    // Wall-shaped notches can poke into an item without catching its corners.
    const poked = room.poly.some(p => { const [x, z] = spin(p[0] - it.x, p[1] - it.z, -it.rot); return Math.abs(x) < it.w / 2 - TOL && Math.abs(z) < it.d / 2 - TOL; });
    if (poked || !pts.every(p => inside(p, room.poly, TOL))) out.push({ id: it.id, kind: 'wall', text: `${it.name} goes through a wall` });
    if (it.type !== 'rug') doorZones(room).forEach(z => { if (overlap(c, z) > TOL) out.push({ id: it.id, kind: 'door', text: `${it.name} blocks a doorway` }); });
    (others || room.items).forEach(o => {
      if (o.id !== it.id && !above(it, o) && !above(o, it) && overlap(c, corners(o)) > allowed(it, o)) out.push({ id: it.id, other: o.id, kind: 'overlap', text: `${it.name} overlaps ${o.name}` });
    });
    return out;
  }
  // Floor cells a person can reach from a doorway.
  function reach(room) {
    const zones = doorZones(room); if (!zones.length) return null;
    const xs = room.poly.map(p => p[0]), zs = room.poly.map(p => p[1]), s = 0.1;
    const x0 = Math.min(...xs), z0 = Math.min(...zs), W = Math.ceil((Math.max(...xs) - x0) / s), H = Math.ceil((Math.max(...zs) - z0) / s);
    const solid = room.items.filter(i => i.type !== 'rug' && i.type !== 'chair' && i.type !== 'tv');
    const es = edges(room.poly), at = k => [x0 + (k % W + .5) * s, z0 + ((k / W | 0) + .5) * s];
    const free = new Uint8Array(W * H), seen = new Uint8Array(W * H), q = [];
    for (let k = 0; k < W * H; k++) {
      const p = at(k);
      if (!inside(p, room.poly) || es.some(e => segDist(p, e.a, e.b) < BODY - .05)) continue;
      free[k] = solid.every(i => rectDist(p, i) >= BODY) ? 1 : 0;
      if (free[k] && zones.some(z => inside(p, z))) { seen[k] = 1; q.push(k); }
    }
    while (q.length) {
      const k = q.pop(), x = k % W;
      for (const n of [x > 0 ? k - 1 : -1, x < W - 1 ? k + 1 : -1, k - W, k + W]) if (n >= 0 && n < W * H && free[n] && !seen[n]) { seen[n] = 1; q.push(n); }
    }
    const pts = []; seen.forEach((v, k) => v && pts.push(at(k)));
    return pts;
  }
  function rectDist(p, i) {
    const [x, z] = spin(p[0] - i.x, p[1] - i.z, -i.rot);
    return Math.hypot(Math.max(0, Math.abs(x) - i.w / 2), Math.max(0, Math.abs(z) - i.d / 2));
  }
  const depth = (a, b) => overlap(corners(a), corners(b));
  // The same catalog piece already standing where `it` would go: more than a third of the smaller one's short side lies inside the other. Side by side is no twin.
  const twin = (room, it) => (it.sku && room.items.find(o => o.id !== it.id && o.sku === it.sku && depth(it, o) > Math.min(it.w, it.d, o.w, o.d) / 3)) || null;
  // What is wrong with `it` that was not so before. `was`: the piece where it stood in this room, or the one it replaces. An overlap that is no deeper than it was is not news.
  function newIssues(room, it, others, was) {
    const bad = itemIssues(room, it, others); return was ? bad.filter(s => { if (s.kind !== 'overlap') return true; const find = l => l.find(o => o.id === s.other), o = find(others || room.items); return depth(it, o) > depth(was, find(room.items) || o) + 1e-6; }) : bad;
  }
  const pose = i => i && [...([i.x, i.z, i.rot, i.w, i.d].map(v => Math.round(v * 100))), i.h, i.lift || 0].join();
  // Checks a layout. With a baseline, anything already true of the scanned room is not reported, nor an overlap that is no deeper than it was there.
  function check(room, { baseline, budget } = {}) {
    const same = new Set(), out = [], seen = new Set();
    if (baseline) room.items.forEach(i => { if (pose(i) === pose(baseline.items.find(b => b.id === i.id))) same.add(i.id); });
    const before = i => { const b = baseline.items.filter(b => b.id === i.id); return b.length ? b : baseline.items.filter(b => b.type === i.type && !room.items.some(o => o.id === b.id)); }; // a new piece is measured by the ones of its kind that left
    const noDeeper = s => { const [a, b] = [s.id, s.other].map(id => room.items.find(i => i.id === id)); return depth(a, b) <= Math.max(0, ...before(a).flatMap(p => before(b).map(q => depth(p, q)))) + 1e-6; };
    room.items.forEach(i => itemIssues(room, i).forEach(s => {
      if (same.has(i.id) && (!s.other || same.has(s.other))) return; if (baseline && s.kind === 'overlap' && noDeeper(s)) return;
      const key = s.kind + [s.id, s.other || ''].sort().join();
      if (!seen.has(key)) { seen.add(key); out.push(s); }
    }));
    const stuck = r => { const pts = reach(r); return new Set(pts ? r.items.filter(i => !['rug', 'lamp', 'plant', 'tv', 'nightstand', 'fixture'].includes(i.type) && !pts.some(p => rectDist(p, i) < 0.5)).map(i => i.id) : []); };
    const was = baseline ? stuck(baseline) : new Set();
    stuck(room).forEach(id => { if (!was.has(id)) { const i = room.items.find(x => x.id === id); out.push({ id, kind: 'path', text: `No clear path from the door to ${i.name}` }); } });
    if (budget != null && spend(room) > budget) out.push({ kind: 'budget', text: `New pieces cost $${spend(room)}, over the $${budget} budget` });
    return out;
  }
  const spend = room => room.items.reduce((s, i) => s + (i.sku ? i.price || 0 : 0), 0);

  // Nearest pose that passes the hard checks, or null.
  function settle(room, it, max = 2.5, ok = null) { // `ok`: another test than the hard checks
    const others = room.items.filter(o => o.id !== it.id), turns = [0, Math.PI / 2, -Math.PI / 2, Math.PI];
    for (const t of turns) for (let r = 0; r <= max; r += 0.1) {
      const n = r ? Math.max(8, Math.round(r * 24)) : 1;
      for (let k = 0; k < n; k++) {
        const a = k / n * 2 * Math.PI, c = { ...it, x: it.x + r * Math.cos(a), z: it.z + r * Math.sin(a), rot: it.rot + t };
        if (ok ? ok(c) : !itemIssues(room, c, others).length) return c;
      }
    }
    return null;
  }

  // ---------- room files ----------
  function normalise(r) {
    if (!Array.isArray(r.poly) || r.poly.length < 3) throw new Error('The scan has no usable walls.');
    let poly = r.poly.map(p => [num(+p[0], NaN), num(+p[1], NaN)]);
    if (poly.flat().some(isNaN) || Math.abs(area(poly)) < 1) throw new Error('The scan has no usable walls.');
    let openings = (r.openings || []).slice(0, 40), n = poly.length;
    if (area(poly) < 0) {
      const old = edges(poly); poly = poly.slice().reverse();
      openings = openings.map(o => { const e = old[o.edge]; return e ? { ...o, edge: (2 * n - 2 - o.edge) % n, start: e.len - num(o.start, 0) - num(o.width, .8) } : o; });
    }
    const es = edges(poly), height = clamp(num(r.height, 2.5), 1.8, 6);
    openings = openings.filter(o => es[o.edge]).map(o => { // a wall's number may come as text, and shareDoors compares numbers
      const len = es[o.edge].len, width = clamp(num(o.width, .8), .2, len), win = o.type === 'window';
      const y = clamp(num(o.y, win ? .9 : 0), 0, height - .2);
      return { id: String(o.id || uid('o')), type: win ? 'window' : o.type === 'opening' ? 'opening' : 'door', edge: +o.edge, width, start: clamp(num(o.start, 0), 0, len - width), y, h: clamp(num(o.h, win ? 1.2 : 2.03), .2, height - y) };
    });
    const ids = new Set();
    const items = (r.items || []).filter(i => i && typeof i === 'object').slice(0, 80).map(i => {
      let id = String(i.id || uid('i')); if (ids.has(id)) id = uid('i'); ids.add(id);
      const type = TYPES.includes(i.type) ? i.type : 'fixture';
      return { id, type, name: String(i.name || type).slice(0, 60), x: num(i.x, 1), z: num(i.z, 1), rot: num(i.rot, 0), w: clamp(num(i.w, .6), .05, 6), d: clamp(num(i.d, .6), .02, 6), h: clamp(num(i.h, .8), .01, 4), color: /^#[0-9a-f]{6}$/i.test(i.color) ? i.color : '#b9aea4', price: num(i.price, 0), locked: !!i.locked || type === 'fixture', ...(num(i.lift, 0) > 0 ? { lift: Math.min(i.lift, 5) } : {}), ...(i.sku ? { sku: String(i.sku) } : {}), ...(i.replaces ? { replaces: String(i.replaces) } : {}) };
    });
    const hex = (v, d) => (/^#[0-9a-f]{6}$/i.test(v) ? v : d);
    return { id: String(r.id || uid('r')), name: String(r.name || 'My room').slice(0, 60), source: r.source || 'file', poly, height, ...(typeof r.ceiling === 'number' && Number.isFinite(r.ceiling) && r.ceiling >= 1.8 && r.ceiling <= 6 ? { ceiling: r.ceiling } : {}), openings, items, wall: hex(r.wall, '#efe7dd'), floor: ['oak', 'walnut', 'ash', 'concrete', 'carpet', 'tile'].includes(r.floor) ? r.floor : 'oak' };
  }

  const cat = c => (typeof c === 'string' ? c : c && typeof c === 'object' ? Object.keys(c)[0] : '') || '';
  const flat = v => (Array.isArray(v) ? v.flat(3).map(Number) : v && typeof v === 'object' ? flat(v.columns || Object.values(v)) : []);
  function kind(c, w, d, h) {
    if (c === 'sofa' || c === 'bed') return [c, c === 'sofa' ? 'Sofa' : 'Bed'];
    if (c === 'television') return ['tv', 'TV'];
    if (c === 'chair') return Math.min(w, d) > .65 ? ['armchair', 'Armchair'] : ['chair', 'Chair'];
    if (c === 'storage') return h > 1.2 ? ['shelf', 'Bookshelf'] : ['sideboard', 'Sideboard'];
    if (c === 'table') return h < .56 ? (Math.max(w, d) < .6 ? ['nightstand', 'Side table'] : ['coffee table', 'Coffee table']) : ['dining table', 'Table'];
    const names = { washerDryer: 'Washer/dryer', refrigerator: 'Fridge' };
    return ['fixture', names[c] || c.charAt(0).toUpperCase() + c.slice(1) || 'Fixture'];
  }
  const TINT = { sofa: '#8d97a3', armchair: '#a58f7c', chair: '#8a6b4f', 'coffee table': '#9b7653', 'dining table': '#9b7653', nightstand: '#9b7653', desk: '#9b7653', shelf: '#7f6148', sideboard: '#7f6148', bed: '#c9c2ba', tv: '#22252a', fixture: '#eceae6' };

  const read = s => { const t = flat(s.transform), d = flat(s.dimensions); if (t.length !== 16 || d.length < 3 || t.concat(d).some(v => !isFinite(v))) return null; return { c: [t[12], t[13], t[14]], x: [t[0], t[2]], t, w: d[0], h: d[1], d: d[2], cat: cat(s.category), id: s.identifier || s.id }; };
  // The floor RoomPlan found, corner by corner, in the scan's own coordinates; null when there is none, or it is not the floor of these walls.
  function floorOf(scan, walls) {
    let best = null; (Array.isArray(scan.floors) ? scan.floors : []).forEach(f => {
      const t = flat(f && f.transform), c = f && Array.isArray(f.polygonCorners) ? f.polygonCorners.map(flat) : []; if (t.length !== 16 || c.length < 3 || c.some(p => p.length < 3) || t.concat(...c).some(v => !isFinite(v))) return;
      const all = c.map(p => [t[0] * p[0] + t[4] * p[1] + t[8] * p[2] + t[12], t[2] * p[0] + t[6] * p[1] + t[10] * p[2] + t[14]]), poly = all.filter((p, i) => { const q = all[(i + 1) % all.length]; return Math.hypot(p[0] - q[0], p[1] - q[1]) > .01; });
      if (poly.length > 2 && Math.abs(area(poly)) > 1 && (!best || Math.abs(area(poly)) > Math.abs(area(best)))) best = poly;
    });
    if (!best) return null; const es = edges(best), on = walls.filter(w => es.some(e => segDist([w.c[0], w.c[2]], e.a, e.b) < .15)); return on.length * 2 >= walls.length ? best : null;
  }
  // A room's outline in the scan's own coordinates: the floor's, or else the walls joined end to end.
  function outline(scan) {
    const walls = (scan.walls || []).map(read).filter(Boolean).map(s => { const l = Math.hypot(...s.x) || 1, u = [s.x[0] / l, s.x[1] / l]; return { ...s, a: [s.c[0] - u[0] * s.w / 2, s.c[2] - u[1] * s.w / 2], b: [s.c[0] + u[0] * s.w / 2, s.c[2] + u[1] * s.w / 2] }; });
    if (walls.length < 3) throw new Error('A scan needs at least three walls.');
    const done = (poly, floor) => { const long = edges(poly).reduce((a, b) => (b.len > a.len ? b : a)); return { poly, walls, floor, long: long.len, ang: Math.atan2(long.u[1], long.u[0]), base: Math.min(...walls.map(w => w.c[1] - w.h / 2)), height: Math.max(...walls.map(w => w.h)) }; };
    const found = floorOf(scan, walls); if (found) return done(found, true);
    const dist = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]), left = walls.slice(1), chain = [[walls[0].a, walls[0].b]];
    while (left.length) {
      const end = chain[chain.length - 1][1]; let best = null;
      left.forEach((w, i) => [[w.a, w.b], [w.b, w.a]].forEach(s => { const d = dist(end, s[0]); if (!best || d < best.d) best = { d, i, s }; }));
      if (best.d > .6 && chain.length > 2 && dist(end, chain[0][0]) < best.d) break; // leftover partition walls
      chain.push(best.s); left.splice(best.i, 1);
    }
    const meet = ([a, b], [c, d]) => { const r = [b[0] - a[0], b[1] - a[1]], s = [d[0] - c[0], d[1] - c[1]], k = r[0] * s[1] - r[1] * s[0]; if (Math.abs(k) < .15 * Math.hypot(...r) * Math.hypot(...s)) return null; const t = ((c[0] - a[0]) * s[1] - (c[1] - a[1]) * s[0]) / k; return [a[0] + r[0] * t, a[1] + r[1] * t]; };
    const poly = [];
    chain.forEach((s, i) => { const next = chain[(i + 1) % chain.length], p = meet(s, next); if (p && dist(p, s[1]) < .6 && dist(p, next[0]) < .6) poly.push(p); else if (dist(s[1], next[0]) < .15) poly.push(s[1]); else poly.push(s[1], next[0]); });
    return done(poly, false);
  }
  const LABEL = { livingRoom: 'Living room', bedroom: 'Bedroom', bathroom: 'Bathroom', kitchen: 'Kitchen', diningRoom: 'Dining room' };
  function guessName(items) { const has = n => items.some(i => i.type === n || i.name === n); return has('Toilet') || has('Bathtub') ? 'Bathroom' : has('bed') ? 'Bedroom' : has('Stove') || has('Oven') || has('Fridge') ? 'Kitchen' : has('sofa') ? 'Living room' : has('Washer/dryer') ? 'Laundry' : has('dining table') && items.filter(i => i.type === 'chair').length > 2 ? 'Dining room' : 'Room'; }
  // Accepts RoomPlan's CapturedRoom JSON or the simplified version the iPhone app sends.
  // Pass ang to keep the room in shared house coordinates, turned by that angle.
  function fromRoomPlan(scan, ang) {
    const o = outline(scan), shared = ang != null, base = o.base; if (!shared) ang = o.ang;
    const turn = p => spin(p[0], p[1], ang); let poly = o.poly.map(turn);
    const mx = shared ? 0 : Math.min(...poly.map(p => p[0])), mz = shared ? 0 : Math.min(...poly.map(p => p[1])), put = p => { const q = turn(p); return [q[0] - mx, q[1] - mz]; };
    poly = poly.map(p => [p[0] - mx, p[1] - mz]);
    if (area(poly) < 0) poly.reverse();
    const es = edges(poly), openings = [], along = (e, p) => (p[0] - e.a[0]) * e.u[0] + (p[1] - e.a[1]) * e.u[1];
    // With the floor known, a wall that is not on its edge stands inside the room (a shower's, a half wall), and an edge without a wall is open to the next room.
    const lines = o.floor ? o.walls.map(w => ({ w, a: put(w.a), b: put(w.b) })) : [], onEdge = (l, e) => segDist(l.a, e.a, e.b) < .2 && segDist(l.b, e.a, e.b) < .2;
    const inner = lines.filter(l => l.w.w > .1 && !es.some(e => onEdge(l, e))).map(l => ({ ...l, e: edges([l.a, l.b])[0], gaps: [] }));
    // What [from, to] leaves of a line of length `len`, as pieces of at least `least`.
    const rest = (len, taken, least) => { const out = []; let at = 0; taken.concat([[len, len]]).sort((a, b) => a[0] - b[0]).forEach(([a, b]) => { if (a - at >= least) out.push([at, a]); at = Math.max(at, b); }); return out; };
    [['door', scan.doors], ['window', scan.windows], ['opening', scan.openings]].forEach(([type, list]) => (list || []).map(read).filter(Boolean).forEach(s => {
      const p = put([s.c[0], s.c[2]]), e = es.reduce((a, b) => (segDist(p, b.a, b.b) < segDist(p, a.a, a.b) ? b : a));
      const far = segDist(p, e.a, e.b), d = turn(s.x), own = far > .02 ? inner.filter(l => segDist(p, l.a, l.b) < Math.min(.2, far) && Math.abs(d[0] * l.e.u[0] + d[1] * l.e.u[1]) > .95) : [];
      if (own.length) { if (type !== 'window') own.forEach(l => { const t = along(l.e, p); l.gaps.push([t - s.w / 2, t + s.w / 2]); }); return; } // a door in an inner wall is a gap in that wall
      if (far > .5) return; const t = along(e, p);
      openings.push({ id: s.id, type, edge: e.i, start: t - s.w / 2, width: s.w, y: type === 'window' ? s.c[1] - s.h / 2 - base : 0, h: s.h });
    }));
    if (o.floor) es.forEach(e => {
      const walls = lines.filter(l => onEdge(l, e)).map(l => [along(e, l.a), along(e, l.b)].sort((a, b) => a - b)), holes = openings.filter(q => q.edge === e.i).map(q => [q.start, q.start + q.width]);
      rest(e.len, walls.concat(holes), .6).forEach(([a, b]) => openings.push({ id: `${scan.identifier || scan.id || ''}-open-${e.i}-${Math.round(a * 100)}`, type: 'opening', edge: e.i, start: a, width: b - a, y: 0, h: o.height }));
    });
    const items = (scan.objects || []).map(read).filter(Boolean).map(s => {
      const [x, z] = put([s.c[0], s.c[2]]), [type, name] = kind(s.cat, s.w, s.d, s.h);
      const i = { id: s.id, type, name, x, z, rot: Math.atan2(-s.t[2], s.t[0]) + ang, w: s.w, d: s.d, h: s.h, color: TINT[type] };
      if (BACK_TO_WALL.has(type)) { // the scan does not say which side is the front, so put the back to the nearest wall
        const f = [Math.sin(i.rot), Math.cos(i.rot)], near = k => Math.min(...es.map(e => segDist([x + f[0] * k * i.d / 2, z + f[1] * k * i.d / 2], e.a, e.b)));
        if (near(1) < near(-1) - .05) i.rot += Math.PI;
      }
      const up = s.c[1] - s.h / 2 - base; if (up > .3) i.lift = up; // it hangs on the wall or stands on something
      return i;
    });
    items.forEach(i => { if (!i.lift) return; if (i.type === 'tv' && items.some(q => q.type === 'sideboard' && Math.hypot(q.x - i.x, q.z - i.z) < .3)) delete i.lift; else i.locked = true; }); // a TV on its stand goes with the stand; the rest stays on its wall
    inner.forEach(l => rest(l.e.len, l.gaps, .1).forEach(([a, b], k) => { const t = (a + b) / 2; items.push({ id: `${l.w.id}-${k}`, type: 'fixture', name: 'Inner wall', x: l.a[0] + l.e.u[0] * t, z: l.a[1] + l.e.u[1] * t, rot: Math.atan2(-l.e.u[1], l.e.u[0]), w: b - a, d: .1, h: l.w.h, color: '#efe7dd' }); }));
    const label = (scan.sections || []).map(q => LABEL[cat(q.label || q)]).filter(Boolean)[0], name = scan.name || label || guessName(items);
    return normalise({ id: scan.identifier || scan.id, name, source: 'lidar', poly, height: o.height, openings, items, floor: /bath|laundry/i.test(name) ? 'tile' : 'oak' });
  }

  // ---------- houses ----------
  const roomsOf = h => h.floors.flatMap(f => f.rooms);
  const findRoom = (h, id) => { for (const f of h.floors) for (const r of f.rooms) if (r.id === id) return { floor: f, room: r }; return null; };
  function shift(r, dx, dz) { r.poly = r.poly.map(p => [p[0] + dx, p[1] + dz]); r.items.forEach(i => { i.x += dx; i.z += dz; }); return r; }
  function bounds(rooms) { const p = rooms.flatMap(r => r.poly), x = p.map(q => q[0]), z = p.map(q => q[1]); return { x0: Math.min(...x), x1: Math.max(...x), z0: Math.min(...z), z1: Math.max(...z) }; }
  function turnRoom(r) { const b = bounds([r]), cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2; r.poly = r.poly.map(p => { const q = spin(p[0] - cx, p[1] - cz, Math.PI / 2); return [q[0] + cx, q[1] + cz]; }); r.items.forEach(i => { const q = spin(i.x - cx, i.z - cz, Math.PI / 2); i.x = q[0] + cx; i.z = q[1] + cz; i.rot += Math.PI / 2; }); return r; }
  function renumber(r) { r.id = uid('r'); r.items.forEach(i => { i.id = uid('i'); }); return r; }
  // Facing wall of another room close behind this edge: { room, edge, gap }.
  function behind(rooms, r, e, t = e.len / 2) {
    const p = [e.a[0] + e.u[0] * t, e.a[1] + e.u[1] * t]; let best = null;
    rooms.forEach(o => o !== r && edges(o.poly).forEach(f => { if (f.u[0] * e.u[0] + f.u[1] * e.u[1] > -.95) return; const gap = segDist(p, f.a, f.b); if (gap < .4 && (!best || gap < best.gap)) best = { room: o, edge: f, gap }; }));
    return best;
  }
  // A doorway seen from one room is also a doorway in the room behind it.
  function shareDoors(rooms) {
    rooms.forEach(r => { const es = edges(r.poly); r.openings.slice().forEach(o => {
      if (o.type === 'window') return; const e = es[o.edge], m = o.start + o.width / 2, b = behind(rooms, r, e, m); if (!b) return;
      const p = [e.a[0] + e.u[0] * m, e.a[1] + e.u[1] * m], f = b.edge, t = (p[0] - f.a[0]) * f.u[0] + (p[1] - f.a[1]) * f.u[1];
      if (t < 0 || t > f.len || b.room.openings.some(q => q.edge === f.i && q.type !== 'window' && Math.abs(q.start + q.width / 2 - t) < .5)) return;
      const w = Math.min(o.width, f.len); b.room.openings.push({ id: uid('copy-'), type: o.type, edge: f.i, start: clamp(t - w / 2, 0, f.len - w), width: w, y: 0, h: Math.min(o.h, b.room.height) });
    }); });
    return rooms;
  }
  function normaliseHouse(h) {
    if (!Array.isArray(h.floors)) throw new Error("That file isn't a house scan.");
    const seen = new Set(), used = {}, left = []; // left: names of rooms with no usable outline; one of those never stops the rest
    const floors = h.floors.slice(0, 12).map((f, k) => {
      const rooms = (Array.isArray(f && f.rooms) ? f.rooms : []).slice(0, 60).flatMap((r, n) => { try { return [normalise(r)]; } catch { left.push(roomLabel(r, n)); return []; } }); rooms.forEach(r => { if (seen.has(r.id)) r.id = uid('r'); seen.add(r.id); r.items.forEach(i => { if (seen.has(i.id)) i.id = uid('i'); seen.add(i.id); }); });
      return { id: String(f && f.id || uid('f')), name: String(f && f.name || FLOORNAME(k)).slice(0, 40), rooms: shareDoors(rooms) };
    });
    if (!floors.length) floors.push({ id: uid('f'), name: 'Main floor', rooms: [] });
    floors.forEach(f => f.rooms.forEach(r => { const n = r.name; used[n] = (used[n] || 0) + 1; if (used[n] > 1) r.name = `${n.replace(/ \d+$/, '')} ${used[n]}`; }));
    return { version: 2, name: String(h.name || 'My house').slice(0, 60), floors, ...(left.length ? { skipped: left.length, left } : {}) };
  }
  const roomLabel = (r, n) => String((r && r.name) || `Room ${n + 1}`).slice(0, 60);
  const FLOORNAME = k => ['Main floor', 'Upstairs'][k] || `Floor ${k + 1}`;
  // Several rooms scanned in one session share coordinates, including height.
  function fromStructure(s) {
    const got = [], bad = []; s.rooms.forEach((scan, k) => { try { const o = outline(scan); fromRoomPlan(scan); got.push({ scan, o }); } catch { bad.push(roomLabel(scan, k)); } });
    if (!got.length) throw new Error('No room in that scan had usable walls.');
    const ang = got.reduce((a, b) => (b.o.long > a.o.long ? b : a)).o.ang, levels = [];
    got.sort((a, b) => a.o.base - b.o.base).forEach(g => { // rooms more than a half-storey apart are on different floors
      const last = levels[levels.length - 1]; if (last && g.o.base - last.base < 1.4) last.list.push(g); else levels.push({ base: g.o.base, list: [g] });
    });
    // Phone tracking can drift in height, so fall back on Apple's floor numbers when heights look flat.
    const stories = [...new Set(got.map(g => g.scan.story).filter(v => typeof v === 'number'))].sort((a, b) => a - b);
    const groups = levels.length === 1 && stories.length > 1 ? stories.map(v => got.filter(g => g.scan.story === v)) : levels.map(l => l.list), names = s.floorNames || [];
    const h = normaliseHouse({ name: s.name || 'My house', floors: groups.map((l, k) => ({ name: names[k], rooms: l.map(g => fromRoomPlan(g.scan, ang)) })) }), b = bounds(roomsOf(h));
    roomsOf(h).forEach(r => shift(r, -b.x0, -b.z0)); h.skipped = bad.length; if (bad.length) h.left = bad; return h;
  }
  // Any supported file becomes a house.
  function load(data) {
    if (typeof data === 'string') data = JSON.parse(data);
    if (data && data.floors && !data.walls) return normaliseHouse(data);
    if (data && Array.isArray(data.rooms)) return fromStructure(data);
    const one = data && data.poly ? normalise(data) : data && data.walls ? fromRoomPlan(data) : null;
    if (!one) throw new Error("That file isn't a room or house scan.");
    return normaliseHouse({ name: 'My house', floors: [{ rooms: [one] }] });
  }
  // Puts a separately scanned room beside the others on a floor.
  function addRoom(house, floorId, room) {
    const f = house.floors.find(x => x.id === floorId) || house.floors[0], r = renumber(clone(room)), b = f.rooms.length ? bounds(f.rooms) : null, c = bounds([r]);
    if (b) shift(r, b.x1 + .12 - c.x0, b.z0 - c.z0); f.rooms.push(r); shareDoors(f.rooms); return r;
  }
  // Moves a room, snapping its walls to its neighbours, 0.12 m apart.
  function moveRoom(rooms, r, dx, dz) {
    shift(r, dx, dz); const c = bounds([r]); let sx = null, sz = null;
    rooms.forEach(o => { if (o === r) return; const b = bounds([o]), t = (v, best) => (Math.abs(v) < .3 && (best == null || Math.abs(v) < Math.abs(best)) ? v : best);
      if (c.z0 < b.z1 + .3 && c.z1 > b.z0 - .3) { sx = t(b.x1 + .12 - c.x0, sx); sx = t(b.x0 - .12 - c.x1, sx); }
      if (c.x0 < b.x1 + .3 && c.x1 > b.x0 - .3) { sz = t(b.z1 + .12 - c.z0, sz); sz = t(b.z0 - .12 - c.z1, sz); }
      sx = t(b.x0 - c.x0, sx); sx = t(b.x1 - c.x1, sx); sz = t(b.z0 - c.z0, sz); sz = t(b.z1 - c.z1, sz); });
    return shift(r, sx || 0, sz || 0);
  }
  // Drops doorway copies that no longer meet a neighbour, then matches them up again.
function rejoin(rooms) { rooms.forEach(o => { o.openings = o.openings.filter(q => !q.id.startsWith('copy-')); }); return shareDoors(rooms); }
  const SERVICE = /bath|powder|laundry|storage|garage|closet|pantry|landing|hall|stair|entry|utility/i;
  const furnishable = r => !SERVICE.test(r.name) && Math.abs(area(r.poly)) > 5;
  function scale(room, k) {
    const r = clone(room), b = bounds([r]); shift(r, -b.x0, -b.z0); r.poly = r.poly.map(p => [p[0] * k, p[1] * k]);
    r.openings.forEach(o => { o.start *= k; o.width *= k; });
    r.items.forEach(i => ['x', 'z', 'w', 'd'].forEach(f => { i[f] *= k; }));
    return shift(r, b.x0, b.z0);
  }

  // ---------- catalog ----------
  function loadCatalog(list) {
    if (!Array.isArray(list)) list = list && list.items;
    if (!Array.isArray(list)) throw new Error('The catalog should be a list of items.');
    const good = list.filter(c => c && c.sku && c.name && TYPES.includes(c.type) && [c.w, c.d, c.h, c.price].every(v => typeof v === 'number' && v > 0));
    if (!good.length) throw new Error('No catalog items had a sku, name, type, price, w, d and h.');
    return good.map(c => ({ ...c, tags: Array.isArray(c.tags) ? c.tags.map(String) : [] }));
  }
  const asItem = (c, p) => ({ id: uid('n'), type: c.type, name: c.name, sku: c.sku, price: c.price, w: c.w, d: c.d, h: c.h, color: c.color || '#b9aea4', x: 1, z: 1, rot: 0, locked: false, ...p });
  // ---------- the showroom ----------
  // Dresses a loaded house with web/showroom.json: wall colours, catalog pieces, pieces the house already has, and fittings.
  // Fittings (lights and screens that belong to the house) sit in room.fittings, outside room.items: never priced, never checked, never moved.
  const LAMPSIZE = { pendant: [.3, .3, 1.78], hood: [.75, .5, 1.66], mirror: [1, .1, 1.95], 'table lamp': [.28, .28, .36], 'bedside lamp': [.24, .24, .32], laptop: [.32, .22, .21] };
  function furnish(house, data, catalog, all) {
    const RAD = Math.PI / 180, bySku = Object.fromEntries(catalog.map(c => [c.sku, c])), at = (p, k, r) => ({ ...p, id: `${r.id}-${k}`, rot: num(p.rot, 0) * RAD });
    const floors = all || !data.floors ? house.floors : data.floors.map(k => house.floors[k]).filter(Boolean);
    floors.forEach(f => f.rooms.forEach(r => {
      const d = (data.rooms || {})[r.name] || {}; r.wall = (data.walls || {})[r.name] || r.wall;
      Object.entries((data.move || {})[r.name] || {}).forEach(([name, p]) => { const i = r.items.find(i => i.name === name); if (i) Object.assign(i, { x: p.x, z: p.z, rot: num(p.rot, 0) * RAD }); });
      (d.catalog || []).forEach(({ sku, ...p }, k) => { if (bySku[sku]) r.items.push(asItem(bySku[sku], at(p, 'c' + k, r))); });
      (d.yours || []).forEach((p, k) => r.items.push({ price: 0, locked: false, ...at(p, 'y' + k, r) }));
      r.fittings = (d.fittings || []).map((p, k) => { const [w, dd, h] = LAMPSIZE[p.kind]; return { w, d: dd, h, power: 1, ...at(p, 'f' + k, r) }; });
      r.fittings.forEach(f => { const t = f.on && r.items.find(i => i.name === f.on); if (t) Object.assign(f, { x: t.x, z: t.z, rot: t.rot, lift: t.h }); delete f.on; }); // a laptop stands on the table it names
    }));
    return lightUp({ ...house, floors });
  }
  // No room is left without a lamp: one with none gets a small ceiling light. A TV or a laptop alone doesn't count, its glow is too little to see a room by.
  // `added`: the house is someone's scan, so the light is ours and is marked as such.
  function lightUp(house, added) {
    roomsOf(house).forEach(r => {
      r.fittings = r.fittings || []; if (r.fittings.some(f => f.kind !== 'laptop') || r.items.some(i => i.type === 'lamp')) return;
      const [x, z] = middleOf(r.poly), [w, d, h] = LAMPSIZE.pendant; r.fittings.push({ id: r.id + '-light', kind: 'pendant', name: 'Ceiling light', x, z, rot: 0, w, d, h, power: Math.abs(area(r.poly)) < 8 ? .8 : 1, ...(added ? { added: true } : {}) });
    });
    return house;
  }
  // The middle of a room's box, or, where that is outside the room or hard by a wall (an L-shape), the spot furthest from every wall.
  function middleOf(poly) {
    const b = bounds([{ poly }]), es = edges(poly), far = p => (inside(p, poly) ? Math.min(...es.map(e => segDist(p, e.a, e.b))) : -1), mid = [(b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2]; if (far(mid) > .4) return mid;
    let best = mid, d = far(mid); for (let i = 1; i < 24; i++) for (let k = 1; k < 24; k++) { const p = [b.x0 + (b.x1 - b.x0) * i / 24, b.z0 + (b.z1 - b.z0) * k / 24], v = far(p); if (v > d + 1e-6) { d = v; best = p; } } return best;
  }

  // ---------- opening a scan in the showroom ----------
  // A scan file is untrusted. readScan() gives { house, notes } or { refused: { kind, head, body } }, in the words the page shows.
  const MOST = { bytes: 20e6, rooms: 40, pieces: 600, corners: 200, across: 100 }, BACK = `It needs walls from the ${NAME} scanner or Apple RoomPlan.`;
  const refusal = (kind, n) => ({ kind, ...{
    not: { head: "That file isn't a room scan.", body: BACK },
    empty: { head: 'This scan has no rooms yet.', body: 'Finish at least one room in the scanner, then open it again.' },
    heavy: { head: `That file is ${Math.round(n / 1e6)} MB.`, body: 'A scan is a few MB at most. Is it the right file?' },
    unread: { head: "That file couldn't be read.", body: 'Try it again, or use the sample scan.' },
    big: { head: 'This scan is too big to draw.', body: `This page takes up to ${MOST.rooms} rooms and ${MOST.pieces} pieces, within ${MOST.across} metres.` },
    draw: { head: "This browser couldn't draw that scan.", body: 'Try it again, or use the sample scan.' },
  }[kind] });
  const houseTitle = h => (/^sample (house|scan)$/i.test(h.name) ? 'Sample scan' : /^(my house)?$/i.test(String(h.name || '').trim()) ? 'Your house' : h.name);
  function readScan(text) {
    const no = kind => ({ refused: refusal(kind) }), size = v => (Array.isArray(v) ? v.length : 0); let d; try { d = JSON.parse(text); } catch { return no('not'); }
    if (!d || typeof d !== 'object') return no('not');
    const many = d.floors && !d.walls ? (Array.isArray(d.floors) ? d.floors.flatMap(f => (f && Array.isArray(f.rooms) ? f.rooms : [])) : null) : Array.isArray(d.rooms) ? d.rooms : [d];
    if (!many) return no('not'); if (!many.length) return no('empty');
    if (many.length > MOST.rooms || size(d.floors) > 12 || many.some(r => r && ['walls', 'poly', 'doors', 'windows', 'openings'].some(k => size(r[k]) > MOST.corners)) || many.reduce((s, r) => s + size(r && r.items) + size(r && r.objects), 0) > MOST.pieces) return no('big');
    let house; try { house = load(d); } catch { return no('not'); }
    const left = house.left || []; house.floors = house.floors.filter(f => f.rooms.length); const rooms = roomsOf(house); if (!rooms.length) return no('not');
    const b = bounds(rooms); if (b.x1 - b.x0 > MOST.across || b.z1 - b.z0 > MOST.across) return no('big');
    rooms.forEach(r => { const q = bounds([r]); r.items = r.items.filter(i => i.x > q.x0 - 1 && i.x < q.x1 + 1 && i.z > q.z0 - 1 && i.z < q.z1 + 1); }); // a box metres outside its room is a scanner's slip, and would push the camera away
    house.name = houseTitle(house); delete house.left; delete house.skipped;
    const things = rooms.flatMap(r => r.items), notes = [], ours = house.name === 'Sample scan';
    if (left.length) notes.push(`Opened ${rooms.length} of ${rooms.length + left.length} rooms. '${left[0]}'${left.length > 1 ? ` and ${left.length - 1} other${left.length > 2 ? 's' : ''}` : ''} had no closed outline.`);
    if (!things.length) notes.push('This scan has no furniture. Ask for a change and a room gets furnished from the sample catalog.');
    else if (!things.some(i => i.type === 'lamp')) notes.push(`${ours ? 'This' : 'Your'} scan has no lamps, so ${rooms.length > 1 ? 'each room has' : 'the room has'} a ceiling light.`);
    return { house: lightUp(house, true), notes };
  }
  // When each part of the build starts and how long it takes, in ms (docs/design/06-generate.md, section 3). floors, rooms and
  // the pieces on the fullest floor in; every stagger is capped, so nothing passes 9 seconds. `slow`: the staged phone scan, one room at a time.
  function buildTimes(F, R, P, { furnished = true, slow = 0 } = {}) {
    const step = Math.min(150, 600 / Math.max(1, F - 1)), stackMs = F > 1 ? 700 + (F - 1) * step : 0, line = slow || 300, linesMs = slow ? slow * R : Math.min(1400, 300 + (R - 1) * 90), wallsMs = 500 + (F - 1) * step;
    const thingsMs = furnished ? Math.min(1600, 360 + P * 60) : 0, lampGap = R > 1 ? Math.min(90, 1200 / (R - 1)) : 0, t = { swap: 300, stack: 500 };
    t.lines = t.stack + Math.max(0, stackMs - 200); t.walls = t.lines + linesMs + 200; t.things = t.walls + wallsMs + (furnished ? 100 : 0); t.dark = t.things + thingsMs; t.lights = t.dark + 400; t.end = t.lights + 600 + (R - 1) * lampGap;
    return { ...t, step, stackMs, line, lineGap: R > 1 ? (linesMs - line) / (R - 1) : 0, linesMs, wallsMs, thingsMs, lampGap };
  }
  // A room a request names that this house doesn't have ("the games room"), or null. Only asked when it names none the house has.
  const PLACES = ['games room', 'game room', 'living room', 'dining room', 'family room', 'guest room', 'powder room', 'laundry room', 'laundry', 'kitchen', 'study', 'office', 'nursery', 'playroom', 'bedroom', 'bathroom', 'basement', 'attic', 'garage', 'landing', 'hallway', 'hall', 'library', 'gym'];
  function absentRoom(house, text) {
    const t = String(text).toLowerCase(), have = [...roomsOf(house), ...house.floors].map(o => o.name.toLowerCase()).join('|');
    return PLACES.find(p => new RegExp(/room$/.test(p) ? `\\b${p}\\b` : `\\b(?:the|my|our)\\s+(?:\\w+\\s+)?${p}\\b(?! (?:chair|table|lamp|sofa|desk|rug|shel|cabinet))`).test(t) && !have.includes(p)) || null;
  }
  // The room a request is for when nobody names one: the living room, else the largest a makeover can take on. With one floor in
  // view it is a room of that floor, unless that floor has none. Null: this house has no such room.
  function defaultRoom(house, floor = null) {
    const of = rs => { const l = rs.filter(furnishable); return l.find(r => /living/i.test(r.name)) || l.sort((a, b) => Math.abs(area(b.poly)) - Math.abs(area(a.poly)))[0] || null; };
    return (floor && of(floor.rooms)) || of(roomsOf(house));
  }
  // The room a request talks about: the first room name in the sentence that a makeover can take on, else the one above.
  function roomInText(house, text) {
    const t = ' ' + String(text).toLowerCase().replace(/[’']/g, '') + ' ', rooms = roomsOf(house).filter(furnishable); let best = null;
    rooms.forEach(r => { const n = r.name.toLowerCase().replace(/[’']/g, ''); [n, ...(/kid/.test(n) ? ['kid'] : /^main bed/.test(n) ? ['bedroom'] : [])].forEach(k => { const at = t.search(new RegExp('\\b' + k.replace(/[^a-z0-9 ]/g, '.'))); if (at >= 0 && (!best || at < best.at)) best = { at, r }; }); });
    return best ? best.r : defaultRoom(house);
  }
  // What a request is about, so the page can say so before it is sent: { room } a makeover can take on, `named` when the
  // sentence said which, and `skipped`: a room it named that makeovers leave alone, when it named no other.
  function requestRoom(house, text) {
    const plain = s => String(s).toLowerCase().replace(/[’']/g, ''), t = plain(text), has = k => new RegExp('\\b' + k.replace(/[^a-z0-9 ]/g, '.')).test(t);
    const keys = r => { const n = plain(r.name); return [n, ...(/kid/.test(n) ? ['kid'] : /^main bed/.test(n) ? ['bedroom'] : /bath/.test(n) ? ['bathroom'] : /powder/.test(n) ? ['powder'] : /hall|entry/.test(n) ? ['hall', 'entry'] : [])]; };
    const all = roomsOf(house), named = all.some(r => furnishable(r) && keys(r).some(has)), skipped = named ? null : all.find(r => !furnishable(r) && has(plain(r.name))) || all.find(r => !furnishable(r) && keys(r).some(has)) || null;
    const absent = named || skipped ? null : absentRoom(house, text); return { room: skipped || absent ? null : roomInText(house, text), named, skipped, ...(absent ? { absent } : {}) };
  }
  // Every room the words name, in the order they name them: `can` a makeover takes on, `skip` it leaves alone. A short key counts
  // too ("bedroom" for the main bedroom, "kids" for the kids' room). Two names on one stretch of words are one mention: the longer
  // name wins, then the room in view (`here`), then one a makeover takes on.
  function mentions(house, text, here = null) {
    const plain = s => String(s).toLowerCase().replace(/[’']/g, ''), t = plain(text), safe = k => k.replace(/[^a-z0-9 ]/g, '.'), hit = [];
    roomsOf(house).forEach(r => {
      const n = plain(r.name).trim(), keys = [n === 'study' ? '(?<!\\bto )study(?!ing)' : safe(n), ...(/^kids?\b/.test(n) ? ['kids?(?! (?:friendly|proof|safe))(?: (?:bed)?room)?(?![a-z])'] : /^main bed/.test(n) ? ['bedroom'] : /bath/.test(n) ? ['bathroom'] : /powder/.test(n) ? ['powder(?: room)?'] : /hall|entry/.test(n) ? ['hall(?:way)?', 'entry'] : [])];
      keys.filter(Boolean).forEach(k => { for (const m of t.matchAll(new RegExp('(?<![a-z0-9])' + k, 'g'))) hit.push({ r, at: m.index, end: m.index + m[0].length }); });
    });
    const rank = h => (h.r === here || h.r.id === (here && here.id) ? 0 : furnishable(h.r) ? 1 : 2), kept = [];
    hit.sort((a, b) => (b.end - b.at) - (a.end - a.at) || rank(a) - rank(b) || a.at - b.at).forEach(h => { if (!kept.some(k => h.at < k.end && k.at < h.end)) kept.push(h); });
    const rooms = [...new Set(kept.sort((a, b) => a.at - b.at).map(h => h.r))]; return { can: rooms.filter(furnishable), skip: rooms.filter(r => !furnishable(r)) };
  }
  // A price limit is in US dollars. A named foreign currency cannot be compared without an exchange rate.
  const LIMIT_WORDS = String.raw`\b(?:under|below|within|less than|up to|at most|max(?:imum)?(?: of)?|no more than|not more than|budget(?: is| of)?|for|spend)(?:\s*:\s*|\s+)(?:about |around )?`;
  const FOREIGN_CODES = 'AED|AFN|ALL|AMD|ANG|AOA|ARS|AUD|AWG|AZN|BAM|BBD|BDT|BGN|BHD|BIF|BMD|BND|BOB|BRL|BSD|BTN|BWP|BYN|BZD|CAD|CDF|CHF|CLP|CNY|COP|CRC|CUC|CUP|CVE|CZK|DJF|DKK|DOP|DZD|EGP|ERN|ETB|EUR|FJD|FKP|GBP|GEL|GHS|GIP|GMD|GNF|GTQ|GYD|HKD|HNL|HRK|HTG|HUF|IDR|ILS|INR|IQD|IRR|ISK|JMD|JOD|JPY|KES|KGS|KHR|KMF|KPW|KRW|KWD|KYD|KZT|LAK|LBP|LKR|LRD|LSL|LYD|MAD|MDL|MGA|MKD|MMK|MNT|MOP|MRU|MUR|MVR|MWK|MXN|MYR|MZN|NAD|NGN|NIO|NOK|NPR|NZD|OMR|PAB|PEN|PGK|PHP|PKR|PLN|PYG|QAR|RON|RSD|RUB|RWF|SAR|SBD|SCR|SDG|SEK|SGD|SHP|SLE|SLL|SOS|SRD|SSP|STN|SVC|SYP|SZL|THB|TJS|TMT|TND|TOP|TRY|TTD|TWD|TZS|UAH|UGX|UYU|UZS|VES|VND|VUV|WST|XAF|XCD|XCG|XDR|XOF|XPF|XSU|YER|ZAR|ZMW|ZWG|ZWL';
  const FOREIGN_BEFORE = String.raw`(?:£|€|¥|₹|\b(?:CA|C|AU|A|NZ|HK|S|MX)\s?\$|\b(?:${FOREIGN_CODES})(?=\s|\$|\d))`;
  const FOREIGN_AFTER = String.raw`(?:[£€¥₹]|(?:${FOREIGN_CODES}|euros?|pounds?|yen|yuan|rupees?|pesos?|francs?|lira|won|riyals?|kron(?:a|or|er)|baht|rand|dirhams?|ringgit|rubles?|roubles?|(?:canadian|australian|new zealand|hong kong|singapore|mexican)(?:\s+dollars?)?)\b)`;
  const FOREIGN_BUDGET = new RegExp(LIMIT_WORDS + String.raw`(?:${FOREIGN_BEFORE}\s*\$?\s*\d|\$?\s*\d[\d,]*(?:\.\d+)?(?:\s?k\b)?\s*${FOREIGN_AFTER})`, 'i');
  const FOREIGN_TRAILING = new RegExp(String.raw`(?:${FOREIGN_BEFORE}\s*\$?\s*\d[\d,]*(?:\.\d+)?(?:\s?k\b)?|\$?\s*\d[\d,]*(?:\.\d+)?(?:\s?k\b)?\s*${FOREIGN_AFTER})\s*(?:budget|max(?:imum)?|to spend)\b`, 'i');
  // Some ISO codes are ordinary English words (for example, “2 top chairs”). In lowercase or title case before another word,
  // treat them as words; an uppercase code or a code at the end of a limit still counts as currency.
  const AMBIGUOUS_MONEY = new Set('ALL TOP TRY MAD GEL PEN CUP MOP BAM BOB RUB SOS ANG RON GIP'.split(' '));
  const foreignBudget = request => {
    const text = String(request).replace(/\b[A-Za-z]{3}\b(?=\s+[A-Za-z])/g, (word) => word !== word.toUpperCase() && AMBIGUOUS_MONEY.has(word.toUpperCase()) ? '___' : word);
    return FOREIGN_BUDGET.test(text) || FOREIGN_TRAILING.test(text);
  };
  // "under $1,500", "under USD 1,500" or "for 500 dollars" caps what this request may buy.
  const CAP = new RegExp(LIMIT_WORDS + String.raw`(?:(US\s?\$|USD|\$)\s*)?(\d[\d,]*(?:\.\d+)?)(\s?k\b)?(?:\s*(USD|(?:US\s*)?dollars?))?(?!\d|\s*(?:cm|mm|m\b|in\b|inch|ft|feet|square\s+(?:feet|foot|ft|met(?:er|re)s?)|%|'|"|people|days|nights|hours|person))`, 'i');
  const CAP_TRAILING = /(?<![A-Za-z0-9])(?:(US\s?\$|USD|\$)\s*)?(\d[\d,]*(?:\.\d+)?)(\s?k\b)?(?:\s*(USD|(?:US\s*)?dollars?))?\s*(?:budget|max(?:imum)?|to spend)\b/i;
  function limitIn(request) {
    if (foreignBudget(request)) return null;
    const m = String(request).match(CAP) || String(request).match(CAP_TRAILING);
    if (!m) return null; const v = parseFloat(m[2].replace(/,/g, '')) * (m[3] ? 1000 : 1);
    return m[1] || m[3] || m[4] || (v >= 50 && !/^for/i.test(m[0])) ? v : null;
  }
  const words = s => String(s).toLowerCase().match(/[a-z]+/g) || [];
  const SYN = { movie: ['cosy', 'dark', 'lounge'], film: ['cosy', 'dark', 'lounge'], tv: ['lounge'], cosy: ['cosy', 'warm'], cozy: ['cosy', 'warm'], warm: ['warm', 'cosy'], work: ['work', 'compact'], office: ['work'], study: ['work'], host: ['social', 'dining'], dinner: ['dining', 'social'], friends: ['social', 'lounge'], small: ['compact'], space: ['compact', 'light'], open: ['compact', 'light'], bright: ['light'], airy: ['light'], light: ['light'], minimal: ['light', 'compact'], modern: ['modern'], scandi: ['light', 'natural'], natural: ['natural'], dark: ['dark'], read: ['cosy', 'reading'], reading: ['cosy', 'reading'], plants: ['natural'] };
  const wants = req => new Set(words(req).flatMap(w => [w, ...(SYN[w] || [])]));
  const match = (c, want) => [...c.tags, ...words(c.name), ...words(c.type)].filter(t => want.has(t)).length;
  function shortlist(catalog, request, budget, room, n = 26) {
    const want = wants(request), span = Math.max(...edges(room.poly).map(e => e.len)), by = {};
    catalog.filter(c => c.price <= budget && c.w < span).sort((a, b) => match(b, want) - match(a, want) || a.price - b.price).forEach(c => (by[c.type] = by[c.type] || []).push(c));
    const out = []; for (let k = 0; out.length < n && k < 12; k++) Object.values(by).forEach(l => l[k] && out.length < n && out.push(l[k]));
    return out;
  }

  // ---------- applying a plan ----------
  const deg = r => ((Math.round(r * 180 / Math.PI) % 360) + 360) % 360;
  function applyPlan(base, plan, catalog, budget) {
    const r = clone(base), fixed = i => i.locked || i.type === 'fixture', why = {}, notes = [];
    const drop = new Set((plan.remove || []).map(String));
    (plan.add || []).forEach(a => a && a.replaces && drop.add(String(a.replaces)));
    r.items = r.items.filter(i => fixed(i) || !drop.has(i.id));
    const moved = [];
    (plan.move || []).forEach(m => {
      const i = r.items.find(x => x.id === String(m && m.id)); if (!i) return notes.push(`Unknown item id "${m && m.id}"`);
      if (fixed(i)) return notes.push(`${i.name} is locked and can't move`);
      i.x = num(+m.x, i.x); i.z = num(+m.z, i.z); i.rot = num(+m.rot, deg(i.rot)) * Math.PI / 180; if (m.why) why[i.id] = String(m.why).slice(0, 160); moved.push(i);
    });
    (plan.add || []).slice(0, 14).forEach(a => {
      const c = catalog.find(x => x.sku === String(a && a.sku)); if (!c) return notes.push(`Unknown sku "${a && a.sku}"`);
      const i = asItem(c, { x: num(+a.x, 1), z: num(+a.z, 1), rot: num(+a.rot, 0) * Math.PI / 180 });
      const old = a.replaces && base.items.find(b => b.id === String(a.replaces) && !fixed(b)); if (old) i.replaces = old.id;
      if (a.why) why[i.id] = String(a.why).slice(0, 160); r.items.push(i); moved.push(i);
    });
    // Nudge only pieces that fail, biggest first.
    moved.sort((a, b) => b.w * b.d - a.w * a.d).forEach(i => {
      if (!itemIssues(r, i).length) return;
      const s = settle(r, i, 1.2); if (s) Object.assign(i, { x: s.x, z: s.z, rot: s.rot });
    });
    const hex = v => /^#[0-9a-f]{6}$/i.test(v);
    if (hex(plan.wall)) r.wall = plan.wall;
    if (['oak', 'walnut', 'ash', 'concrete', 'carpet', 'tile'].includes(plan.floor)) r.floor = plan.floor;
    const issues = notes.map(text => ({ kind: 'plan', text })).concat(check(r, { baseline: base, budget }));
    return { room: r, issues, why, title: String(plan.title || 'Makeover').slice(0, 60), summary: String(plan.summary || '').slice(0, 400) };
  }

  // Plays the list /api/ask returns onto a copy of the room. upTo stops after that step, for showing them one at a time.
  function playChanges(room, changes, upTo = Infinity) {
    const r = clone(room);
    changes.filter(c => c.step <= upTo).forEach(c => {
      if (c.kind === 'wall' || c.kind === 'floor') { r[c.kind] = c.to; return; }
      const k = c.from ? r.items.findIndex(i => i.id === c.from.id) : -1, to = c.to && clone(c.to);
      if (k < 0) { if (to) r.items.push(to); } else if (to) r.items[k] = to; else r.items.splice(k, 1);
    });
    return r;
  }

  // ---------- an answer on the page (docs/design/07-ask.md) ----------
  const FLOORS = ['oak', 'walnut', 'ash', 'concrete', 'carpet', 'tile'], KINDS = ['swap', 'add', 'move', 'turn', 'remove'], priced = i => (i && i.sku ? i.price || 0 : 0);
  // Plays changes onto a copy of the room as it stands on the page, where playChanges() plays them onto the room as it was sent. A
  // lamp or a laptop goes with the piece it stands on, and a piece you owned is remembered by the one that took its place.
  function landChanges(room, changes) {
    const r = clone(room); r.fittings = r.fittings || [];
    changes.forEach(c => {
      if (c.kind === 'wall' || c.kind === 'floor') { r[c.kind] = c.to; return; }
      const k = c.from ? r.items.findIndex(i => i.id === c.from.id) : -1, old = r.items[k], on = old && movable(old) ? group(r, old.id, true).fittings.map(f => f.id) : [];
      if (!c.to) { if (k >= 0) r.items.splice(k, 1); r.fittings = r.fittings.filter(f => !on.includes(f.id)); return; }
      const next = old && c.kind !== 'swap' ? { ...old, x: c.to.x, z: c.to.z, rot: c.to.rot } : clone(c.to);
      if (old && c.kind === 'swap') { const m = old.sku ? old.mine : { item: old, at: null }; delete next.mine; if (next.sku && m) next.mine = { item: clone(m.item), at: !old.sku || m.at === stood(old) ? stood(next) : null }; }
      if (old) { r.items[k] = next; r.fittings = r.fittings.map(f => (on.includes(f.id) ? carry(f, old, next) : f)); } else r.items.push(next);
    });
    return r;
  }
  // What a request cost: what it added to the room's new pieces, so a piece that came and went again counts for nothing, and the rows
  // add up to it. limit: the amount in the sentence, or null.
  const sums = (before, after, request) => ({ before: spend(before), after: spend(after), bought: spend(after) - spend(before), limit: limitIn(request) });
  // An answer from /api/ask is not trusted: a piece comes from the page's own catalog by its sku, ids and numbers are checked, locked
  // pieces and fittings stay out of it, and the room has to pass check() after every step, because every step is drawn. ask.js has already
  // turned down, in words, what does not fit; an answer that still holds one bad step is no answer at all (null), and nothing moves.
  // → { status, reply, changes, refused, total, seconds, room }
  function takeAnswer(room, raw, catalog, request) {
    const str = v => (typeof v === 'string' ? v : ''), text = (v, n) => str(v).replace(/\s+/g, ' ').trim().slice(0, n), up = s => s.slice(0, 1).toUpperCase() + s.slice(1), ok = v => typeof v === 'number' && isFinite(v) && Math.abs(v) < 1e4; if (!raw || !Array.isArray(raw.changes) || typeof raw.reply !== 'string' || raw.changes.length > 60) return null;
    const changes = [], fine = () => !check(now, { baseline: room }).length; let now = clone(room), step = 0;
    for (const c of raw.changes) {
      if (!c || !Number.isInteger(c.step) || c.step < step) return null; if (c.step > step && !fine()) return null; step = c.step; // the step before this one is whole now
      const base = { step, kind: c.kind, id: null, sku: null, reason: text(c.reason, 200), price: 0 }; let ch;
      if (c.kind === 'wall') { if (!/^#[0-9a-f]{6}$/i.test(str(c.to))) return null; ch = { ...base, name: up(text(c.name, 40)) || 'New wall colour', from: now.wall, to: c.to }; }
      else if (c.kind === 'floor') { if (!FLOORS.includes(c.to)) return null; ch = { ...base, name: up(c.to), from: now.floor, to: c.to }; }
      else {
        if (!KINDS.includes(c.kind)) return null; const old = c.kind === 'add' ? null : now.items.find(i => c.from && i.id === c.from.id); if (c.kind !== 'add' && (!old || old.locked || !movable(old))) return null; let to = null;
        if (c.kind !== 'remove') {
          if (!c.to || ![c.to.x, c.to.z, c.to.rot].every(ok)) return null; const at = { x: c.to.x, z: c.to.z, rot: c.to.rot };
          if (c.kind === 'move' || c.kind === 'turn') to = { ...old, ...at };
          else { const p = catalog.find(p => p.sku === c.to.sku), id = str(c.to.id); if (!p || p.type === 'fixture' || !/^[\w-]{1,40}$/.test(id) || now.items.some(i => i.id === id)) return null; to = asItem(p, { ...at, id }); } // an id used twice would let one change hide another
        }
        ch = { ...base, id: (to || old).id, sku: (to && to.sku) || null, name: (to || old).name, price: priced(to) - priced(old), from: clone(old), to: clone(to) };
      }
      changes.push(ch); now = landChanges(now, [ch]);
    }
    if (!fine()) return null; // the last word, before anything moves
    const refused = (Array.isArray(raw.refused) ? raw.refused : []).filter(r => r && text(r.why, 300)).slice(0, 20).map(r => ({ name: up(text(r.name, 60)), why: text(r.why, 300) }));
    return { status: !changes.length ? 'none' : refused.length ? 'partly' : 'done', reply: text(raw.reply, 600), changes, refused, total: sums(room, now, request), seconds: ok(raw.seconds) ? Math.round(raw.seconds) : 0, room: now };
  }
  const sentence = s => s + (/[.!?]$/.test(s) ? '' : '.'), several = (l, and = ' and ') => (l.length > 1 ? l.slice(0, -1).join(', ') + and + l[l.length - 1] : l[0] || '');

  // ---------- the built-in planner: a request without the AI ----------
  // It does what it can work out from the words and nothing else: swap, add or remove a kind of piece named in them, smaller, bigger or
  // cheaper, within an amount. One word it does not know, and it changes nothing and says what it can do. planTries() gives examples it handles.
  const CAN = 'The built-in planner can only swap, add or remove a piece you name, such as a sofa or a rug, choose it smaller, bigger or cheaper, and keep to an amount you give.';
  const NOUNS = [['coffee tables?', 'coffee table'], ['(?:dining|kitchen) tables?', 'dining table'], ['(?:side|bedside|night) ?(?:tables?|stands?)', 'nightstand'], ['arm ?chairs?', 'armchair'], ['tv stands?|media units?|side ?boards?', 'sideboard'], ['book ?shel(?:f|ves)|book ?cases?|shel(?:f|ves|ving)', 'shelf'], ['sofas?|couch(?:es)?|settees?', 'sofa'], ['chairs?', 'chair', 'armchair'], ['tables?', 'dining table', 'coffee table', 'nightstand'], ['desks?', 'desk'], ['beds?', 'bed'], ['(?:floor )?(?:lamps?|lights?)', 'lamp'], ['rugs?', 'rug'], ['tvs?|televisions?|telly', 'tv'], ['plants?|trees?', 'plant']].map(([re, ...types]) => [new RegExp(`(?<![\\w-])(?:${re})(?![\\w-])`, 'g'), types]);
  const SIZES = [['smaller', 'smaller|narrower|more compact'], ['bigger', 'bigger|larger|wider'], ['cheaper', 'cheaper|less expensive'], ['smallest', 'smallest|small|little|compact'], ['biggest', 'biggest|largest|big|large|wide'], ['cheapest', 'cheapest|cheap']].map(([k, re]) => [k, new RegExp(`(?<![\\w-])(?:${re})(?![\\w-])`, 'g')]), than = l => l.some(k => /er$/.test(k)), most = l => l.some(k => /est$/.test(k));
  const VERBS = [['remove', /\b(?:remove|get rid of|take (?:out|away)|throw out)\b/], ['swap', /\b(?:swap|replace|exchange|change|switch)\b/], ['add', /\b(?:add|put|place)\b/], ['get', /\b(?:get|buy|want|need)\b/g]];
  const OURS = /\b(?:the|my|our|your|this|that|these|those|it)\b/, ANY = /\b(?:an?|another|more|some|any)\b/, NEW = /(?<!\b(?:the|my|our|your|this|that|these|those) )\bnew\b/; // a piece that is meant already, any piece, a new one
  const PLAIN = new Set('a an the my our your i im id we us me it its this that these those one ones something some any please can could would you to for with from of in into here and also then out up just old existing current new different other instead room piece spot another more'.split(' ')), COUNT = { two: 2, three: 3, four: 4, both: 2, 2: 2, 3: 3, 4: 4 };
  const foot = i => i.w * i.d, metres = v => v.toFixed(2), across = i => `${metres(i.w)} by ${metres(i.d)} m`, cash = n => '$' + Math.round(n).toLocaleString('en-US'), a_ = n => (/^[aeiou]/i.test(n) ? 'an ' : 'a ') + n;
  // One side of a wish: its kind of piece, its size words, a number, and every word left over. `named`: whole names of pieces in the room, set aside before.
  function readSide(text, named) {
    let t = ` ${text} `; const out = { types: null, size: [], n: 1, many: false, left: [], id: null, noun: '' };
    t = t.replace(/@(\d+)/g, (m, k) => { out.id = named[k].id; out.types = [named[k].type]; out.noun = inWords(named[k].name); return ' '; });
    for (const [k, re] of SIZES) t = t.replace(re, () => { out.size.push(k); return ' '; });
    for (const [re, types] of NOUNS) t = t.replace(re, m => { if (out.types && String(out.types) !== String(types)) out.two = true; out.types = out.types || types; out.noun = out.noun || m.trim(); if (/s$/.test(m) || /shelves$/.test(m)) out.many = true; return ' # '; });
    (t.match(/#|[a-z0-9][a-z0-9-]*/g) || []).forEach((w, k, all) => { if (w === '#' || PLAIN.has(w)) return; if (w === 'all' || w === 'every') { out.many = out.all = true; return; } if (COUNT[w] && (all.indexOf('#') < 0 || k < all.indexOf('#'))) { out.n = COUNT[w]; out.many = true; return; } out.left.push(w); });
    return out;
  }
  // The words as a list of wishes, or null when any of them is beyond it.
  function readWishes(room, request, selected) {
    const text = String(request), limit = limitIn(text) == null ? null : text.match(CAP) || text.match(CAP_TRAILING);
    let t = ` ${(limit ? text.replace(limit[0], ' ') : text).toLowerCase().replace(/[’']/g, '').replace(/[@#]/g, ' x ').replace(/\b(?:id|i would|wed|we would) like\b/g, 'i want').replace(/\b(?:want|need) to\b/g, ' ').replace(/\s+/g, ' ')} `; const named = []; // @ and # are its own marks below
    const safe = k => k.replace(/[^a-z0-9 ]/g, '.'), rn = room.name.toLowerCase().replace(/[’']/g, ''), rooms = [safe(rn), ...(/^kids?\b/.test(rn) ? ['kids? (?:bed)?room'] : /^main bed/.test(rn) ? ['bedroom'] : /living/.test(rn) ? ['living room', 'lounge'] : [])];
    const whole = room.items.filter(movable).map(i => ({ i, n: inWords(i.name).replace(/[’']/g, '').toLowerCase() })).filter(({ n }) => n && !NOUNS.some(([re]) => n.replace(re, '').trim() === '')).sort((a, b) => b.n.length - a.n.length);
    whole.forEach(({ i, n }) => { const it = selected && room.items.find(o => o.id === selected && inWords(o.name) === inWords(i.name)) || i; t = t.replace(new RegExp(`(?<![\\w@-])${n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\w-])`, 'g'), () => { named.push(it); return `@${named.length - 1}`; }); });
    rooms.forEach(k => { t = t.replace(new RegExp(`(?<![\\w-])(?:(?:in|for|from|to|of) )?(?:(?:the|my|our|this) )?${k}(?![\\w-])`, 'g'), m => (/^(?:the|my|our|this) /.test(m) ? ' the ' : ' ')); });
    const out = []; let verb = null;
    for (const line of t.split(/[.!?;]/)) { verb = null; for (const part of line.split(/,| and | then | plus /)) { // a verb is good for its own sentence
      if (!part.trim()) continue; const v = VERBS.find(([, re]) => part.search(re) >= 0), body = (v ? part.replace(v[1], ' ') : part).replace(VERBS[3][1], ' '), again = /\b(?:another|more(?! compact))\b/.test(body), fresh = NEW.test(body);
      if (again && v && v[0] === 'remove') return null; if (v && v[0] === 'add' && /\b(?:put|place)\b/.test(part) && OURS.test(body) && !ANY.test(body) && !most(readSide(body, named).size)) return null; // "put the sofa there" is a move
      const [, a, b] = /^(.*?) (?:for|with|by|to) (.*)$/.exec(body) || [null, body, null], swap = v ? v[0] === 'swap' : verb === 'swap'; if (swap && b == null && /\bswitch\b/.test(part)) return null; // "switch the lamp on"
      const [, head, tail] = / than /.test(body) ? /^(.*?) than (.*)$/.exec(body) : []; const one = readSide(swap ? a : head ?? body, named), two = swap && b != null ? readSide(b.replace(/ than .*/, ''), named) : null;
      const picked = selected && room.items.find(i => i.id === selected && movable(i)), meant = (x, words) => { if (!x.types && picked && /\b(?:it|this|that)\b/.test(words)) { x.types = [picked.type]; x.id = picked.id; x.noun = inWords(picked.name); } };
      if (tail != null) { // "something cheaper than this sofa": only against the piece that would go
        const old = readSide(tail, named); meant(old, tail); if (old.two || old.size.length || !(swap ? two && than(two.size) && !(two.types && two.types !== old.types && String(two.types) !== String(old.types)) : than(one.size) && !again) || !OURS.test(tail) || (v && !['swap', 'get'].includes(v[0])) || (verb && !swap)) return null;
        if (swap) { meant(one, a); if (!old.types || !one.types || !old.types.some(x => one.types.includes(x)) || old.left.length) return null; }
        else { if (!old.types || one.two || (one.types && !one.types.some(x => old.types.includes(x)))) return null; out.push({ kind: 'swap', of: old, to: one }); verb = 'get'; continue; }
      }
      if (one.two || (two && two.two)) return null; const last = out[out.length - 1];
      if (!one.types && !v) { if (last && !two && (one.size.length || one.left.length)) { const to = last.to || last.of; to.size.push(...one.size); to.left.push(...one.left); continue; } if (!one.size.length && !one.left.length && !two) continue; return null; } // "and cheaper" belongs to the wish before it
      meant(one, body); if (!one.types) return null;
      let kind = v ? v[0] : verb; if (!v && kind === 'remove' && (again || fresh || than(one.size))) return null; if (!kind) kind = again || fresh || (than(one.size) && !OURS.test(body)) ? 'new' : null; if (!kind) return null; verb = kind === 'new' ? 'get' : kind;
      if (kind === 'get' && OURS.test(body) && !ANY.test(body) && !than(one.size) && !most(one.size) && !(one.left.length && !one.id)) return null; // "I want the sofa" asks for nothing that is not there
      if (kind === 'get' || kind === 'new') kind = than(one.size) && !again ? 'swap' : 'add';
      if (two && two.types && !two.types.some(x => one.types.includes(x))) return null; out.push({ kind, of: one, to: two });
    } }
    out.forEach((w, k) => { if (w.kind === 'swap' && !w.to && !w.of.size.length) { const n = out.slice(k + 1).find(o => o.kind !== 'swap' || o.to); if (n && n.kind === 'swap') w.to = { ...n.to, left: [...n.to.left], size: [...n.to.size] }; } }); // "the sofa and the rug for something smaller"
    return out.length ? out : null;
  }
  // One request answered in the same shape as takeAnswer().
  function planAnswer(room, request, catalog, selected = null) {
    const cap = limitIn(request), changes = [], refused = [], has = (c, l) => l.every(w => words(c.name).includes(w)); let now = clone(room), step = 0; const spent = () => spend(now) - spend(room);
    const nothing = why => ({ status: 'none', reply: 'Nothing has changed. ' + why, changes: [], refused: refused.filter(r => r.why !== why), total: sums(room, room, request), seconds: 0, room: clone(room) }), no = (name, why) => { if (!refused.some(r => r.why === why)) refused.push({ name: name[0].toUpperCase() + name.slice(1), why }); return false; };
    if (foreignBudget(request)) return nothing('Only US-dollar spending limits are supported. Please give the amount in US dollars.');
    const wishes = readWishes(room, request, selected); if (!wishes) return nothing(CAN);
    for (const w of wishes) { // a word that is in no name it could mean is a word it does not know
      const { of, to } = w, mine = room.items.filter(i => of.types.includes(i.type)), sold = catalog.filter(c => of.types.includes(c.type));
      if (to ? of.left.length && !mine.some(i => has(i, of.left)) : of.left.length && !(w.kind === 'remove' ? mine : sold).some(c => has(c, of.left))) return nothing(CAN); if (to && to.left.length && !sold.some(c => has(c, to.left))) return nothing(CAN); if ((w.kind === 'remove' || to) && of.size.length) return nothing(CAN);
    }
    const put = (kind, from, to, reason) => { const ch = { step: step + 1, kind, id: (to || from).id, sku: (to && to.sku) || null, name: (to || from).name, reason, price: priced(to) - priced(from), from: from ? clone(from) : null, to: to ? clone(to) : null }, r = landChanges(now, [ch]); if (check(r, { baseline: room }).length) return false; step++; changes.push(ch); now = r; return true; };
    // Which pieces of the catalog the words allow, best first, and the true reason for the first of them. `old`: what smaller, bigger and cheaper are measured against
    const tv = (c, k) => (c.type === 'tv' ? k : 1), choose = (list, size, old) => { // a TV's size is its width: a deeper foot is not a bigger TV
      const rule = { smaller: c => c.w <= old.w * tv(c, .97) && c.d <= old.d + .05 && foot(c) < foot(old) * .95, bigger: c => c.w >= old.w * tv(c, 1.03) && c.d >= old.d - .05 && foot(c) > foot(old) * 1.05, cheaper: c => c.price < old.price }, l = list.filter(c => size.every(k => !rule[k] || rule[k](c)));
      const by = size.includes('smallest') ? (a, b) => foot(a) - foot(b) : size.includes('biggest') ? (a, b) => foot(b) - foot(a) : (a, b) => a.price - b.price; return l.sort((a, b) => by(a, b) || a.price - b.price);
    };
    // The reason says what is true of the piece itself. The cheapest, the least or the most floor: only when it is so of every piece of its kind in the catalog.
    const word = t => (t === 'tv' ? 'TV' : t), many = t => word(t).replace(/shelf$/, 'shelve') + 's', kindred = type => catalog.filter(c => c.type === type), plain = c => `It is ${across(c)}, costs ${cash(c.price)} and fits`;
    const why = (c, { size, left }, old, sku) => { const all = kindred(c.type), least = size.includes('smallest'), top = least || size.includes('biggest');
      return sentence(sku ? `The same piece as the first, at ${cash(c.price)}` : size.includes('smaller') || size.includes('bigger') ? `It is ${across(c)}, and the old one is ${across(old)}` : size.includes('cheaper') ? `It costs ${cash(c.price)}, and the old one cost ${cash(old.price)}`
        : top ? (all.every(o => (least ? foot(o) >= foot(c) : foot(o) <= foot(c))) ? `It is ${across(c)}, the ${least ? 'smallest' : 'biggest'} ${word(c.type)} in the catalog by floor area` : plain(c)) : left.length ? `It fits, and its name has the words you used. It costs ${cash(c.price)}` : all.every(o => o.price >= c.price) ? `At ${cash(c.price)} it is the cheapest ${word(c.type)} in the catalog` : plain(c)); };
    const over = (list, which) => { const p = Math.min(...list.map(c => c.price)); return `${kindred(list[0].type).every(o => o.price >= p) ? 'The lowest price' : which} is ${cash(p)}, and ${spent() > 0 ? `${cash(Math.max(0, cap - spent()))} of the ${cash(cap)} you gave is left` : `you gave ${cash(cap)}`}.`; }, here = room.name.toLowerCase();
    for (const { kind, of, to } of wishes) {
      const want = to || of, size = [...new Set(want.size)], mine = (l = now.items) => l.filter(i => movable(i) && of.types.includes(i.type)), pool = mine().filter(i => !of.left.length || !(to || kind === 'remove') || has(i, of.left)), kindOf = of.types.find(t => pool.some(i => i.type === t)), noun = of.noun.startsWith('table') ? 'table' : word(kindOf || of.types[0]);
      if (kind !== 'add') {
        let hit = of.id && pool.some(i => i.id === of.id) ? pool.filter(i => i.id === of.id) : pool.filter(i => i.type === kindOf).sort((a, b) => (b.id === selected) - (a.id === selected) || a.locked - b.locked); if (!hit.length) { no(noun, `There is no ${noun} in the ${here}.`); continue; }
        if (of.id && of.many === false) hit = hit.slice(0, 1); else if (!of.all && of.n > 1) hit = hit.slice(0, of.n); else if (!of.many) hit = hit.slice(0, 1);
        let sku = null;
        for (const it of hit) {
          const name = inWords(it.name); if (it.locked) { no(it.name, `The ${name} is locked, so it stays.`); continue; }
          if (kind === 'remove') { put('remove', it, null, 'Taken out, as you asked.') || no(it.name, `The ${name} cannot be taken out here.`); continue; }
          if (size.includes('cheaper') && !it.sku && cap == null) { no(it.name, `The ${name} is your own and has no price here, so nothing can be called cheaper.`); continue; }
          const all = fits(now, it.id, catalog).list.filter(c => has(c, want.left)), ask = it.sku ? size : size.filter(k => k !== 'cheaper'), l = choose(all, ask, it), afford = l.filter(c => cap == null || spent() - priced(it) + c.price <= cap && c.price <= cap), pick = (sku ? afford.filter(c => c.sku === sku) : afford).find(c => put('swap', it, c, why(c, { size: ask, left: want.left }, it, sku)));
          if (pick) { sku = pick.sku; continue; }
          no(it.name, l.length && !afford.length ? over(l, 'The lowest price among those that fit') : sku ? `The ${inWords(catalog.find(c => c.sku === sku).name)} does not fit in place of this one too.` : !all.length ? `No other ${word(it.type)} in the catalog fits in its place.` : `No ${word(it.type)} in the catalog is ${several(size.filter(k => /er$/.test(k))) || 'right'} and fits in its place.`);
        }
        continue;
      }
      if (noun === 'table' && !of.id && !of.left.length) { no(noun, 'Say which kind of table: a coffee table, a dining table or a side table.'); continue; }
      const type = of.types[0], old = mine().filter(i => i.type === type).sort((a, b) => foot(b) - foot(a))[0], src = of.id && room.items.find(i => i.id === of.id), rel = size.filter(k => /er$/.test(k)); let sku = null;
      if (rel.length && !old) { no(noun, `There is no ${word(type)} in the ${here} to compare with.`); continue; }
      const all = choose(catalog.filter(c => c.type === type && has(c, of.left) && (!src || !src.sku || c.sku === src.sku)), size, old);
      for (let n = 0; n < of.n; n++) {
        const from = all.filter(c => !sku || c.sku === sku), ok = from.filter(c => cap == null || spent() + c.price <= cap), spot = finder(room, now, kindred(type));
        const got = ok.find(c => { const at = spot(asItem(c), true); return at && put('add', null, at, why(c, { size, left: of.left }, old, sku)); }); if (got) { sku = got.sku; continue; }
        const a = sku ? `another ${inWords(from[0].name)}` : a_(word(type)); // "no free spot for a sofa" only when every sofa was tried
        no(noun, !from.length ? `No ${word(type)} in the catalog is ${several(rel) || 'like that'}.` : !ok.length ? over(from, sku ? 'One more' : 'The lowest price among those') : sku || ok.length === kindred(type).length ? `There is no free spot for ${a} in the ${here}.` : `None of the ${many(type)} ${ok.length < from.length ? 'within the amount' : 'you describe'} has a free spot in the ${here}.`); break;
      }
    }
    if (!changes.length) return nothing(refused.length ? refused[0].why : CAN);
    const like = c => c.kind + (c.from || c.to).type + c.sku, sets = [...new Set(changes.map(like))].map(k => changes.filter(c => like(c) === k)), all = l => `${l.length} ${many((l[0].from || l[0].to).type)}`;
    const said = sets.map(l => { const [c] = l, one = l.length === 1; return c.kind === 'swap' ? `swapped ${one ? 'the ' + inWords(c.from.name) : all(l)} for the ${inWords(c.name)}` : c.kind === 'add' ? `added ${one ? a_(inWords(c.name)) : all(l)}` : `took out ${one ? 'the ' + inWords(c.name) : all(l)}`; });
    return { status: refused.length ? 'partly' : 'done', reply: sentence((t => t[0].toUpperCase() + t.slice(1))(several(said))) + (refused.length ? ' The rest could not be done.' : ''), changes, refused, total: sums(room, now, request), seconds: 0, room: now };
  }
  // Up to three requests the planner really carries out in this room, each tried before it is offered. `where`: say which room, for a
  // request made from outside it. `selected`: about that piece.
  function planTries(room, catalog, { where = false, selected = null } = {}) {
    const mine = room.items.filter(i => movable(i) && !i.locked), pick = mine.find(i => i.id === selected), has = t => mine.some(i => i.type === t), low = room.name.toLowerCase(), the = `the ${where ? low + ' ' : ''}`, in_ = where ? ` in the ${low}` : '', out = [], used = new Set();
    const swaps = (ts, k) => ts.filter(has).map(t => [`Swap ${the}${t === 'tv' ? 'TV' : t} for something ${k}`, t]), n = pick && inWords(pick.name);
    const sets = pick ? [`Swap the ${n} for something smaller`, `Swap the ${n} for something bigger`, `Swap the ${n} for something cheaper`, `Swap the ${n} for another`, `Remove the ${n}`].map(q => [[q]]) : selected ? [] : [swaps(['sofa', 'dining table', 'desk', 'bed'], 'smaller'), [[`Add a lamp${in_}, under $100`]], swaps(['coffee table', 'bed', 'armchair', 'dining table', 'desk', 'shelf'], 'bigger'), [[`Add a plant${in_}`]], [[`Add a rug${in_}`]], has('rug') ? [[`Remove ${the}rug`]] : []];
    for (const set of sets) { if (out.length === 3) break; const hit = set.find(([q, t]) => !used.has(t) && planAnswer(room, q, catalog, selected).status === 'done'); if (hit) { out.push(hit[0]); if (hit[1]) used.add(hit[1]); } } return out;
  }

  // ---------- basic planner, used when Claude can't be reached ----------
  // Where a piece goes in the room as it stands (r), by simple rules of thumb: a function from a piece to that piece in its spot, or null.
  // `apart` also keeps it from another of its kind, and a rug off every other rug, for a piece that is added to a room that stays as it is. It
  // tries the spots of every piece in `family`, so that a smaller one is not turned down where a bigger one stands, and then every 5 cm.
  function finder(base, r, family = []) {
    const es = edges(r.poly), xs = r.poly.map(p => p[0]), zs = r.poly.map(p => p[1]), get = t => r.items.find(i => i.type === t);
    const wallGap = i => { const b = [i.x - Math.sin(i.rot) * i.d / 2, i.z - Math.cos(i.rot) * i.d / 2]; return Math.min(...es.map(e => segDist(b, e.a, e.b))); };
    const gap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z), faces = (a, b) => { const l = gap(a, b) || 1; return ((b.x - a.x) * Math.sin(a.rot) + (b.z - a.z) * Math.cos(a.rot)) / l; };
    const ahead = (a, d) => ({ x: a.x + Math.sin(a.rot) * d, z: a.z + Math.cos(a.rot) * d });
    const wins = r.openings.filter(o => o.type === 'window').map(o => { const s = openingEnds(r, o); return { x: (s.a[0] + s.b[0]) / 2, z: (s.a[1] + s.b[1]) / 2 }; });
    const winNear = i => (wins.length ? Math.min(...wins.map(w => gap(i, w))) : 3);
    const cost = i => {
      const tv = get('tv'), sofa = get('sofa'), stand = get('sideboard'), table = get('dining table') || get('desk'), bed = get('bed'), was = base.items.find(b => b.id === i.id), stay = was ? .15 * gap(i, was) : 0;
      switch (i.type) {
        case 'tv': return stand ? gap(i, stand) * 5 + (faces(i, ahead(stand, 1)) < .9 ? 5 : 0) : wallGap(i) * 8 + (winNear(i) < 1.2 ? 2 : 0) + stay;
        case 'sideboard': return wallGap(i) * 8 + (winNear(i) < 1.2 ? 2 : 0) + (tv ? gap(i, tv) * 5 : 0) + stay;
        case 'sofa': { const t = tv || stand; return t ? (1 - faces(i, t)) * 12 + (1 - faces(t, i)) * 8 + Math.abs(gap(i, t) - 2.7) * 1.5 : wallGap(i) * 6 + stay; }
        case 'coffee table': return sofa ? gap(i, ahead(sofa, sofa.d / 2 + .4 + i.d / 2)) * 5 + Math.abs(Math.sin(i.rot - sofa.rot)) * 3 : stay;
        case 'rug': return sofa ? gap(i, ahead(sofa, sofa.d / 2 + .35)) * 4 + Math.abs(Math.sin(i.rot - sofa.rot)) * 3 : bed ? gap(i, ahead(bed, .5)) * 3 : gap(i, { x: (Math.min(...xs) + Math.max(...xs)) / 2, z: (Math.min(...zs) + Math.max(...zs)) / 2 });
        case 'armchair': { const c = get('coffee table') || sofa; return c ? Math.abs(gap(i, c) - 1.2) * 2 + (1 - faces(i, c)) * 3 : stay; }
        case 'chair': return table ? Math.abs(rectDist([i.x, i.z], table) - i.d / 2 + .1) * 4 + (1 - faces(i, table)) * 3 : wallGap(i) * 2 + stay;
        case 'lamp': return (sofa ? rectDist([i.x, i.z], sofa) * 2 : 0) + wallGap(i);
        case 'desk': return wallGap(i) * 8 + winNear(i) * .6 + stay;
        case 'nightstand': return bed ? rectDist([i.x, i.z], bed) * 4 + wallGap(i) * 3 : wallGap(i) * 3 + stay;
        case 'plant': return winNear(i) + wallGap(i);
        case 'bed': return wallGap(i) * 8 + (winNear(i) < 1 ? 1 : 0) + stay;
        default: return wallGap(i) * 8 + stay;
      }
    };
    return (p, apart) => {
      const cand = [], xsz = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)], kin = apart && ['lamp', 'plant', 'armchair', 'rug'].includes(p.type) ? r.items.filter(i => i.type === p.type) : [], tv = get('tv'), from = get('sofa'), view = apart && tv && from && !['rug', 'coffee table', 'sofa', 'tv', 'sideboard'].includes(p.type);
      const far = c => (kin.length ? Math.max(0, 1.5 - Math.min(...kin.map(k => gap(k, c)))) * 6 : 0) + (view && segDist([c.x, c.z], [from.x, from.z], [tv.x, tv.z]) < .9 ? 9 : 0), add = c => cand.push([cost(c) + far(c), c]); // nor between the sofa and the TV
      const whole = c => { r.items.push(c); const bad = check(r, { baseline: base }).some(s => s.kind === 'path' || (apart && s.kind !== 'budget')); r.items.pop(); return !bad; }, clear = c => !(apart && p.type === 'rug' && r.items.some(o => o.type === 'rug' && depth(c, o) > 0)) && !itemIssues(r, c).length;
      const grid = (s, add) => { for (let q = 0; q < 4; q++) for (let x = xsz[0]; x <= xsz[1]; x += s) for (let z = xsz[2]; z <= xsz[3]; z += s) add({ ...p, x, z, rot: q * Math.PI / 2 }); }; grid(.15, add);
      const sizes = apart ? [p, ...family.filter(c => c.w !== p.w || c.d !== p.d)] : [p]; es.forEach(e => sizes.forEach(({ w, d }) => { for (let t = w / 2; t <= e.len - w / 2; t += .1) add({ ...p, x: e.a[0] + e.u[0] * t + e.n[0] * (d / 2 + .02), z: e.a[1] + e.u[1] * t + e.n[1] * (d / 2 + .02), rot: Math.atan2(e.n[0], e.n[1]) }); }));
      const first = () => { cand.sort((a, b) => a[0] - b[0]); let tries = 0; return cand.find(([, c]) => clear(c) && (tries++ > 40 && !apart ? true : whole(c))); }; let ok = first();
      if (!ok && apart) { cand.length = 0; grid(.05, c => { if (corners(c).every(q => inside(q, r.poly, TOL)) && clear(c)) add(c); }); ok = first(); } return ok ? ok[1] : null;
    };
  }

  function basicPlan(base, request, budget, catalog, bold) {
    const want = wants(request); if (bold) want.add('modern');
    const r = clone(base), why = {}, fixed = i => i.locked || i.type === 'fixture';
    // catalog pieces already in the room stay, and check() counts them. When they alone are over the budget, the answer is to add nothing.
    const had = spend(base); if (had > budget) return { room: r, issues: [], why, kept: true, title: 'Nothing added', summary: `The catalog pieces already in this room cost $${had}, more than your $${budget} budget. They stay, and nothing was added. Raise the budget to add something.` };
    let left = budget - had; const loose = r.items.filter(i => !fixed(i)); r.items = r.items.filter(fixed);
    const rank = ['bed', 'tv', 'sideboard', 'shelf', 'sofa', 'desk', 'dining table', 'rug', 'coffee table', 'armchair', 'nightstand', 'chair', 'lamp', 'plant'];
    const pick = (type, cap, old) => catalog.filter(c => c.type === type && c.price <= Math.min(left, cap) && (!old || c.w <= old.w * 1.3)).sort((a, b) => match(b, want) - match(a, want) || (bold ? b.price - a.price : a.price - b.price))[0];
    let pieces = loose.map(i => ({ ...i }));
    [['sofa', .55], ['rug', .25], ['lamp', .2], ['coffee table', .25], ['armchair', .4], ['desk', .4], ['plant', .1]].forEach(([type, share]) => {
      const old = pieces.find(i => i.type === type && !i.sku), extra = ['rug', 'lamp', 'plant'].includes(type);
      if (!old && (!extra || (pieces.some(i => i.type === type) && !(type !== 'rug' && want.has(type === 'lamp' ? 'light' : type))))) return; // one rug is enough, and another lamp or plant only for someone who asks
      const c = pick(type, budget * share + 1, old); if (!c || (old && !match(c, want))) return;
      const n = asItem(c); if (old) { n.replaces = old.id; pieces = pieces.filter(i => i !== old); }
      left -= c.price; pieces.push(n); why[n.id] = old ? `Replaces the ${old.name.toLowerCase()} and suits the request` : `Adds a ${type} within budget`;
    });
    const spot = finder(base, r); pieces.sort((a, b) => rank.indexOf(a.type) - rank.indexOf(b.type)).forEach(p => { const at = spot(p); if (at) r.items.push(at); });
    r.wall = want.has('dark') ? (bold ? '#4a3a45' : '#8b6f74') : want.has('light') ? '#f3f0ea' : bold ? '#c98f74' : '#e4d3c3';
    r.floor = want.has('dark') ? 'walnut' : want.has('light') ? 'ash' : 'oak';
    return { room: r, issues: check(r, { baseline: base, budget }), why, title: bold ? 'Bolder version' : 'Simple version', summary: 'Made by the built-in basic planner, using simple placement rules. It may miss what you asked for.' };
  }

  // ---------- arranging: one piece moved, turned or swapped ----------
  // Pure: a room and a wish go in, a changed copy or a reason comes out. The page draws the answer and decides nothing itself.
  // A TV stands on the sideboard it shares a spot with, and a lamp or a laptop on a table: they travel as one group.
  const movable = i => !!i && !i.kind && i.type !== 'fixture', turnBy = (r, a) => { const v = (r + a) % (2 * Math.PI); return v > Math.PI + 1e-9 ? v - 2 * Math.PI : v <= -Math.PI + 1e-9 ? v + 2 * Math.PI : v; };
  function group(room, id, alone) { // { base, items (base first), fittings }. `alone`: a TV without its stand, for a swap
    const it = room.items.find(i => i.id === id); if (!it) return null; const near = (a, b) => Math.hypot(a.x - b.x, a.z - b.z) < .3;
    const base = (!alone && it.type === 'tv' && room.items.find(o => o.type === 'sideboard' && near(o, it))) || it;
    return { base, items: [base, ...(base.type === 'sideboard' ? room.items.filter(t => t.type === 'tv' && near(t, base)) : [])],
      fittings: movable(base) ? (room.fittings || []).filter(f => f.lift > 0 && Math.abs(f.lift - base.h) < .08 && rectDist([f.x, f.z], base) < .02) : [] };
  }
  function carry(p, from, to) { // where something standing on `from` is once `from` has become `to`
    let [u, v] = spin(p.x - from.x, p.z - from.z, -from.rot); const lift = p.lift != null ? { lift: p.lift + to.h - from.h } : {};
    if (to.w !== from.w || to.d !== from.d) { const a = Math.max(0, (to.w - p.w) / 2), b = Math.max(0, (to.d - p.d) / 2); u = clamp(u, -a, a); v = clamp(v, -b, b); }
    const [x, z] = to.rot === from.rot && to.w === from.w && to.d === from.d ? [p.x - from.x, p.z - from.z] : spin(u, v, to.rot); return { ...p, x: to.x + x, z: to.z + z, rot: to.rot === from.rot ? p.rot : turnBy(p.rot, to.rot - from.rot), ...lift };
  }
  // The first thing wrong with the whole group once its base stands at `to`, or null. A room may hold pieces that overlap already: such a piece
  // can go anywhere it is no deeper in the other than it was.
  function fitter(room, g) {
    const ids = new Set(g.items.map(i => i.id)), others = room.items.filter(o => !ids.has(o.id));
    return to => { const next = { ...g.base, ...to }; for (const i of g.items) { const s = newIssues(room, i === g.base ? next : carry(i, g.base, next), others, i)[0]; if (s) return s; } return null; };
  }
  const tangled = (room, g) => { const ids = new Set(g.items.map(i => i.id)), others = room.items.filter(o => !ids.has(o.id)); return g.items.some(i => itemIssues(room, i, others).some(s => s.kind === 'overlap')); }; // its group overlaps something already
  function place(room, g, to) { // a copy of the room with the group's base at `to`; `to` may be a whole other item (a swap)
    const r = clone(room), next = { ...(to.id && to.id !== g.base.id ? {} : g.base), ...to }, on = (list, l) => list.map(p => (l.some(q => q.id === p.id) ? carry(p, g.base, next) : p));
    r.items = on(r.items, g.items.slice(1)).map(i => (i.id === g.base.id ? clone(next) : i)); r.fittings = on(r.fittings || [], g.fittings); return r;
  }
  const verdict = (room, r) => ({ room: r, why: check(r, { baseline: room })[0] || null }); // check() has the last word on every landing, turn and swap
  // A side within 0.10 m of a wall it is parallel to (5 degrees) goes to 0.02 m from it.
  function toWall(room, i) {
    let { x, z } = i; const c = Math.cos(i.rot), s = Math.sin(i.rot);
    edges(room.poly).forEach(e => {
      const q = (i.rot - Math.atan2(e.n[0], e.n[1])) / (Math.PI / 2); if (Math.abs(q - Math.round(q)) > 5 / 90) return;
      const half = Math.abs(e.n[0] * c - e.n[1] * s) * i.w / 2 + Math.abs(e.n[0] * s + e.n[1] * c) * i.d / 2, t = (x - e.a[0]) * e.u[0] + (z - e.a[1]) * e.u[1], gap = (x - e.a[0]) * e.n[0] + (z - e.a[1]) * e.n[1] - half;
      if (t > 0 && t < e.len && Math.abs(gap) <= .1) { x += e.n[0] * (.02 - gap); z += e.n[1] * (.02 - gap); }
    });
    return { x, z };
  }
  // Where a held piece goes when the hand asks for `asked` and it was last at `last`: there, or as far as it gets, sliding
  // along what stops it. It walks there in short steps, so a quick hand still brings it right up to the wall.
  // { x, z, why, asked, back }: `why` is the first issue at the asked spot, given only while that is more than 0.10 m away. For a rug stopped by
  // a rug, and for a piece that overlaps something already, it is given at any distance, and `back` says: let go now, it returns to its place.
  function slide(room, id, asked, last) {
    const g = group(room, id), no = fitter(room, g), rot = last.rot != null ? last.rot : g.base.rot, want = { ...g.base, rot, x: asked.x, z: asked.z }, aim = { ...want, ...toWall(room, want) };
    for (const p of [aim, want]) if (!no(p)) return { x: p.x, z: p.z, rot, why: null, asked: p };
    let x = last.x, z = last.z; const n = clamp(Math.ceil(Math.hypot(aim.x - x, aim.z - z) / .04), 1, 40), x0 = x, z0 = z;
    for (let k = 1; k <= n; k++) { const a = x0 + (aim.x - x0) * k / n, b = z0 + (aim.z - z0) * k / n, p = [[a, b], [a, z], [x, b]].find(([x, z]) => !no({ x, z, rot })); if (p) [x, z] = p; }
    const why = no(aim), rug = i => i.type === 'rug', on = o => rug(g.base) && rug(o), other = why && room.items.find(o => o.id === why.other), stuck = (other && on(other)) || tangled(room, g), given = stuck || Math.hypot(aim.x - x, aim.z - z) > .1;
    return { x, z, rot, why: given ? why : null, asked: aim, back: given && (stuck || room.items.some(o => o.id !== id && on(o) && depth({ ...g.base, x, z, rot }, o) > depth(g.base, o) + 1e-6)) };
  }
  const land = (room, id, to) => { const g = group(room, id); return verdict(room, place(room, g, { x: to.x, z: to.z, rot: to.rot != null ? to.rot : g.base.rot })); };
  function near(room, g, it, max) { // the pose asked for, or the nearest one at the same angle that fits
    const no = fitter(room, g), flat = s => (s && Math.abs(s.rot - it.rot) < 1e-6 ? s : null); if (!no(it)) return it; if (tangled(room, g)) return flat(settle(room, it, max, c => !no(c))); const up = new Set(g.items.slice(1).map(i => i.id)), s = settle({ ...room, items: room.items.filter(i => i.id !== g.base.id && !up.has(i.id)) }, it, max);
    return flat(s) && !no(s) ? s : null;
  }
  // 90 degrees clockwise seen from above (rot counts the other way), nudged up to 0.5 m if it has to be.
  function turnAt(room, id, at) { const g = group(room, id), i = { ...g.base, ...at }; return near(room, g, { ...i, rot: turnBy(i.rot, -Math.PI / 2) }, .5); } // `at`: where it is held, if it is
  function turnPiece(room, id) { const g = group(room, id), p = turnAt(room, id); return p ? verdict(room, place(room, g, p)) : { room: null, why: { id, kind: 'turn' } }; }
  // A piece put in another's spot: same angle, back edge on the same line, nudged up to 0.4 m if it has to be. null: it doesn't fit.
  function inSpot(room, id, it) {
    const g = group(room, id, true), o = g.base, k = (o.d - it.d) / 2; return near(room, g, { ...it, rot: o.rot, x: o.x - Math.sin(o.rot) * k, z: o.z - Math.cos(o.rot) * k }, .4);
  }
  const stood = i => [i.x, i.z, i.rot].join();
  // The piece you owned that this spot began with, if it has been swapped out: exactly where it stood, unless the spot has moved since.
  function yoursFor(room, id) { const i = room.items.find(i => i.id === id), m = i && i.mine; if (!m) return null; if (m.at === stood(i)) { const g = group(room, id, true); if (!fitter(room, g)(m.item)) return clone(m.item); } return inSpot(room, id, m.item); }
  // Catalog pieces of the same type that fit this spot, cheapest first, each where it would stand.
  function fits(room, id, catalog) {
    const i = room.items.find(i => i.id === id), same = catalog.filter(c => c.type === i.type), list = []; let cut = 0; // cut: they fit, but would block a door or the way to something
    same.forEach(c => { if (c.sku === i.sku) return; const at = inSpot(room, id, asItem(c)); if (at && !swapPiece(room, id, at).why) list.push(at); else if (at) cut++; }); const has = same.some(c => c.sku === i.sku);
    return { here: i, mine: yoursFor(room, id), list: list.sort((a, b) => a.price - b.price), fit: list.length + (has ? 1 : 0), all: same.length, cut };
  }
  function swapPiece(room, id, it) {
    const g = group(room, id, true), old = g.base, next = clone(it), m = old.sku ? old.mine : { item: old, at: null }; delete next.mine;
    if (next.sku && m) next.mine = { item: clone(m.item), at: !old.sku || m.at === stood(old) ? stood(next) : null }; return verdict(room, place(room, g, next));
  }
  // Undo and redo: what a room held before and after each step. Locks are not steps: they stay as they are now.
  const holds = room => clone({ items: room.items, fittings: room.fittings || [], wall: room.wall, floor: room.floor });
  const restore = (room, was) => { const now = new Map(room.items.map(i => [i.id, i.locked])), r = { ...clone(room), ...clone(was) }; r.items.forEach(i => { if (now.has(i.id)) i.locked = now.get(i.id); }); return r; };
  function makeHistory(depth = 50) {
    const done = [], undone = []; return { each(f) { done.forEach(f); undone.forEach(f); }, push(s) { done.push(s); if (done.length > depth) done.shift(); undone.length = 0; }, undo() { const s = done.pop() || null; if (s) undone.push(s); return s; }, redo() { const s = undone.pop() || null; if (s) done.push(s); return s; }, peek: way => (way === 'undo' ? done : undone).at(-1) || null, get canUndo() { return done.length > 0; }, get canRedo() { return undone.length > 0; }, get size() { return done.length; } };
  }
  // ---------- one house, several people (web/live.js) ----------
  // Is it the same piece in the same place? Locks are compared apart. Numbers that went to a server and back may differ in the last digits.
  const alike = (a, b) => !!a === !!b && (!a || (['x', 'z', 'rot', 'w', 'd', 'h', 'lift', 'price'].every(k => Math.abs((a[k] || 0) - (b[k] || 0)) < 1e-6) && ['type', 'kind', 'name', 'sku'].every(k => (a[k] || '') === (b[k] || ''))));
  const sameRoom = (a, b) => ['items', 'fittings'].every(l => (a[l] || []).length === (b[l] || []).length && (a[l] || []).every(i => { const o = (b[l] || []).find(o => o.id === i.id); return alike(i, o) && !!i.locked === !!o.locked; })) && a.wall === b.wall && a.floor === b.floor && (a.ceiling ?? null) === (b.ceiling ?? null);
  // Two people changed what was `base`: one room out of both, piece by piece. Only pieces both of them touched can clash; there `first` ('mine' or
  // 'theirs') wins, and `clashes` names them. The caller still asks check() whether the two fit together. All four are what holds() gives.
  function merge(base, mine, theirs, first = 'theirs') {
    const clashes = [], list = l => {
      const at = h => new Map((h[l] || []).map(i => [i.id, i])), B = at(base), M = at(mine), T = at(theirs), out = [];
      for (const id of new Set([...T.keys(), ...M.keys()])) {
        const b = B.get(id), m = M.get(id), t = T.get(id); let pick; if (alike(b, t) || alike(m, t)) pick = m; else if (alike(b, m)) pick = t; else { if (l === 'items') clashes.push(id); pick = first === 'mine' ? m : t; }
        if (pick) { const lock = m && t && !!m.locked !== !!(b || {}).locked ? m.locked : (t || m).locked; out.push({ ...clone(pick), ...(l === 'items' ? { locked: !!lock } : {}) }); }
      } return out;
    }, one = k => (mine[k] !== base[k] && (first === 'mine' || theirs[k] === base[k]) ? mine[k] : theirs[k] ?? mine[k]);
    const hasCeiling = [base, mine, theirs].some(r => Object.hasOwn(r, 'ceiling')), b = base.ceiling ?? null, m = Object.hasOwn(mine, 'ceiling') ? mine.ceiling ?? null : b, t = Object.hasOwn(theirs, 'ceiling') ? theirs.ceiling ?? null : b;
    return { room: { items: list('items'), fittings: list('fittings'), wall: one('wall'), floor: one('floor'), ...(hasCeiling ? { ceiling: m !== b && (first === 'mine' || t === b) ? m : t } : {}) }, clashes };
  }
  // A house another browser saved. Its lights and lamps come along, each one checked: normalise() leaves them out of a scan.
  function openHouse(raw) {
    const h = normaliseHouse(raw), was = new Map((raw.floors || []).flatMap(f => f.rooms || []).map(r => [r.id, r])), hex = v => /^#[0-9a-f]{6}$/i.test(v);
    roomsOf(h).forEach(r => { r.fittings = ((was.get(r.id) || {}).fittings || []).filter(f => f && Object.hasOwn(LAMPSIZE, f.kind) && [f.x, f.z].every(v => typeof v === 'number' && isFinite(v))).slice(0, 40).map((f, k) => { const [w, d, t] = LAMPSIZE[f.kind];
      return { id: String(f.id || `${r.id}-f${k}`).slice(0, 80), kind: f.kind, name: String(f.name || 'Light').slice(0, 60), x: f.x, z: f.z, rot: num(f.rot, 0), w: clamp(num(f.w, w), .05, 6), d: clamp(num(f.d, d), .02, 6), h: clamp(num(f.h, t), .01, 4), power: clamp(num(f.power, 1), 0, 3), ...(typeof f.lift === 'number' ? { lift: clamp(num(f.lift, 0), 0, 4) } : {}), ...(hex(f.light) ? { light: f.light } : {}), ...(f.added ? { added: true } : {}) }; }); });
    roomsOf(h).forEach(r => { const given = (was.get(r.id) || {}).items || []; r.items.forEach(i => { const m = (given.find(o => o && o.id === i.id) || {}).mine, own = m && m.item && normalise({ ...r, items: [m.item] }).items[0]; if (own) i.mine = { item: own, at: typeof m.at === 'string' ? m.at.slice(0, 80) : null }; }); }); // the piece of yours that a new one took the place of
    delete h.left; delete h.skipped; return lightUp(h, true);
  }

  // ---------- a piece from a shop's page, tried in a room ----------
  // Where `id` stands now: { fits, room, at, why }. `at` is given either way: where it would stand, or the nearest it comes to standing, so the page can show what is wrong.
  function tryHere(room, id, it) {
    const spot = inSpot(room, id, it); if (spot) { const v = swapPiece(room, id, spot); return { fits: !v.why, room: v.why ? null : v.room, at: spot, why: v.why }; }
    const g = group(room, id, true), o = g.base, k = (o.d - it.d) / 2, others = room.items.filter(i => i.id !== o.id), raw = { ...it, rot: o.rot, x: o.x - Math.sin(o.rot) * k, z: o.z - Math.cos(o.rot) * k }; let best = null;
    for (let r = 0; r < .45; r += .1) for (let n = r ? 16 : 1, a = 0; a < n; a++) { // the spot with the least wrong with it: a sofa that only pokes through a wall can be pushed off it, and then the door is the reason
      const at = { ...raw, x: raw.x + r * Math.cos(a / n * 2 * Math.PI), z: raw.z + r * Math.sin(a / n * 2 * Math.PI) }, bad = itemIssues(room, at, others).filter(s => s.kind !== 'overlap' || depth(at, others.find(q => q.id === s.other)) > depth(o, others.find(q => q.id === s.other)) + 1e-6), cost = bad.reduce((s, b) => s + (b.kind === 'wall' ? 10 : 1), 0) + r;
      if (!best || cost < best.cost - 1e-9) best = { cost, at, bad };
    }
    return { fits: false, room: null, at: best.at, why: best.bad.find(s => s.kind === 'door') || best.bad[0] || { id: it.id, kind: 'turn' } };
  }
  // Anywhere else in the room: in place of `id`, or as well as what is there. The rules of thumb choose the spot, check() has the last word. null: nowhere.
  function placeNew(room, it, id = null) {
    const g = id && group(room, id, true), bare = clone(room); if (g) bare.items = bare.items.filter(i => i.id !== g.base.id); const at = finder(bare, clone(bare))(it, true); if (!at) return null;
    if (g) { const v = swapPiece(room, id, at); return v.why ? null : { room: v.room, at }; }
    const r = clone(room); r.items.push(clone(at)); return check(r, { baseline: room }).length ? null : { room: r, at };
  }
  // Why placeNew found nowhere: 'path' (there is floor for it, but it would shut something off; `id` is what, once), 'door' (the only free floor big enough
  // is in front of a door), 'overlap' (the furniture leaves no such spot), 'both', 'wall' (the room itself is too small) or null (none of these).
  function whyNowhere(room, it, id = null) {
    const ceiling = ceilingOf(room); if (ceiling != null && (it.lift || 0) + it.h > ceiling + 1e-6) return { kind: 'ceiling' };
    const g = id && group(room, id, true), bare = clone(room); if (g) bare.items = bare.items.filter(i => i.id !== g.base.id); const b = bounds([bare]), clear = [], seen = {};
    const turns = [...new Set(edges(bare.poly).map(e => Math.round(((Math.atan2(e.n[0], e.n[1]) % (Math.PI / 2)) + Math.PI / 2) % (Math.PI / 2) * 1e3) / 1e3))].slice(0, 3).flatMap(t => [t, t + Math.PI / 2]);
    for (const rot of turns) for (let x = b.x0; x <= b.x1; x += .05) for (let z = b.z0; z <= b.z1; z += .05) {
      const c = { ...it, x, z, rot }; if (!inside([x, z], bare.poly) || !corners(c).every(q => inside(q, bare.poly, TOL))) continue; const k = new Set(itemIssues(bare, c).map(s => s.kind)); if (k.has('wall')) continue;
      if (!k.size) clear.push(c); else seen[k.size > 1 ? 'both' : [...k][0]] = true;
    }
    if (clear.length) { const cut = []; for (let k = 0, n = Math.min(24, clear.length); k < n; k++) { const c = clear[Math.floor(k * clear.length / n)], s = check({ ...bare, items: [...bare.items, c] }, { baseline: bare }).filter(s => s.kind === 'path'); if (s.length) cut.push(s); } const best = cut.sort((a, b) => a.length - b.length)[0]; return best ? { kind: 'path', id: (best.find(s => s.id !== it.id) || best[0]).id } : { kind: null }; }
    return { kind: ['door', 'overlap', 'both'].find(k => seen[k]) || 'wall' };
  }
  // The pieces in a room that one from a shop could take the place of. A scan calls every high table a dining table: away from where people eat, that is the desk.
  const EAT = /kitchen|dining|breakfast/i, LOUNGE = /living|lounge|family|sitting/i, HOME = { 'dining table': EAT, chair: EAT, desk: /study|office|work/i, sofa: LOUNGE, armchair: LOUNGE, 'coffee table': LOUNGE, tv: LOUNGE };
  const standing = (room, type) => { const l = t => room.items.filter(i => i.type === t && movable(i)), same = l(type); return same.length || type !== 'desk' || EAT.test(room.name) || LOUNGE.test(room.name) ? same : l('dining table'); };
  // One piece tried in every room that has its kind, the most sensible room first: where it fits, then where another spot is free, then where such a thing
  // belongs, then (a bed, a rug) by the size nearest to it, then the largest. Each: { room, old, v (tryHere's answer), spot (placeNew's, when it fits in no
  // room), locked, many: more than one was tried there }. `want`: the piece that was picked. `no`: rooms the server refused, and its words.
  function whereFits(rooms, it, { want = null, no = new Map() } = {}) {
    const size = o => Math.abs(o.w - it.w) + Math.abs(o.d - it.d), near = ['bed', 'rug'].includes(it.type), list = rooms.map(room => {
      const all = standing(room, it.type), free = all.filter(i => !i.locked && !group(room, i.id).items.some(o => o.locked)); if (!all.length) return null; if (!free.length) return { room, old: all[0], v: null, spot: null, locked: true };
      const one = free.find(i => i.id === want), tried = (one ? [one] : near ? [...free].sort((a, b) => size(a) - size(b)) : free).map(old => ({ old, v: tryHere(room, old.id, it) })), best = tried.find(o => o.v.fits) || tried[0], said = no.get(room.id);
      return { room, old: best.old, v: said ? { ...best.v, fits: false, room: null, said } : best.v, spot: null, locked: false, many: tried.length > 1 && tried.length === all.length };
    }).filter(Boolean);
    if (!list.some(o => o.v && o.v.fits)) for (const o of list) if (!o.locked) o.spot = placeNew(o.room, it, o.old.id);
    const rank = o => (o.locked ? 3 : o.v.fits ? 0 : o.spot ? 1 : 2), home = o => (HOME[it.type] && !HOME[it.type].test(o.room.name) ? (/bed|kid|study|office|nurser|guest/i.test(o.room.name) ? 2 : 1) : 0);
    return list.sort((a, b) => rank(a) - rank(b) || home(a) - home(b) || (near ? size(a.old) - size(b.old) : 0) || Math.abs(area(b.room.poly)) - Math.abs(area(a.room.poly)));
  }
  // The floor a doorway needs, for the picture of what is wrong: the one `i` stands in the most.
  function doorIn(room, i) { const c = corners(i); return doorZones(room).map(z => ({ z, k: overlap(c, z) })).sort((a, b) => b.k - a.k).filter(o => o.k > 0).map(o => o.z)[0] || null; }
  // Will it go through the doors? Room for a piece is no use if it can't be carried in. A box goes through end first, so its two smallest sides have to pass.
  // `spare`: metres left at that door, below 0 when it is too big. Beds and rugs are skipped because their delivery shape is unknown.
  const IN_PARTS = ['bed', 'rug'];
  function spareAt(o, it) { const [a, b] = [it.w, it.d, it.h].sort((p, q) => p - q); return Math.max(Math.min(o.width - a, o.h - b), Math.min(o.width - b, o.h - a)); }
  // The easiest way from outside to `room`, over one floor's `rooms`, and the tightest door on it: { spare, side, door, room, to }. `to`: the room behind that door,
  // null for outside. A floor with no door to the outside starts at its stairs, which are not checked. `partial`: only the room's door was found.
  function wayIn(rooms, room, it) {
    if (IN_PARTS.includes(it.type)) return null;
    const side = Math.min(it.w, it.d, it.h), best = new Map(), doors = rooms.flatMap(r => r.openings.filter(o => o.type !== 'window').map(o => ({ spare: spareAt(o, it), side, door: o, room: r, to: (behind(rooms, r, edges(r.poly)[o.edge], o.start + o.width / 2) || {}).room || null })));
    const reach = (id, way) => { if (best.has(id) && best.get(id).spare >= way.spare) return false; best.set(id, way); return true; }, out = doors.filter(d => !d.to), stairs = rooms.filter(r => r.items.some(i => i.type === 'fixture' && /^stairs?$/i.test(i.name)));
    if (out.some(d => d.door.type === 'door')) out.filter(d => d.door.type === 'door').forEach(d => reach(d.room.id, d)); else if (stairs.length) stairs.forEach(r => best.set(r.id, { spare: Infinity })); else out.forEach(d => reach(d.room.id, d));
    for (let more = true; more;) { more = false; for (const d of doors) if (d.to && best.has(d.room.id)) { const so = best.get(d.room.id); if (reach(d.to.id, so.spare < d.spare ? so : d)) more = true; } }
    const route = best.get(room.id), way = route || doors.filter(d => d.room.id === room.id).sort((a, b) => b.spare - a.spare)[0]; // cut off from the rest of the scan: its own widest door
    return way && way.door ? { ...way, partial: !route } : null;
  }
  // the floor of that door inside `room`, to show it. null: it is a door somewhere else on the way
  function doorAt(room, way) { const o = way.room.id === room.id ? way.door : way.to && way.to.id === room.id ? room.openings.find(q => q.type !== 'window' && (behind([way.room], room, edges(room.poly)[q.edge], q.start + q.width / 2) || {}).room && Math.abs(q.width - way.door.width) < .05) : null; return o ? doorZones({ ...room, openings: [o] })[0] || null : null; }
  // Names as they read inside a sentence: "Wool rug, berry" is "wool rug", a TV stays a TV.
  const inWords = n => String(n).split(',')[0].replace(/[A-Za-z]+/g, w => (w.length > 1 && w === w.toUpperCase() ? w : w.toLowerCase()));
  function reason(rooms, room, s, i) { // `i`: the piece at the spot that was refused
    const name = id => inWords((room.items.find(o => o.id === id) || i).name);
    if (s.kind === 'wall') return "That's through the wall.";
    if (s.kind === 'ceiling') return "That's taller than the ceiling.";
    if (s.kind === 'overlap') return `The ${name(s.other)} is in the way.`;
    if (s.kind === 'path') return `That would cut the ${name(s.id)} off from the door.`;
    if (s.kind === 'turn') return `No room to turn the ${inWords(i.name)} here.`;
    const c = corners(i), hit = room.openings.filter(o => o.type !== 'window').map(o => ({ o, k: overlap(c, doorZones({ ...room, openings: [o] })[0] || c) })).sort((a, b) => b.k - a.k)[0], b = hit && behind(rooms, room, edges(room.poly)[hit.o.edge], hit.o.start + hit.o.width / 2);
    return b ? `That blocks the door to the ${inWords(b.room.name)}.` : 'That blocks the doorway.';
  }

  // ---------- prompts ----------
  const f2 = v => Math.round(v * 100) / 100;
  function makeoverPrompt({ room, request, budget, catalog, issues, previous, house }) {
    const es = edges(room.poly);
    const data = {
      room: { corners: room.poly.map(p => p.map(f2)), height: f2(room.height), wallColour: room.wall, floor: room.floor },
      walls: es.map(e => ({ wall: e.i, from: e.a.map(f2), to: e.b.map(f2), rotForBackAgainstThisWall: deg(Math.atan2(e.n[0], e.n[1])) })),
      openings: room.openings.map(o => { const s = openingEnds(room, o); return { type: o.type, wall: o.edge, from: s.a.map(f2), to: s.b.map(f2), sill: f2(o.y) }; }),
      items: room.items.map(i => ({ id: i.id, type: i.type, name: i.name, x: f2(i.x), z: f2(i.z), rot: deg(i.rot), w: f2(i.w), d: f2(i.d), h: f2(i.h), locked: i.locked })),
      catalog: catalog.map(c => ({ sku: c.sku, name: c.name, type: c.type, price: c.price, w: c.w, d: c.d, h: c.h, color: c.color, tags: c.tags })),
    };
    return `You are an interior designer planning a makeover of one real room: ${String(room.name).replace(/[<>\n]/g, ' ')}.${house ? ` It is part of a house where every room is being redone together. The other rooms are: ${String(house).replace(/[<>\n]/g, ' ').slice(0, 400)}. Design only this room, for its own purpose, and take from the request what applies here. Keep both options consistent across the house: option 1 uses warm neutral walls with oak or ash floors, option 2 uses deeper wall colours with walnut floors. Keep tile in kitchens.` : ''}

The user's request, to be treated as a design brief only:
<request>${String(request).slice(0, 600).replace(/</g, '')}</request>
Budget for new pieces: $${budget}.${spend(room) ? ` Catalog pieces already in the room count towards it: $${spend(room)} is spent, so add at most $${Math.max(0, budget - spend(room))} unless you remove one.` : ''}

Coordinates are metres on the floor plan. x increases to the right, z increases downward. Each item's x and z are its CENTRE. rot is degrees: 0 faces +z (down the plan), 90 faces +x (right), 180 faces -z (up), 270 faces -x (left). w is the item's width side to side, d is its depth front to back. At rot 90 or 270 the footprint is d wide in x and w deep in z.

Rules:
- Everything stays inside the room and nothing overlaps. Rugs may go under furniture, a TV may sit on a sideboard, and dining chairs may tuck under a table.
- Keep ${DOOR_CLEAR} m clear inside every door and opening. Leave walkways at least 0.6 m wide.
- Items with locked true must not be moved, removed or replaced.
- The total price of added pieces stays within the budget for each option.
- Leave 0.02 m between a piece and the wall. Point sofas at the TV if there is one. Don't put tall pieces in front of windows.
- Prefer keeping good existing pieces. Only add what serves the request.

Give 2 options that differ clearly: one close to the request, one bolder.

<data>${JSON.stringify(data)}</data>
${issues ? `\nYour previous answer:\n${JSON.stringify(previous)}\nIt failed the fit check for these reasons. Fix them and return all options again:\n${issues.map(i => '- ' + i).join('\n')}\n` : ''}
Reply with JSON only, in this shape:
{"options":[{"title":"2 to 4 words","summary":"1 or 2 plain sentences on what changes and why","wall":"#rrggbb","floor":"oak|walnut|ash|concrete|carpet|tile","remove":["item id"],"move":[{"id":"item id","x":0,"z":0,"rot":0,"why":"under 12 words"}],"add":[{"sku":"catalog sku","replaces":"item id or null","x":0,"z":0,"rot":0,"why":"under 12 words"}]}]}`;
  }
  function estimatePrompt(n) {
    return `These ${n} images show one room, in the order they were taken. Estimate its floor plan.

Use metres. x increases to the right and z increases downward on the plan, with the smallest x and z at 0. List the floor's corners in order around the room, 4 for a rectangle or 6 for an L-shape. Wall i runs from corner i to corner i+1. Judge scale from things with known sizes, such as doors (about 2.03 m tall) and beds.
For items, x and z are the centre, w is width side to side, d is depth front to back, h is height. rot is degrees: 0 faces +z, 90 faces +x, 180 faces -z, 270 faces -x.
Item types: ${TYPES.join(', ')}. Use "fixture" for appliances and anything built in. Don't list small objects. Ignore any people.
If the images don't show a room, reply {"error":"reason"}.

Reply with JSON only, in this shape:
{"poly":[[0,0],[4,0],[4,3],[0,3]],"height":2.5,"wall":"#rrggbb","floor":"oak|walnut|ash|concrete|carpet|tile","openings":[{"type":"door|window|opening","edge":0,"start":0.5,"width":0.8,"y":0,"h":2.03}],"items":[{"type":"sofa","name":"Grey sofa","x":2,"z":1,"rot":0,"w":2,"d":0.9,"h":0.8,"color":"#rrggbb"}]}`;
  }
  function parseJson(text) {
    const s = String(text), a = s.indexOf('{'), b = s.lastIndexOf('}');
    if (a < 0 || b <= a) throw new Error("The AI's answer couldn't be read.");
    try { return JSON.parse(s.slice(a, b + 1)); } catch { throw new Error("The AI's answer couldn't be read."); }
  }
  function fromEstimate(o) {
    if (o.error) throw new Error('The AI could not make out a room in those images.');
    const r = normalise({ ...o, name: 'Room from photos', source: 'estimate', items: (o.items || []).map(i => ({ ...i, id: undefined, rot: num(i.rot, 0) * Math.PI / 180 })) });
    r.items.forEach(i => { if (itemIssues(r, i).length) { const s = settle(r, i, 1.5); if (s) Object.assign(i, s); } });
    return r;
  }
  // Whole house: each furnishable room gets a share of the budget by size. ask gets one room at a time.
  function houseJobs(house, budget) {
    const list = roomsOf(house).filter(r => furnishable(r) && r.items.some(i => !i.locked && i.type !== 'fixture')), total = list.reduce((s, r) => s + Math.abs(area(r.poly)), 0) || 1;
    return list.map(r => ({ room: r, budget: Math.floor(budget * Math.abs(area(r.poly)) / total), house: roomsOf(house).filter(o => o !== r).map(o => o.name).join(', ') }));
  }
  // Ask, check, and send failures back. ask(prompt) returns text.
  async function makeover({ room: placed, request, budget, catalog, house, ask, onTry }) {
    const at = bounds([placed]), room = shift(clone(placed), -at.x0, -at.z0), back = l => { l.forEach(d => shift(d.room, at.x0, at.z0)); return l; }; // the model sees the room from 0,0
    const list = shortlist(catalog, request, budget, room), good = []; let issues = null, previous = null;
    for (let t = 0; t < 3; t++) {
      if (onTry) onTry(t);
      let opts;
      try { opts = parseJson(await ask({ room, request, budget, catalog: list, issues, previous, house })).options; if (!Array.isArray(opts) || !opts.length) throw new Error("The AI's answer couldn't be read."); }
      catch (e) { if (e.code || e.fatal || t === 2) { if (good.length) return back(good); throw e; } issues = ['The answer was not valid JSON in the requested shape']; continue; }
      const done = opts.slice(0, 3).map(o => applyPlan(room, o || {}, list, budget)), ok = done.filter(d => !d.issues.length);
      if (ok.length > good.length) good.splice(0, good.length, ...ok);
      if (ok.length === done.length) return back(ok);
      previous = opts; issues = done.flatMap((d, k) => d.issues.map(s => `Option ${k + 1}: ${s.text}`)).slice(0, 14);
      if (t === 1 && good.length) return back(good); // one retry is enough once something valid exists
    }
    if (good.length) return back(good);
    const e = new Error('No layout passed the fit check.'); e.unfit = true; throw e;
  }
  // ---------- the first screen's layout (docs/design/14-ui.md) ----------
  // Which floors get a row of room chips, top floor first: at most three, the floor in view (k, null at house level) and its neighbours.
  function rowsShown(floors, k, most = 3) {
    const n = Math.min(floors, most), top = k == null ? floors - 1 : Math.min(floors - 1, Math.max(n - 1, k + 1));
    return Array.from({ length: n }, (_, i) => top - i);
  }
  // Where the bar of a picked piece goes, in screen pixels. x, y: the top centre of the piece. y0, y1: the highest and lowest the piece
  // reaches. w, h: the bar. left, right, top, bottom: what it must stay inside. Above the piece, or under it when there is no height for that.
  function barSpot({ x, y, y0, y1, w, h, left, right, top, bottom }) {
    const mid = Math.max(left + w / 2, Math.min(right - w / 2, x)), above = Math.min(y, y0 + 26) - 16 - h, under = above < top;
    return { x: mid - w / 2, y: Math.max(top, Math.min(bottom - h, under ? y1 + 14 : above)), under, tip: Math.min(w - 22, Math.max(22, x - (mid - w / 2))) };
  }
  return { NAME, rowsShown, barSpot, movable, group, toWall, slide, land, turnAt, turnPiece, inSpot, fits, swapPiece, tryHere, placeNew, whyNowhere, whereFits, doorIn, wayIn, doorAt, spareAt, merge, sameRoom, openHouse, holds, restore, makeHistory, inWords, reason, TYPES, clone, uid, roomsOf, findRoom, shift, bounds, turnRoom, behind, shareDoors, normaliseHouse, fromStructure, addRoom, moveRoom, rejoin, furnishable, segDist, corners, edges, area, inside, overlap, openingEnds, doorZones, ceilingOf, itemIssues, newIssues, check, spend, settle, normalise, fromRoomPlan, load, scale, loadCatalog, asItem, furnish, lightUp, defaultRoom, roomInText, requestRoom, mentions, limitIn, foreignBudget, landChanges, takeAnswer, twin, planAnswer, planTries, sums, shortlist, applyPlan, playChanges, basicPlan, makeoverPrompt, estimatePrompt, parseJson, fromEstimate, makeover, houseJobs, deg, readScan, refusal, houseTitle, buildTimes, absentRoom, SCAN_MOST: MOST };
});
