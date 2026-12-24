// The lamp sends out its hands. An answer from Ask is set down by several helpers at once, unless less motion is asked for. A helper is a small piece of the lamp's own
// light: an arrow of lit paper with its job on a tag (Sofa, Rug, Walls), never a name. A real visitor is a dot and a name in a dark pill (share.js).
// They are born in the lamp's bulb and go back into it. Nothing is decided here: lamp.js lands each change in the answer's own order, one land() each, when
// this file's clock says so, and house.js plays it as it always does. A helper only rides on what the house draws, so where it points is always true.
const LAUNCH = 55, FLY = 700, MORE = 40, AIM = 140, GAP = 240, DROP = 360, PAINT = 1100, FLOOR = 600, CARRY = 500, LOOK = 300, HOME = 520, OUT = 35, HOP = 360, AGAIN = 460, MOST = 5, LATE = 8000, HEAVY = 60, TOUCH = { add: 156, swap: 156, move: 500, remove: 0 }, RING = 420, LEAD = .24; // ms, and LEAD in metres. TOUCH: from the change to the moment the piece meets the floor (house.js)
// Each helper has a colour of its own, so five read as five: light, body and shade of the same lit paper. They say nothing but which is which: the job is on the tag
const PAPER = [['#fff0cf', '#f6cf94', '#dea866'], ['#dcf2ff', '#8ccbf7', '#5798cc'], ['#e0fbe5', '#8fdfad', '#54ad7d'], ['#efe5ff', '#c4a8fa', '#8f70cf'], ['#ffe2d9', '#ff9f88', '#dc6e56']];
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mix = (a, b, u) => a + (b - a) * u, seg = (t, a, d) => clamp((t - a) / d), wave = Math.PI * 2;

// While Ask waits for its answer one hand goes ahead, the scout: it rests on each of the room's pieces in turn, and then in the middle of the room. It shows what was sent, not how far the answer is
const GO = 700, STAY = 1600, STEP = 420, IN = 520;

const CSS = `.helpers { position: absolute; inset: 0; z-index: 60; overflow: hidden; pointer-events: none; }
.helper { position: absolute; left: 0; top: 0; width: 0; height: 0; will-change: transform, opacity; }
.helper .halo { position: absolute; left: -24px; top: -22px; width: 60px; height: 60px; border-radius: 50%; background: radial-gradient(closest-side, var(--p1), color-mix(in srgb, var(--p2) 30%, transparent) 45%, transparent); }
.helper .ring { position: absolute; left: -45px; top: -44px; width: 96px; height: 96px; border-radius: 50%; background: radial-gradient(closest-side, var(--p1), color-mix(in srgb, var(--p2) 75%, transparent) 45%, color-mix(in srgb, var(--p2) 50%, transparent) 72%, transparent); opacity: 0; }
.os .helper .arrow { position: absolute; left: -3px; top: -2px; width: 22px; height: 24px; overflow: visible; filter: drop-shadow(0 2px 3px rgba(2, 3, 8, .6)); transform-origin: 3px 2px; z-index: 1; }
.helper .job { position: absolute; left: 12px; bottom: 4px; height: 22px; padding: 0 8px; border-radius: 8px 8px 8px 2px; background: linear-gradient(180deg, var(--p1), var(--p2)); color: #20160a; font: 650 12px/22px var(--font); letter-spacing: .005em; white-space: nowrap; box-shadow: inset 0 1px 0 rgba(255, 255, 255, .4), 0 4px 12px rgba(2, 3, 8, .5); transform-origin: 0 100%; z-index: 2; }
.helper .ticket { position: absolute; left: -6px; top: 30px; width: 56px; height: 56px; border-radius: 12px; background: linear-gradient(180deg, var(--p1), var(--p2)); box-shadow: 0 8px 18px rgba(2, 3, 8, .55); }
.helper .ticket > * { position: absolute; inset: 3px; width: auto; height: auto; margin: 0; border-radius: 9px; overflow: hidden; display: grid; place-items: center; color: #20160a; } .helper .ticket img { object-fit: cover; filter: brightness(1.15); } .helper .ticket > img { width: calc(100% - 6px); height: calc(100% - 6px); } .helper .ticket > :not(img) img { width: 100%; height: 100%; }
.helper .ticket.chip { left: 4px; top: 32px; width: 36px; height: 36px; border-radius: 50%; background: var(--c); box-shadow: 0 0 0 2px var(--p1), 0 6px 14px rgba(2, 3, 8, .55); }
.other { transition: margin-top .22s cubic-bezier(.16, 1, .3, 1); }
.helper.left .job { left: auto; right: 4px; border-radius: 8px 8px 2px 8px; transform-origin: 100% 100%; } .helper.high .job { bottom: 30px; }
@media (max-width: 699px) { .os .helper .arrow { width: 24px; height: 26px; } .helper .job { height: 25px; padding: 0 9px; font-size: 14.5px; line-height: 25px; } .helper .ticket { left: 0; width: 44px; height: 44px; } .helper .ticket.chip { left: 7px; width: 30px; height: 30px; } }
/* the scout's tag: the piece and its size, on two lines on a phone */
.ahead .job { max-width: min(300px, 62vw); overflow: hidden; text-overflow: ellipsis; } .ahead .job b { font-weight: 650; } .ahead .job span { font-weight: 500; } .ahead .job span::before { content: " · "; color: rgba(32, 22, 10, .55); }
@media (max-width: 699px) { .ahead .job { height: auto; padding: 3px 9px 4px; line-height: 19px; } .ahead .job :is(b, span) { display: block; overflow: hidden; text-overflow: ellipsis; } .ahead .job span::before { content: none; } }
@media (prefers-reduced-motion: reduce) { .helpers { display: none; } }`; // the name above the hand, what it carries below it, where it is going to stand. All of it is drawn K times as big (scale)
const ARROW = (h) => `<svg class="arrow" viewBox="0 0 22 24" aria-hidden="true"><defs><linearGradient id="hp-paper-${h}" x1="0" y1="0" x2=".5" y2="1"><stop offset="0" stop-color="${PAPER[h][0]}"/><stop offset=".55" stop-color="${PAPER[h][1]}"/><stop offset="1" stop-color="${PAPER[h][2]}"/></linearGradient></defs><path d="M3 2v16.9l4.7-4.2 3.2 7 3.1-1.4-3.1-6.9h6.3z" fill="url(#hp-paper-${h})" stroke="#12131b" stroke-width="1.25" stroke-linejoin="round"/></svg>`;

