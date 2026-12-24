// Prototype, only with ?hands=1: an answer from Ask is carried in by several helpers at once. Each is a pointer cut from the lamp's own light, named
// after its job (Sofa, Rug, Walls), never after a person: real visitors are a dark tag with a dot of their own colour (share.js).
// Nothing is decided here. core.js has passed every step and the room's data is already the finished room, all of it in one go, exactly as with
// reduced motion; this only draws the way there. So stopping halfway, or one undo, gives the same room as without it.
const MOST = 6, APART = 260, FLY = 640, GRAB = 110, SET = 130, HOME = 620, LIFT = .34, HIGH = 1.05; // ms, and metres off the floor
const WORD = { sofa: 'Sofa', armchair: 'Armchair', chair: 'Chair', 'coffee table': 'Table', 'dining table': 'Table', nightstand: 'Side table', desk: 'Desk', shelf: 'Shelf', sideboard: 'Sideboard', bed: 'Bed', lamp: 'Lamp', rug: 'Rug', tv: 'TV', plant: 'Plant', walls: 'Walls', floor: 'Floor' };
const SIDES = [-.5, 1, -1.1, .15, .6, 1.35, -.2, -1.5]; // the way each comes in from, off the line to the camera: neighbours in time are far apart
const MANY = { Shelf: 'Shelves' }, FIRST = ['walls', 'floor', 'rug', 'bed', 'sofa', 'sideboard', 'shelf', 'desk', 'dining table', 'armchair', 'coffee table', 'chair', 'nightstand', 'tv', 'plant', 'lamp']; // the ground first, the light last
const clamp = (u) => Math.min(1, Math.max(0, u)), mix = (a, b, u) => a + (b - a) * u, jerk = (u) => u * u * u * (10 - 15 * u + 6 * u * u); // jerk: how a hand moves, slow at both ends
const past = (u, by) => (u < .8 ? (1 + by) * jerk(u / .8) : 1 + by - by * jerk((u - .8) / .2)); // a little too far, and back
const chance = (n) => { const v = Math.sin(n * 91.7 + 4.1) * 43758.5; return v - Math.floor(v); }; // the same every time, so a film is too

const CSS = `.hands { position: absolute; inset: 0; z-index: 6; overflow: hidden; pointer-events: none; contain: strict; }
.hand { position: absolute; left: 0; top: 0; will-change: transform, opacity; opacity: 0; } .os .hand svg { position: absolute; left: -3px; top: -3px; width: 25px; height: 27px; overflow: visible; transform-origin: 3px 3px; filter: drop-shadow(0 0 7px rgba(255, 190, 105, .6)) drop-shadow(0 2px 3px rgba(4, 4, 10, .55)); }
.hand b { position: absolute; left: 17px; top: 21px; padding: 0 9px; border-radius: 5px 12px 12px 12px; background: linear-gradient(#fff0cf, #f6cf94); color: #3b2411; font: 650 12.5px/23px var(--font, system-ui); letter-spacing: -.005em; white-space: nowrap; box-shadow: 0 0 16px rgba(255, 190, 105, .32), 0 2px 6px rgba(4, 4, 10, .45); }
.hands > i { position: absolute; left: 0; top: 0; width: 120px; height: 120px; margin: -60px; border-radius: 50%; background: radial-gradient(closest-side, rgba(255, 213, 150, .75), rgba(255, 184, 102, .22) 55%, transparent); opacity: 0; }
@media (max-width: 720px) { .os .hand svg { width: 21px; height: 23px; } .hand b { left: 14px; top: 18px; padding: 0 7px; font-size: 11.5px; line-height: 20px; } }`;
const ARROW = '<svg viewBox="0 0 25 27" aria-hidden="true"><path d="M3.2 3.2 9.4 22.4c.4 1.2 2 1.3 2.6.2l3.3-6.3 6.6-2.7c1.2-.5 1.1-2.1-.1-2.6z" fill="#ffd596" stroke="#fff6e2" stroke-width="1.8" stroke-linejoin="round"/></svg>';