// When everything happens, in ms after the launch. first: the first change can't land before this (its model is still on the way)
export function timetable(jobs, first = 0) {
  const n = Math.min(MOST, jobs.length), at = jobs.map((j, k) => ({ h: k % n, start: k * LAUNCH, there: k * LAUNCH + FLY + k * MORE, commit: 0, free: 0, touch: 0 }));
  at.forEach((a, k) => { const before = k >= n ? at[k - n] : null; if (before) { a.start = before.free; a.there = a.start + HOP; } a.commit = Math.max(k ? at[k - 1].commit + GAP : first, before ? before.free + AGAIN : a.there + AIM + (jobs[k].heavy ? HEAVY : 0)); const kind = jobs[k].kind; a.touch = a.commit + (TOUCH[kind] ?? 0); a.free = a.commit + (kind === 'wall' ? PAINT : kind === 'floor' ? FLOOR : kind === 'move' ? CARRY : DROP); });
  const leave = Math.max(...at.map((a) => a.free)) + LOOK; return { n, at, leave, home: leave + (n - 1) * OUT + HOME };
}

function path(A, B, u, k, back) { // like water from a fountain: it bows outward, away from the line above the lamp
  const dx = B[0] - A[0], dy = B[1] - A[1], l = Math.hypot(dx, dy) || 1, side = Math.abs(dx) < 40 ? (k % 2 ? 1 : -1) : Math.sign(dx), nx = -dy / l, ny = dx / l, o = (Math.sign(nx * side) || 1) * .2 * l * (back ? -1 : 1), cx = A[0] + dx / 2 + nx * o, cy = A[1] + dy / 2 + ny * o, a = (1 - u) * (1 - u), b = 2 * u * (1 - u), c = u * u; return [a * A[0] + b * cx + c * B[0], a * A[1] + b * cy + c * B[1]];
}

// orb: the lamp they come out of. within: the layer over the house. floor(): how far down the free part of the screen goes, in pixels
export function createHands({ orb, within, floor }) {
  if (!document.querySelector('#hands-css')) { const s = document.createElement('style'); s.id = 'hands-css'; s.textContent = CSS; document.head.append(s); }
  let out = null, ahead = null;
  const lift = (last, bright, ms, from) => { orb.animate([{ scale: 1 }, { scale: last ? 1.06 : 1.03 }, { scale: 1 }], { duration: last ? 220 : 120, easing: last ? 'cubic-bezier(.2, .9, .3, 1.18)' : 'cubic-bezier(.16, 1, .3, 1)' }); return orb.animate([{ filter: `brightness(${from})` }, { filter: `brightness(${bright})`, offset: .06 }, { filter: 'brightness(1)' }], { duration: ms, easing: 'ease-out' }); }; // the lamp takes a hand back
  const give = () => orb.animate([{ scale: 1 }, { scale: .96 }, { scale: 1 }], { duration: 160, easing: 'cubic-bezier(.2, .9, .3, 1.18)' }); // and lets one go

  // One hand, while a request is out. pieces: { id, name, size } in the order it visits them. rest: { name, size }, the room itself. It draws when the house draws, which
  // breathes all the while, and has a loop of its own only on its way home. In another room than this one it is not there, and it is born again when the visitor is back
  function scout({ V, room, pieces, rest }) {
    ahead?.end(); const E = V.EASE, small = innerWidth < 700, K = small ? 1.1 : 1.4, layer = document.createElement('div'); layer.className = 'helpers ahead'; layer.setAttribute('aria-hidden', 'true'); layer.innerHTML = `<div class="helper">${'<div class="halo"></div>' + ARROW(0) + '<div class="job"></div>'}</div>`; const el = layer.firstChild, [halo, arrow, tag] = el.children; PAPER[0].forEach((c, k) => el.style.setProperty(`--p${k + 1}`, c)); el.style.opacity = 0; halo.style.opacity = .35; within.append(layer);
    const mid = room.poly.reduce((a, q) => [a[0] + q[0] / room.poly.length, a[1] + q[1] / room.poly.length], [0, 0]), LEG = STAY + STEP, n = pieces.length, there = (k) => GO + k * LEG, now = () => performance.now();
    let start = 0, born = 0, to = 0, left = 0, home = null, at = null, wears = -1, wide = 0, raf = 0, over = false; // start: when the tour began. born: when this hand left the lamp. left: when it began to fade, because the visitor went elsewhere
    const bulb = () => { const b = orb.getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height * .32]; }, keep = ([x, y]) => [clamp(x, 12, innerWidth - 12), clamp(y, 56, Math.max(56, floor() - 8))], gone = new Set();
    const stop = (k) => { if (k < n) try { gone.delete(k); return keep(V.whereIs(pieces[k].id, 1)); } catch { gone.add(k); } return keep(V.spot(room.id, mid[0], 1.2, mid[1])); }; // a piece someone else has taken away: the middle of the room, with no name
    const here = () => (V.focus.level !== 'room' || V.focus.room === room.id) && (born || !V.moving?.()); // it waits for the camera to arrive; a visitor who turns the house does not stop it
    const wear = (k) => { if (wears === k) return; wears = k; const w = k < n ? pieces[k] : rest, b = document.createElement('b'), s = document.createElement('span'); b.textContent = w.name; s.textContent = w.size; tag.replaceChildren(b, s); wide = tag.offsetWidth * K; };
    const leg = (t) => (t < GO ? 0 : Math.min(n, Math.floor((t - GO) / LEG))); // the stop whose turn it is: the one it is at, or has just left
    function pose() { // on the way out of the lamp, at a stop, or between two
      const T = now(), t = T - start, e = T - born; if (e < GO) { const u = E.travel(e / GO), p = path(bulb(), stop(to), u, 0); return { x: p[0], y: p[1], size: mix(.3, 1, E.pop(seg(e, 0, 160))), on: seg(e, 0, 100), tag: 0, k: to }; }
      let k = Math.max(leg(t), to), gone = t - there(k); const bob = 2.5 * Math.sin(wave * T / 1600); if (k < n && gone > STAY) { const u = seg(gone, STAY, STEP), a = stop(k), b = stop(k + 1), p = path(a, b, E.travel(u), k + 1); return { x: p[0], y: p[1] + bob * (1 - u), size: 1, on: 1, tag: 0, k: k + 1 }; }
      const p = stop(k), since = Math.min(gone < 0 ? Infinity : gone, e - GO); return { x: p[0], y: p[1] + bob * seg(since, 0, 200), size: 1, on: 1, tag: E.pop(seg(since, 120, 220)) * (k < n ? 1 - seg(gone, STAY - 120, 120) : 1), k };
    }
    function draw() {
      if (over) return; const T = now(); let s;
      if (home) { const e = T - home.at, u = seg(e, 0, home.ms), p = path(bulb(), [home.from.x, home.from.y], 1 - E.travel(u), 0, true); if (u >= 1) return end(); s = { ...home.from, x: p[0], y: p[1], tag: home.from.tag * (1 - seg(e, 0, 120)), size: mix(home.from.size, .3, seg(e, home.ms - 140, 140)), on: home.from.on * (1 - seg(e, home.ms - 100, 100)) }; }
      else if (!here()) { if (!born) return; left ||= T; const u = seg(T, left, 120); if (at) el.style.opacity = (at.on * (1 - u)).toFixed(3); if (u >= 1) { born = 0; at = null; } return; }
      else { if (left) { left = 0; born = 0; } if (!born) { born = T; start ||= T; const t = T - start + GO; to = T === start ? 0 : Math.min(n, leg(t) + (t - there(leg(t)) > STAY ? 1 : 0)); give(); } s = pose(); }
      at = s; wear(s.k); const turned = s.x + 12 * K + wide > innerWidth - 8 && s.x - 4 * K - wide > 8, slip = turned ? 0 : Math.min(0, innerWidth - 8 - (s.x + 12 * K + wide)) / K; el.classList.toggle('left', turned);
      el.style.opacity = s.on.toFixed(3); el.style.transform = `translate3d(${s.x.toFixed(1)}px, ${s.y.toFixed(1)}px, 0) scale(${(s.size * K).toFixed(3)})`; tag.style.opacity = gone.has(s.k) ? 0 : clamp(s.tag).toFixed(3); tag.style.transform = `translateX(${slip.toFixed(1)}px) scale(${mix(.6, 1, s.tag).toFixed(3)})`;
    }
    const safe = () => { try { draw(); } catch (e) { console.warn(e); end(); } }, drawn = V.onDraw, mine = V.onDraw = () => { drawn?.(); safe(); };
    function end() { if (over) return; over = true; cancelAnimationFrame(raf); clearTimeout(home?.late); layer.remove(); if (V.onDraw === mine) V.onDraw = drawn; if (ahead === me) ahead = null; if (home?.taken) lift(true, 1.12, 900, 1); home?.ok(); }
    const run = () => { if (over) return; safe(); raf = requestAnimationFrame(run); };
    const me = ahead = {
      end, fade() { if (over || home) { if (home) home.taken = false; return end(); } layer.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 120, fill: 'forwards' }).finished.then(end, end); }, // the visitor leaves: it goes out where it is
      home(ms = IN, taken = false) { if (over) return Promise.resolve(); if (home) return home.done; if (!born || !at || left) { end(); if (taken) lift(true, 1.12, 900, 1); return Promise.resolve(); } home = { at: now(), ms, from: at, taken }; home.done = new Promise((ok) => { home.ok = ok; }); home.late = setTimeout(end, ms + 600); run(); return home.done; }, // resolves when it is in the bulb. late: a page nobody looks at draws nothing
      get on() { return !over; },
    };
    V.invalidate(); return me;
  }

  // room: its data. jobs, in the order they land: { kind: wall | floor | add | swap | remove | move, word, pic, colour, id, from, to, lift, was }: lift and was are what
  // the piece stands on, now and before. ready: a promise; nothing lands before it. land(k): the change itself; false when it did not land.
  // → 'home', 'late' (they went home with nothing landed), 'stopped' or 'gone'. Whatever happens, none is left on the page: an error here ends them too
  function play({ V, room, jobs, ready, land }) {
    ahead?.end(); fade(); const E = V.EASE, layer = document.createElement('div'); layer.className = 'helpers'; layer.setAttribute('aria-hidden', 'true'); within.append(layer);
    let plan = timetable(jobs), t = 0, isIn = false, S, free, going = null, raf = 0, shown = 0; let back = 0, gleam = null; const moved = [], refused = new Map(), t0 = performance.now(), stroke = V.stroke(room.id), landed = new Set();
    const small = innerWidth < 700, K = small ? 1.1 : 1.4, CARD = small ? { x: 22, y: 52 } : { x: 22, y: 58 }, CHIP = small ? { x: 22, y: 47 } : { x: 22, y: 50 }, KH = (small ? 25 : 22) * K;
    const crew = Array.from({ length: plan.n }, (_, h) => { const el = document.createElement('div'); el.className = 'helper'; el.innerHTML = `<div class="halo"></div>${ARROW(h)}<div class="job"></div><div class="ticket"></div><div class="ring"></div>`; PAPER[h].forEach((c, k) => el.style.setProperty(`--p${k + 1}`, c)); el.style.opacity = 0; layer.append(el); const [halo, arrow, tag, ticket, ring] = el.children; ring.style.zIndex = -1; return { h, el, halo, arrow, tag, ticket, ring, veil: 1, list: jobs.map((j, k) => k).filter((k) => k % plan.n === h), wears: -1 }; });
    const dress = (c, k) => { if (c.wears === k) return; c.wears = k; const j = jobs[k]; c.tag.textContent = j.word; c.ticket.className = 'ticket' + (j.colour ? ' chip' : ''); c.ticket.style.setProperty('--c', j.colour || ''); c.ticket.innerHTML = j.colour ? '' : j.pic; };

    // ---------- points: read from the house each time, so they bend with it when it is turned ----------
    const look = () => { const b = orb.getBoundingClientRect(); S = [b.left + b.width / 2, b.top + b.height * .32]; free = { x0: 12, x1: innerWidth - 12, y0: 56, y1: floor() - 8 }; }, keep = ([x, y]) => [clamp(x, free.x0, free.x1), clamp(y, free.y0, free.y1)], spot = (x, y, z) => keep(V.spot(room.id, x, y, z));
    const above = (i, up, more = 0) => spot(i.x, (up || 0) + i.h + more, i.z), mid = room.poly.reduce((a, q) => [a[0] + q[0] / room.poly.length, a[1] + q[1] / room.poly.length], [0, 0]);
    function brush(u) { // on the far wall, a little ahead of the edge of the paint, so the colour comes out behind the hand: three strokes, up to 2 m and down to half a metre
      const lead = mix(stroke.min - .1, stroke.max + .1, E.stroke(u)) + LEAD, g = clamp(lead, stroke.min, stroke.max), more = lead - g, { right: [rx, rz], away: [ax, az] } = stroke, p = room.poly; let best = null; p.forEach((a, k) => { const b = p[(k + 1) % p.length], ga = a[0] * rx + a[1] * rz, gb = b[0] * rx + b[1] * rz, s = (g - ga) / (gb - ga); if (!(s >= -.001 && s <= 1.001)) return; const x = mix(a[0], b[0], s), z = mix(a[1], b[1], s), d = x * ax + z * az; if (!best || d > best.d) best = { x, z, d }; });
      return spot(best.x + rx * more, 1.25 - .75 * Math.sin(wave * 3 * u), best.z + rz * more);
    }
    const sweep = (u) => { const { right: [rx, rz], min, max } = stroke, g = mix(-.42, .42, E.stroke(u)) * (max - min); return spot(mid[0] + rx * g, .02, mid[1] + rz * g); };
    const before = (j) => (j.kind === 'wall' ? brush(0) : j.kind === 'floor' ? sweep(0) : j.kind === 'move' || j.kind === 'remove' ? above(j.from, j.was) : above(j.to, j.lift, .35)), after = (j) => (j.kind === 'wall' ? brush(1) : j.kind === 'floor' ? sweep(1) : above(j.to || j.from, j.to ? j.lift : j.was));
    const rest = (k) => (refused.has(k) ? before(jobs[k]) : after(jobs[k]));
    const ride = (j, u, real) => { if (j.kind === 'wall') return brush(real ? Math.max(V.painted(room.id) ?? u, 0) : u); if (j.kind === 'floor') return sweep(u); if (j.kind === 'remove') return before(j); if (real) try { return keep(V.whereIs(j.id, 1)); } catch {} return mixed(before(j), after(j), E.pop(u)); }, mixed = (a, b, u) => [mix(a[0], b[0], u), mix(a[1], b[1], u)];

    // ---------- where a helper is at a moment, and what it is doing there. real: follow the piece as it is drawn; if not, as it will be ----------
    function pose(c, t, real = true) {
      const s = { on: 1, size: 1, tag: 1, ticket: 1, dull: 1, tilt: 0, turn: 0, swing: 0, halo: .35, ring: 1, nod: 0, roll: 0, over: 0, press: 0, k: c.list[0], fast: false }, k0 = c.list[0], bob = 2.5 * Math.sin(wave * t / 1600 + c.h * 1.7), leave = plan.leave + c.h * OUT, launch = plan.at[k0].start; if (t < launch) return null;
      if (t >= leave) { const from = c.last ??= pose(c, leave - 1), e = t - leave, u = E.travel(seg(e, 0, HOME)); if (e >= HOME) return null; const p = path(S, [from.x, from.y], 1 - u, c.h, true), to = (Math.atan2(S[1] - from.y, S[0] - from.x) * 180 / Math.PI + 123.7 + 540) % 360 - 180; return { ...s, k: from.k, x: p[0], y: p[1], fast: true, turn: clamp(to, -35, 35) * E.glide(seg(e, 0, 160)), tag: 1 - seg(e, 0, 120), ticket: jobs[from.k].colour && !refused.has(from.k) ? from.ticket * (1 - seg(e, 0, 160)) : from.ticket, dull: from.dull, size: mix(1, .3, seg(e, HOME - 140, 140)), on: 1 - seg(e, HOME - 100, 100), over: from.over, halo: refused.has(from.k) ? 0 : .35 }; }
      let q = 0; while (q + 1 < c.list.length && t >= plan.at[c.list[q + 1]].start) q++; const k = s.k = c.list[q], j = jobs[k], a = plan.at[k], give = j.kind === 'move' || j.kind === 'remove', paint = j.kind === 'wall' || j.kind === 'floor'; let p;
      if (!q) { const e = t - launch; s.size = mix(.3, 1, E.pop(seg(e, 0, 160))); s.on = seg(e, 0, 100); s.tag = E.pop(seg(e, 120, 220)); s.ticket = E.pop(seg(e, 160, 220)); s.ring = seg(e, 0, RING); } else s.ticket = E.pop(seg(t, a.start, 220));
      if (give) s.ticket = 0; const go = t >= a.commit && (!real || landed.has(k));
      { const e = t - a.there; if (e > 0 && e < RING) s.swing = 7 * Math.sin(wave * e / RING) * (1 - e / RING); } if (paint) s.roll = t < a.free ? E.glide(seg(t, a.commit - AIM, AIM)) : 1 - E.glide(seg(t, a.free, 160));
      if (t < a.there) { s.fast = true; p = path(q ? rest(c.list[q - 1]) : S, before(j), E.travel(seg(t, a.start, a.there - a.start)), c.h); }
      else if (refused.has(k)) { const b = before(j), u = E.glide(seg(t, refused.get(k), 160)); p = [b[0], b[1] + bob * u - (give ? 0 : 6 * (1 - u))]; s.halo = .35 * (1 - u); s.dull = mix(1, .4, u); return { ...s, x: p[0], y: p[1] }; } // refused: its light goes out, and it takes home what it brought
      else if (!go) { const r = paint ? 0 : E.glide(seg(t, a.commit - 120, 120)), b = before(j); p = [b[0], b[1] + bob * (1 - r) * seg(t, a.there, 200) - (give ? 0 : 6 * r)]; if (!paint) s.press = seg(t, a.commit - 60, 60); }
      else if (t < a.free) { const u = (t - a.commit) / (a.free - a.commit); p = ride(j, u, real); if (paint) s.tilt = j.kind === 'wall' ? 5 * Math.cos(wave * 3 * u) : 0; else { s.press = 1; if (!give) p[1] -= 6 * (1 - seg(t, a.commit, 60)); } }
      else { const e = t - a.free, u = E.glide(seg(e, 0, 220)), r = after(j); p = paint ? [r[0] + 12 * u, r[1] + 10 * u + bob * u] : [r[0] - 10 * u, r[1] - 8 * u + bob * u]; if (!paint) s.press = 1 - E.snap(seg(e, 0, 220)); }
      if (!paint && go && t >= a.touch) { const e = t - a.touch, back = (ms) => (e < 60 ? E.glide(e / 60) : 1 - E.snap(seg(e, 60, ms - 60))); p[1] += 5 * K * back(280); s.nod = back(220); s.ring = seg(e, 0, RING); } // contact: the hand gives with the piece, its name nods, and a ring of light goes out once
      if (!paint && !give && t >= a.commit - 40) s.over = seg(t, a.commit - 40, 200); // the picture goes over into the thing
      if (j.kind === 'remove' && t >= a.commit) s.ticket = E.pop(seg(t, a.commit, 220)); // what is taken away goes home with it, as a picture
      return { ...s, x: p[0], y: p[1] };
    }

    const inside = (x, w, m = 6 + .08 * w) => Math.max(m - x, 0) + Math.min(innerWidth - m - w - x, 0); // at the side of the screen a tag slides along its arrow and stays whole
    const box = (c, p, o) => { const w = (c.wide[p.k] ??= (dress(c, p.k), c.tag.offsetWidth)) * K, x = o.left ? p.x - 4 * K - w : p.x + 12 * K; return { x: x + inside(x, w), y: p.y - 4 * K - KH - (o.high ? 26 * K : 0), w, h: KH }; }, over = (a, b) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) + 4) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) + 7);
    // Tags that would lie on each other: decided once, now, from where everyone is going to be
    function seat() {
      const times = []; for (let q = plan.at[0].there - 100; q < plan.leave; q += 45) times.push(q); const where = crew.map((c) => times.map((q) => pose(c, q, false))), carries = (p) => p.ticket > .3 && p.over < .5 && !p.roll; for (const c of crew) c.wide = {};
      // A real visitor's name in this room is never under a helper, nor beside its arrow as if it were theirs: the name steps up over whoever stands there, and the tags are seated clear of it
      const names = [...document.querySelectorAll('.other')].filter((e) => !e.hidden && e.offsetWidth).map((e) => { e.style.marginTop = ''; const b = e.getBoundingClientRect(), n = { x: b.left - 4, y: b.top - 4, w: b.width + 8, h: b.height + 8 }, stands = crew.flatMap((c) => where[c.h].filter((p) => p && !p.fast && jobs[p.k].kind !== 'wall' && p.x > n.x - 52 * K && p.x < n.x + n.w + 8 * K).map((p) => ({ top: p.y - 6 * K - KH, low: p.y + 90 * K }))); let up = 0; for (let more = true; more;) { more = false; for (const p of stands) if (p.top < n.y + n.h - up && p.low > n.y - up) { up = n.y + n.h - p.top + 1; more = true; } } up = Math.min(up, Math.max(0, n.y - 60)); if (up) { e.style.marginTop = -up + 'px'; moved.push(e); } return { ...n, y: n.y - up }; });
      // every way of seating them, four each, and the one where least is covered over the whole flight
      const WAYS = [{}, { left: 1 }, { high: 1 }, { left: 1, high: 1 }], tip = (p) => ({ x: p.x - 2, y: p.y, w: 18 * K, h: 20 * K }), card = (p) => ({ x: p.x - 6 * K, y: p.y + 30 * K, w: 56 * K, h: 56 * K }), boxes = crew.map((c) => WAYS.map((o) => where[c.h].map((p) => p && box(c, p, o)))), alone = boxes.map((l, h) => l.map((bs, o) => (WAYS[o].left ? 200 : 0) + (WAYS[o].high ? 1800 : 0) + bs.reduce((v, b, n) => v + (b ? 12 * Math.abs(b.x - (WAYS[o].left ? where[h][n].x - 4 * K - b.w : where[h][n].x + 12 * K)) + crew.reduce((q, d) => q + (d.h !== h && where[d.h][n] ? 2.5 * over(b, tip(where[d.h][n])) + (carries(where[d.h][n]) ? over(b, card(where[d.h][n])) : 0) : 0), 0) + names.reduce((q, r) => q + (where[h][n].fast ? 0 : 6 * over(b, r)), 0) : 0), 0)));
      const both = (h, o, d, q) => boxes[h][o].reduce((v, b, n) => { const a = b && boxes[d][q][n] && !where[h][n].roll && !where[d][n].roll ? over(b, boxes[d][q][n]) : 0; return v + (a ? 3000 + 1.5 * a : 0); }, 0), pair = crew.map((c) => WAYS.map((_, o) => crew.map((d) => WAYS.map((_, q) => (d.h < c.h ? both(c.h, o, d.h, q) : 0)))));
      let best = { bad: Infinity }; const put = (seats, bad) => { const h = seats.length; if (bad >= best.bad) return; if (h === crew.length) { best = { bad, seats }; return; } WAYS.forEach((_, o) => put([...seats, o], bad + alone[h][o] + seats.reduce((v, q, d) => v + pair[h][o][d][q], 0))); }; put([], 0);
      for (const c of crew) { c.seat = WAYS[best.seats[c.h]]; c.el.classList.toggle('left', !!c.seat.left); c.el.classList.toggle('high', !!c.seat.high); dress(c, c.list[0]); }
    }

    function draw() {
      if (!layer.isConnected) return; look(); layer.t = t; for (const c of crew) {
        let s = going ? null : pose(c, t); if (going) { const f = going.from[c.h], u = seg(t, going.at, going.ms); if (f && u < 1) { const p = going.stay ? [f.x, f.y] : path(S, [f.x, f.y], 1 - E.travel(u), c.h, true); s = { ...f, x: p[0], y: p[1], on: f.on * (going.stay ? 1 - u : 1 - seg(u, .8, .2)), tag: going.stay ? f.tag : f.tag * (1 - seg(u, 0, .3)) }; } }
        if (!s) { c.el.style.opacity = 0; c.now = null; continue; } dress(c, s.k); let vx = 0; if (s.fast && !going) { const p = pose(c, t - 60); vx = p ? (s.x - p.x) / .06 : 0; } c.now = s; const b = box(c, s, c.seat), j = jobs[s.k], big = s.size * K, slip = (b.x - (c.seat.left ? s.x - 4 * K - b.w : s.x + 12 * K)) / K;
        // the name of the one that paints gives way: gone before it meets another, back when it is clear
        const meets = !going && j.kind === 'wall' && t < plan.leave && crew.some((d) => d !== c && [0, 50, 100, 150, 200, 250].some((ms) => { const p = pose(c, t + ms, false), q = pose(d, t + ms, false); if (!p || !q) return false; const a = box(c, p, c.seat), b = box(d, q, d.seat); return over({ x: a.x - 14, y: a.y - 8, w: a.w + 28, h: a.h + 16 }, b) > 0; })); c.veil = clamp(c.veil + (meets ? -1 / 100 : 1 / 160) * (t - (c.t ?? t))); c.t = t; if (!going && j.kind === 'wall' && crew.some((d) => d !== c && d.now && over(b, box(d, d.now, d.seat)) > 0)) c.veil = 0; // a slow frame can bring them together early
        c.el.style.opacity = s.on.toFixed(3); c.el.style.transform = `translate3d(${s.x.toFixed(1)}px, ${s.y.toFixed(1)}px, 0) scale(${big.toFixed(3)})`; c.arrow.style.transform = `rotate(${(s.turn || s.tilt || clamp(vx * .012, -6, 6)).toFixed(1)}deg) scale(${(1 - (j.heavy ? .14 : .1) * s.press).toFixed(3)})`;
        c.tag.style.opacity = (clamp(s.tag) * c.veil).toFixed(3); c.tag.style.transform = `translateX(${slip.toFixed(1)}px) scale(${(mix(.6, 1, s.tag) * (1 + .08 * s.nod)).toFixed(3)})`; c.halo.style.opacity = s.halo.toFixed(3); c.ring.style.opacity = (1 - E.glide(s.ring)).toFixed(3); c.ring.style.transform = `scale(${mix(.6, 1.5, E.glide(s.ring)).toFixed(3)})`;
        let x = 0, y = 0, swell = 1; if (s.roll) { x = -CHIP.x * s.roll; y = -CHIP.y * s.roll; } if (s.over > 0 && s.over < 1) { const u = E.glide(s.over), m = middle(j, landed.has(s.k)); x = ((m[0] - s.x) / big - CARD.x) * u; y = ((m[1] - s.y) / big - CARD.y) * u; swell = 1 + .15 * u; }
        c.ticket.style.opacity = (clamp(s.ticket * 1.4) * s.dull * (1 - s.over)).toFixed(3); c.ticket.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) rotate(${(clamp(-vx * .022, -16, 16) + s.swing * (1 - s.over)).toFixed(1)}deg) scale(${(mix(.3, 1, clamp(s.ticket, 0, 1.2)) * swell).toFixed(3)})`;
      }
      const home = crew.filter((c) => t >= plan.leave + c.h * OUT + HOME - 20).length; if (!going && home > back) { back = home; gleam?.cancel(); gleam = lift(home === crew.length, 1 + .12 * home, 900, 1 + .12 * (home - 1)); } // each one that comes in makes the lamp a little brighter
    }
    const middle = (j, real) => { if (real) try { return V.whereIs(j.id, .5); } catch {} return V.spot(room.id, j.to.x, (j.lift || 0) + .35 + j.to.h / 2, j.to.z); };
    return new Promise((ok, no) => {
      const drawn = V.onDraw, mine = V.onDraw = () => { drawn?.(); if (out === me) try { draw(); } catch (e) { me.end(e); } }; // when the house draws, they are placed again after it, so a helper is never a frame behind what it rides on
      const me = out = { recall(ms, stay, why) { if (going || out !== me) return; look(); going = { at: t, ms, stay, why, from: crew.map((c) => c.now) }; }, end(how) { if (out !== me) return; out = null; V.settleLater?.(false); cancelAnimationFrame(raf); layer.remove(); for (const e of moved) e.style.marginTop = ''; if (V.onDraw === mine) V.onDraw = drawn; if (how instanceof Error) no(how); else ok(how); } };
      V.settleLater?.(true); ready.then(() => { isIn = true; }, (e) => { if (out !== me) return; me.recall(320, false, e instanceof Error ? e : new Error(String(e))); }); try { look(); seat(); } catch (e) { return me.end(e); } give();
      const tick = () => { try { step(); } catch (e) { me.end(e instanceof Error ? e : new Error(String(e))); } }, step = () => { // the only loop, and it ends with the last helper
        if (out !== me) return; t = performance.now() - t0; if (going) { if (t >= going.at + going.ms) return me.end(going.why); } else {
          if (!isIn && t > plan.at[0].commit - 130) { if (t > LATE) me.recall(320, false, 'late'); else plan = timetable(jobs, t + 130); }
          if (isIn) for (let k = shown; k < jobs.length && t >= plan.at[k].commit; k++) { shown = k + 1; if (land(k, { ...stroke, ms: PAINT }) === false) refused.set(k, t); else landed.add(k); if (out !== me || going) break; }
          if (out !== me) return;
          if (t >= plan.home) return me.end('home'); }
        draw(); raf = requestAnimationFrame(tick);
      }; raf = requestAnimationFrame(tick);
    });
  }
  const fade = () => { ahead?.fade(); out?.recall(120, true, 'gone'); }; // the visitor leaves the room: they go out where they are, and lamp.js lands the rest
  const recall = () => out?.recall(320, false, 'stopped'); // Stop: they fly back to the lamp from where they are
  return { play, scout, fade, recall, get on() { return !!out; } };
}