// orb: the lamp they come out of and go back to. within: the layer over the house
export function createHands({ orb, within }) {
  if (!document.querySelector('#hands-css')) { const s = document.createElement('style'); s.id = 'hands-css'; s.textContent = CSS; document.head.append(s); }
  let busy = null;

  // What has to be drawn to get from the picture to the data: the same comparison as become() in house.js, as jobs
  function read(V, { id, pairs = [] }) {
    const K = V.kit, { f, r } = K.roomOf(id), data = new Map([...r.room.items, ...(r.room.fittings || [])].map((i) => [i.id, i])), drawn = new Map(r.pieces.map((p) => [p.userData.item.id, p])), jobs = [], gone = new Set(), based = new Set(), job = (kind, type, o = {}) => jobs.push({ kind, type, f, r, ...o });
    if ((r.wallAs || r.room.wall) !== r.room.wall) job('paint', 'walls'); if (r.floorAs && r.floorAs !== r.room.floor) job('paint', 'floor');
    for (const [k, i] of data) if (!drawn.has(k) && K.enter(f, r, i)) { const p = r.pieces.at(-1), from = pairs.find((q) => q[1] === k), old = from && drawn.get(from[0]); p.visible = false; for (const s of p.userData.sources) s.dim = 0; if (old) gone.add(from[0]); job('bring', i.type, { id: k, p, old }); }
    for (const [k, p] of drawn) { if (gone.has(k)) continue; const i = data.get(k); if (!i) { job('take', p.userData.item.type, { id: k, p, small: !!p.userData.item.kind }); continue; }
      if (i.kind || !(Math.hypot(p.position.x - i.x, p.position.z - i.z) > 1e-4 || Math.abs(Math.sin((p.rotation.y - (i.rot || 0)) / 2)) > 1e-4)) continue; const b = K.rig(k).id; if (based.has(b)) continue; based.add(b); const q = K.find(b).p; job('move', q.userData.item.type, { id: b, p: q }); }
    return { f, r, jobs };
  }

  // The tall walls at the back, as one line for a hand to follow, and where on the floor "towards the camera" is
  function towards(V) { const e = V.camera.matrixWorld.elements, l = Math.hypot(e[8], e[10]) || 1; return [e[8] / l, e[10] / l]; }
  function backWalls(r, [cx, cz]) {
    const p = r.room.poly, n = p.length, mid = p.reduce((a, q) => [a[0] + q[0] / n, a[1] + q[1] / n], [0, 0]), far = p.map((a, k) => { const b = p[(k + 1) % n], m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; return (m[0] - mid[0]) * cx + (m[1] - mid[1]) * cz < 0; });
    let k = far.findIndex((v, k) => v && !far[(k + n - 1) % n]); if (k < 0) k = 0; const line = [p[k]]; for (let q = 0; q < n && far[(k + q) % n]; q++) line.push(p[(k + q + 1) % n]); return line.map((q) => [mix(q[0], mid[0], .08), mix(q[1], mid[1], .08)]);
  }
  const along = (line, u) => { const d = line.slice(1).map((q, k) => Math.hypot(q[0] - line[k][0], q[1] - line[k][1])); let s = u * d.reduce((a, b) => a + b, 0), k = 0; while (k < d.length - 1 && s > d[k]) s -= d[k++]; const t = d[k] ? s / d[k] : 0; return [mix(line[k][0], line[k + 1][0], t), mix(line[k][1], line[k + 1][1], t)]; };

  // Who does what: one helper for each kind of piece, six at most; what is left over goes to whoever has least to do
  function crew(jobs, most) {
    const rank = (j) => { const k = FIRST.indexOf(j.type); return k < 0 ? 99 : k; }, by = new Map(); for (const j of [...jobs].sort((a, b) => rank(a) - rank(b))) { if (j.small) continue; const w = j.r.room.id + j.type; by.has(w) ? by.get(w).push(j) : by.set(w, [j]); }
    const all = [...by.values()], hands = all.slice(0, most); for (const l of all.slice(most)) hands.reduce((a, b) => (b.length < a.length ? b : a)).push(...l);
    while (hands.length < most) { const l = hands.reduce((a, b) => (b.length > a.length ? b : a), []); if (l.length < 2) break; hands.splice(hands.indexOf(l) + 1, 0, l.splice(Math.ceil(l.length / 2))); } // four chairs, and hands to spare: they share them
    for (const l of hands) for (const j of l) { const w = WORD[j.type] || 'Piece', n = l.filter((o) => o.type === j.type).length; j.word = n > 1 && !/s$/.test(w) ? MANY[w] || w + 's' : w; } return hands;
  }

  // rooms: [{ id, pairs }], their data already finished and drawnAs() called before. set(job): a piece stands, for the sound and the words. → when the last helper is home
  function play(V, rooms, { set = () => {}, apart = APART, most = MOST } = {}) {
    stop(); const K = V.kit; K.rush(); const plan = rooms.map((r) => read(V, r)), jobs = plan.flatMap((p) => p.jobs), cam = towards(V), side = [cam[1], -cam[0]];
    for (const p of plan) p.r.many = p.jobs.filter((j) => j.kind === 'take' || j.old).length + 1; // each piece that goes tells the room when it is gone; the last word is ours
    const layer = document.createElement('div'); layer.className = 'hands'; layer.setAttribute('aria-hidden', 'true'); const glow = document.createElement('i'); layer.append(glow); within.append(layer);
    const box = within.getBoundingClientRect(), lamp = () => { const b = orb.getBoundingClientRect(); return [b.left + b.width / 2 - box.left, b.top + b.height * .36 - box.top]; }, seen = (f, x, y, z) => { const p = K.seen(f, x, y, z); return [p[0] - box.left, p[1] - box.top]; };
    const hands = crew(jobs, most).map((list, n) => {
      const el = document.createElement('div'); el.className = 'hand'; el.innerHTML = `${ARROW}<b></b>`; layer.append(el); let t = n * apart + chance(n) * 90; const start = t;
      list.forEach((j, m) => { const fly = (m ? 420 : FLY) + chance(n * 7 + m) * 130; j.t0 = t; j.t1 = t + fly; j.t2 = j.t1 + GRAB; prepare(j, n, m); j.t3 = j.t2 + j.ms; j.t4 = j.t3 + (j.kind === 'paint' ? 60 : SET + 170); t = j.t4; });
      return { el, name: el.lastChild, arrow: el.firstChild, list, n, start, end: t, home: t + HOME, at: null, from: null, push: 0, w: 0 };
    });
    function prepare(j, n, m) {
      const K1 = chance(n * 3 + m + .5), bow = (K1 < .5 ? -1 : 1) * (.25 + .3 * K1); j.bow = bow;
      if (j.kind === 'paint') { j.ms = 2100; const l = backWalls(j.r, cam), c = j.r.room.poly.reduce((a, q) => [a[0] + q[0] / j.r.room.poly.length, a[1] + q[1] / j.r.room.poly.length], [0, 0]); if (j.type === 'floor') j.way = (u) => { const a = u * 7.2 - 2.2, q = 1.15 - .25 * u; return [c[0] + Math.cos(a) * q, .02, c[1] + Math.sin(a) * q * .8]; }; else { if (n % 2) l.reverse(); j.way = (u) => { const [x, z] = along(l, .06 + .88 * u); return [x, 1.45 + .42 * Math.sin(u * 15), z]; }; } return; }
      const out = (x, z) => { const a = SIDES[(n + m) % SIDES.length], d = 1.5 + .5 * K1; return { x: x + (cam[0] * Math.cos(a) + side[0] * Math.sin(a)) * d, z: z + (cam[1] * Math.cos(a) + side[1] * Math.sin(a)) * d, y: HIGH }; };
      const k = j.k = j.kind === 'take' ? { p: j.p, x: j.p.position.x, z: j.p.position.z, rot: j.p.rotation.y, y: 0, w: 1, h: 1, lift: j.p.userData.lift || 0, parts: [] } : K.rig(j.id, j.kind === 'bring'), end = { x: k.x, z: k.z, rot: k.rot, y: 0 }, here = { x: j.p.position.x, z: j.p.position.z, rot: j.p.rotation.y, y: 0 };
      if (j.kind === 'bring') { j.a = { ...out(end.x, end.z), rot: end.rot + bow }; j.b = end; j.on = k.parts; k.parts = []; } // what stands on the old piece stays until the new one is under it
      else { j.a = here; j.b = j.kind === 'take' ? { ...out(here.x, here.z), rot: here.rot + bow } : end; }
      j.ms = Math.min(1450, 820 + 230 * Math.hypot(j.b.x - j.a.x, j.b.z - j.a.z)); j.up = (j.p.userData.item.h || .4) * .55;
    }
    const grip = (j) => (j.way ? seen(j.f, ...j.way(0)) : seen(j.f, j.p.position.x, j.p.position.y + j.up, j.p.position.z));
    function carried(j, t) { // the piece's own part of it, by the clock alone
      const { k, a, b } = j; if (j.kind === 'bring' && !j.shown && t >= j.t1 - 120) { j.shown = true; j.p.visible = true; K.pose(k, { ...a, w: .9, h: .9 }); K.appear(j.p, 260); }
      if (j.set || t < j.t2) { if (j.kind === 'bring' && !j.shown) j.p.position.set(a.x, (j.p.userData.lift || 0) + a.y, a.z); return; }
      const u = clamp((t - j.t2) / j.ms), e = past(u, .018), dx = b.x - a.x, dz = b.z - a.z, bend = Math.sin(Math.PI * u) * j.bow * .55, lift = j.kind === 'bring' ? mix(HIGH, LIFT, jerk(clamp(u * 1.15))) : j.kind === 'take' ? mix(LIFT, HIGH, jerk(u)) * clamp(u * 7) : LIFT * clamp(u * 7), d = j.kind === 'take' ? 0 : clamp((t - j.t3) / SET);
      const s = j.kind === 'bring' ? mix(.9, 1, clamp(u * 2.5)) : 1, turn = Math.atan2(Math.sin(b.rot - a.rot), Math.cos(b.rot - a.rot)); K.pose(k, { x: a.x + dx * e - dz * bend, z: a.z + dz * e + dx * bend, rot: a.rot + turn * jerk(u), y: lift * (1 - d * d), w: s, h: s });
      if (j.kind === 'bring' && j.old && !j.left && u >= .62) { j.left = true; K.depart(j.f, j.r, j.old); }
      if (j.kind === 'take' && u >= .7 && !j.set) { j.set = true; for (const q of jobs) if (q.small && q.r === j.r && !q.set && Math.hypot(q.p.position.x - a.x, q.p.position.z - a.z) < 1) { q.set = true; K.depart(q.f, q.r, q.p); } K.depart(j.f, j.r, j.p); set(j); }
      else if (d >= 1) { j.set = true; K.pose(k, { ...b, y: 0, w: 1, h: 1 }); if (j.on?.length) k.parts = j.on; K.wire(j.p, j.f, j.r); K.lampUp(j.p, j.r); K.squash(k, V.theme.piece.gain); set(j); }
    }
    const all = Math.max(400, ...hands.map((h) => h.home)) + 60;
    function draw(t) {
      const L = lamp(), spots = []; for (const h of hands) {
        let x, y, press = 0, show = 1, size = 1; const last = h.list.at(-1), j = h.list.find((j) => t < j.t4) || last; if (h.name.textContent !== j.word) { h.name.textContent = j.word; h.w = h.name.offsetWidth; }
        if (t < h.start || t >= h.home) { h.el.style.opacity = 0; continue; }
        const curve = (a, b, u, bow, over) => { const e = past(u, over), dx = b[0] - a[0], dy = b[1] - a[1], q = Math.sin(Math.PI * u) * bow; return [a[0] + dx * e - dy * q, a[1] + dy * e + dx * q]; };
        if (t >= h.end) { h.from ??= h.at; const u = clamp((t - h.end) / HOME); [x, y] = curve(h.from, L, u, j.bow * .6, 0); show = clamp((1 - u) * 5); size = mix(1, .45, jerk(clamp(u * 1.6 - .6))); }
        else if (t < j.t1) { const u = clamp((t - j.t0) / (j.t1 - j.t0)), first = h.list[0] === j; j.off ??= first ? null : h.at; [x, y] = curve(first ? L : j.off, grip(j), u, j.bow * .6, .035); if (first) { show = clamp(u * 7); size = mix(.45, 1, jerk(clamp(u * 2.2))); } }
        else { [x, y] = j.way ? seen(j.f, ...j.way(jerk(clamp((t - j.t2) / j.ms)) * .35 + clamp((t - j.t2) / j.ms) * .65)) : j.kind === 'take' && j.set ? h.at : grip(j); press = clamp((t - j.t1) / GRAB) * (1 - clamp((t - j.t3) / SET)); }
        h.at = [x, y]; h.el.style.opacity = show; h.arrow.style.transform = `scale(${(size * (1 - .16 * press)).toFixed(3)})`; h.name.style.scale = size.toFixed(3); h.name.style.transformOrigin = '0 0'; spots.push(h);
      }
      // a name lies on no other name and on no other pointer: it makes room downwards, softly
      spots.sort((a, b) => a.at[1] - b.at[1] || a.n - b.n); const laid = [], hit = (a, b) => a.x < b.x + b.w + 5 && b.x < a.x + a.w + 5 && a.y < b.y + b.h + 2 && b.y < a.y + a.h + 2; for (const h of spots) { const me = { x: h.at[0] + 17, y: h.at[1] + 21, w: h.w, h: 23 }, y0 = me.y, others = [...laid, ...spots.filter((o) => o !== h).map((o) => ({ x: o.at[0], y: o.at[1], w: 18, h: 19 }))]; for (let q = 0; q < 6; q++) { const o = others.find((o) => hit(me, o)); if (!o) break; me.y = o.y + o.h + 3; } me.y = Math.min(me.y, y0 + 30); laid.push(me); h.push += (me.y - y0 - h.push) * .2; const over = Math.max(0, h.at[0] + 17 + h.w - box.width + 8); // and at the edge of a phone it stays on the screen
        h.name.style.translate = `${-over.toFixed(1)}px ${h.push.toFixed(1)}px`; h.el.style.transform = `translate(${h.at[0].toFixed(1)}px, ${h.at[1].toFixed(1)}px)`; }
      const warm = Math.max(0, ...hands.flatMap((h) => [h.start + 60, h.home - 60]).map((c) => 1 - Math.abs(t - c) / 260)); glow.style.opacity = (warm * .8).toFixed(3); glow.style.transform = `translate(${L[0]}px, ${L[1]}px)`;
    }
    return new Promise((ok) => {
      const me = busy = { V, end() { if (busy !== me) return; busy = null; layer.remove(); for (const p of plan) K.ended(p.r); V.invalidate(); ok(); } };
      if (!hands.length) return me.end();
      K.move(all, (u) => { // one clock for all of it: a helper and what it carries are never a frame apart, and rush() ends it like any other movement
        const t = u * all; for (const j of jobs) if (j.kind === 'paint') { if (t >= j.t2 && !j.set) { j.set = true; if (!j.r.dyed) { j.r.dyed = true; K.dye(j.f, j.r, j.ms, { ease: jerk }); } set(j); } } else if (!j.small) carried(j, t); if (u < 1) draw(t);
      }, { ease: (u) => u, most: 60, done: () => { for (const j of jobs) { delete j.r.dyed; if (j.small && !j.set) { j.set = true; K.depart(j.f, j.r, j.p); } } me.end(); } });
    });
  }
  // the visitor leaves the room: everything stands where it belongs, at once, and no helper is left behind
  function stop() { const me = busy; if (me) { me.V.kit.rush(); me.end(); } }
  return { play, stop, get on() { return !!busy; } };
}
