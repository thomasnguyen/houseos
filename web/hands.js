// The lamp sends out its hands. An answer from Ask is set down by several helpers at once, unless less motion is asked for. A helper is a small piece of the lamp's own
// light: an arrow of lit paper with its job on a tag (Sofa, Rug, Walls), never a name. A real visitor is a dot and a name in a dark pill (share.js).
// They are born in the lamp's bulb and go back into it. Nothing is decided here: lamp.js lands each change in the answer's own order, one land() each, when
// this file's clock says so, and house.js plays it as it always does. A helper only rides on what the house draws, so where it points is always true.
const LAUNCH = 70, FLY = 700, MORE = 40, AIM = 140, GAP = 240, DROP = 360, PAINT = 1100, FLOOR = 600, CARRY = 500, LOOK = 380, HOME = 520, OUT = 50, HOP = 360, AGAIN = 460, MOST = 5, LATE = 8000; // ms
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mix = (a, b, u) => a + (b - a) * u, seg = (t, a, d) => clamp((t - a) / d), wave = Math.PI * 2;

const CSS = `.helpers { position: absolute; inset: 0; z-index: 60; overflow: hidden; pointer-events: none; }
.helper { position: absolute; left: 0; top: 0; width: 0; height: 0; will-change: transform, opacity; }
.helper .halo { position: absolute; left: -24px; top: -22px; width: 60px; height: 60px; border-radius: 50%; background: radial-gradient(closest-side, rgba(255, 213, 150, .5), rgba(255, 192, 112, .16) 48%, rgba(255, 192, 112, 0)); }
.os .helper .arrow { position: absolute; left: -3px; top: -2px; width: 22px; height: 24px; overflow: visible; filter: drop-shadow(0 2px 3px rgba(2, 3, 8, .6)); transform-origin: 3px 2px; }
.helper .job { position: absolute; left: 13px; top: 19px; height: 22px; padding: 0 8px; border-radius: 2px 8px 8px 8px; background: linear-gradient(180deg, #fff0cf, #f6cf94); color: #20160a; font: 650 12px/22px var(--font); letter-spacing: .005em; white-space: nowrap; box-shadow: inset 0 1px 0 rgba(255, 255, 255, .4), 0 4px 12px rgba(2, 3, 8, .5); transform-origin: 0 0; }
.helper .ticket { position: absolute; left: 15px; top: 46px; width: 40px; height: 40px; border-radius: 10px; overflow: hidden; background: rgba(13, 14, 22, .92); box-shadow: 0 0 0 1px rgba(244, 234, 217, .18), 0 6px 14px rgba(2, 3, 8, .55); transform-origin: 50% -6px; }
.helper .ticket > * { position: absolute; inset: 0; width: 100%; height: 100%; margin: 0; border-radius: inherit; display: grid; place-items: center; color: #f4ead9; } .helper .ticket img { width: 100%; height: 100%; object-fit: cover; }
.helper .ticket.chip { left: 20px; width: 30px; height: 30px; border-radius: 50%; background: var(--c); box-shadow: 0 0 0 1.5px #f4ead9, 0 6px 14px rgba(2, 3, 8, .55); }
.other { transition: margin-top .22s cubic-bezier(.16, 1, .3, 1); }
.helper.low .job { margin-top: 26px; } .helper.low .ticket { margin-top: 26px; }
@media (max-width: 699px) { .os .helper .arrow { width: 24px; height: 26px; } .helper .job { left: 14px; top: 20px; height: 25px; padding: 0 9px; font-size: 14.5px; line-height: 25px; } .helper .ticket { left: 16px; top: 50px; width: 36px; height: 36px; border-radius: 9px; } .helper .ticket.chip { left: 20px; width: 28px; height: 28px; } }
.helper.left .job { left: auto; right: 6px; border-radius: 8px 2px 8px 8px; transform-origin: 100% 0; } .helper.left .ticket, .helper.left .ticket.chip { left: auto; right: 8px; }
@media (prefers-reduced-motion: reduce) { .helpers { display: none; } }`; // on a phone they are bigger than on a desk, not smaller: a filmed phone is shown at three quarters of its size
const ARROW = '<svg class="arrow" viewBox="0 0 22 24" aria-hidden="true"><defs><linearGradient id="hp-paper" x1="0" y1="0" x2=".5" y2="1"><stop offset="0" stop-color="#fff6de"/><stop offset=".55" stop-color="#f6cf94"/><stop offset="1" stop-color="#dea866"/></linearGradient></defs><path d="M3 2v16.9l4.7-4.2 3.2 7 3.1-1.4-3.1-6.9h6.3z" fill="url(#hp-paper)" stroke="#12131b" stroke-width="1.25" stroke-linejoin="round"/></svg>';

// When everything happens, in ms after the launch. first: the first change can't land before this (its model is still on the way)
export function timetable(jobs, first = 0) {
  const n = Math.min(MOST, jobs.length), at = jobs.map((j, k) => ({ h: k % n, start: k * LAUNCH, there: k * LAUNCH + FLY + k * MORE, commit: 0, free: 0 }));
  at.forEach((a, k) => { const before = k >= n ? at[k - n] : null; if (before) { a.start = before.free; a.there = a.start + HOP; } a.commit = Math.max(k ? at[k - 1].commit + GAP : first, before ? before.free + AGAIN : a.there + AIM); const kind = jobs[k].kind; a.free = a.commit + (kind === 'wall' ? PAINT : kind === 'floor' ? FLOOR : kind === 'move' ? CARRY : DROP); });
  const leave = Math.max(...at.map((a) => a.free)) + LOOK; return { n, at, leave, home: leave + (n - 1) * OUT + HOME };
}

// orb: the lamp they come out of. within: the layer over the house. floor(): how far down the free part of the screen goes, in pixels
export function createHands({ orb, within, floor }) {
  if (!document.querySelector('#hands-css')) { const s = document.createElement('style'); s.id = 'hands-css'; s.textContent = CSS; document.head.append(s); }
  let out = null;

  // room: its data. jobs, in the order they land: { kind: wall | floor | add | swap | remove | move, word, pic, colour, id, from, to, lift, was }: lift and was are what
  // the piece stands on, now and before. ready: a promise; nothing lands before it. land(k): the change itself; false when it did not land.
  // → 'home', 'late' (they went home with nothing landed), 'stopped' or 'gone'. Whatever happens, none is left on the page: an error here ends them too
  function play({ V, room, jobs, ready, land }) {
    fade(); const E = V.EASE, layer = document.createElement('div'); layer.className = 'helpers'; layer.setAttribute('aria-hidden', 'true'); within.append(layer);
    let plan = timetable(jobs), t = 0, isIn = false, S, free, going = null, raf = 0, shown = 0; const moved = [], refused = new Map(), t0 = performance.now(), stroke = V.stroke(room.id), landed = new Set();
    const crew = Array.from({ length: plan.n }, (_, h) => { const el = document.createElement('div'); el.className = 'helper'; el.innerHTML = `<div class="halo"></div>${ARROW}<div class="job"></div><div class="ticket"></div>`; el.style.opacity = 0; layer.append(el); const [halo, arrow, tag, ticket] = el.children; return { h, el, halo, arrow, tag, ticket, list: jobs.map((j, k) => k).filter((k) => k % plan.n === h), wears: -1 }; });
    const dress = (c, k) => { if (c.wears === k) return; c.wears = k; const j = jobs[k]; c.tag.textContent = j.word; c.ticket.className = 'ticket' + (j.colour ? ' chip' : ''); c.ticket.style.setProperty('--c', j.colour || ''); c.ticket.innerHTML = j.colour ? '' : j.pic; };

    // ---------- points: read from the house each time, so they bend with it when it is turned ----------
    const look = () => { const b = orb.getBoundingClientRect(); S = [b.left + b.width / 2, b.top + b.height * .32]; free = { x0: 12, x1: innerWidth - 12, y0: 56, y1: floor() - 8 }; }, keep = ([x, y]) => [clamp(x, free.x0, free.x1), clamp(y, free.y0, free.y1)], spot = (x, y, z) => keep(V.spot(room.id, x, y, z));
    const above = (i, up, more = 0) => spot(i.x, (up || 0) + i.h + more, i.z), mid = room.poly.reduce((a, q) => [a[0] + q[0] / room.poly.length, a[1] + q[1] / room.poly.length], [0, 0]);
    function brush(u) { // on the far wall, where the edge of the paint meets it: three strokes, up to 2 m and down to half a metre
      const F = E.stroke(u), g = mix(stroke.min, stroke.max, F), { right: [rx, rz], away: [ax, az] } = stroke, p = room.poly; let best = null; p.forEach((a, k) => { const b = p[(k + 1) % p.length], ga = a[0] * rx + a[1] * rz, gb = b[0] * rx + b[1] * rz, s = (g - ga) / (gb - ga); if (!(s >= -.001 && s <= 1.001)) return; const x = mix(a[0], b[0], s), z = mix(a[1], b[1], s), d = x * ax + z * az; if (!best || d > best.d) best = { x, z, d }; });
      return spot(best.x, 1.25 - .75 * Math.sin(wave * 3 * u), best.z);
    }
    const sweep = (u) => { const { right: [rx, rz], min, max } = stroke, g = mix(-.42, .42, E.stroke(u)) * (max - min); return spot(mid[0] + rx * g, .02, mid[1] + rz * g); };
    const before = (j) => (j.kind === 'wall' ? brush(0) : j.kind === 'floor' ? sweep(0) : j.kind === 'move' || j.kind === 'remove' ? above(j.from, j.was) : above(j.to, j.lift, .35)), after = (j) => (j.kind === 'wall' ? brush(1) : j.kind === 'floor' ? sweep(1) : above(j.to || j.from, j.to ? j.lift : j.was));
    const rest = (k) => (refused.has(k) ? before(jobs[k]) : after(jobs[k]));
    const ride = (j, u, real) => { if (j.kind === 'wall') return brush(real ? Math.max(V.painted(room.id) ?? u, 0) : u); if (j.kind === 'floor') return sweep(u); if (j.kind === 'remove') return before(j); if (real) try { return keep(V.whereIs(j.id, 1)); } catch {} return mixed(before(j), after(j), E.pop(u)); }, mixed = (a, b, u) => [mix(a[0], b[0], u), mix(a[1], b[1], u)];
    function path(A, B, u, k, back) { // like water from a fountain: it bows outward, away from the line above the lamp
      const dx = B[0] - A[0], dy = B[1] - A[1], l = Math.hypot(dx, dy) || 1, side = Math.abs(dx) < 40 ? (k % 2 ? 1 : -1) : Math.sign(dx), nx = -dy / l, ny = dx / l, o = (Math.sign(nx * side) || 1) * .2 * l * (back ? -1 : 1), cx = A[0] + dx / 2 + nx * o, cy = A[1] + dy / 2 + ny * o, a = (1 - u) * (1 - u), b = 2 * u * (1 - u), c = u * u; return [a * A[0] + b * cx + c * B[0], a * A[1] + b * cy + c * B[1]];
    }

    // ---------- where a helper is at a moment, and what it is doing there. real: follow the piece as it is drawn; if not, as it will be ----------
    function pose(c, t, real = true) {
      const s = { on: 1, size: 1, tag: 1, ticket: 1, dull: 1, tilt: 0, halo: .8, flare: 1, press: 0, k: c.list[0], fast: false }, k0 = c.list[0], bob = 2.5 * Math.sin(wave * t / 1600 + c.h * 1.7), leave = plan.leave + c.h * OUT, launch = plan.at[k0].start; if (t < launch) return null;
      if (t >= leave) { const from = c.last ??= pose(c, leave - 1), e = t - leave, u = E.travel(seg(e, 0, HOME)); if (e >= HOME) return null; const p = path(S, [from.x, from.y], 1 - u, c.h, true); return { ...s, k: from.k, x: p[0], y: p[1], fast: true, tag: 1 - seg(e, 0, 120), ticket: from.ticket, dull: from.dull, size: mix(1, .3, seg(e, HOME - 140, 140)), on: 1 - seg(e, HOME - 100, 100), halo: refused.has(from.k) ? 0 : .9 }; }
      let q = 0; while (q + 1 < c.list.length && t >= plan.at[c.list[q + 1]].start) q++; const k = s.k = c.list[q], j = jobs[k], a = plan.at[k], give = j.kind === 'move' || j.kind === 'remove', paint = j.kind === 'wall' || j.kind === 'floor'; let p;
      if (!q) { const e = t - launch; s.size = mix(.3, 1, E.pop(seg(e, 0, 160))); s.on = seg(e, 0, 100); s.tag = E.pop(seg(e, 120, 220)); s.ticket = E.pop(seg(e, 160, 220)); } else s.ticket = E.pop(seg(t, a.start, 220));
      if (give) s.ticket = 0; const go = t >= a.commit && (!real || landed.has(k));
      if (t < a.there) { s.fast = true; p = path(q ? rest(c.list[q - 1]) : S, before(j), E.travel(seg(t, a.start, a.there - a.start)), c.h); }
      else if (refused.has(k)) { const b = before(j), u = E.glide(seg(t, refused.get(k), 160)); p = [b[0], b[1] + bob * u - (give ? 0 : 6 * (1 - u))]; s.halo = .8 * (1 - u); s.dull = mix(1, .4, u); return { ...s, x: p[0], y: p[1] }; } // refused: its light goes out, and it takes home what it brought
      else if (!go) { const r = paint ? 0 : E.glide(seg(t, a.commit - 120, 120)), b = before(j); p = [b[0], b[1] + bob * (1 - r) * seg(t, a.there, 200) - (give ? 0 : 6 * r)]; if (!paint) s.press = seg(t, a.commit - 60, 60); }
      else if (t < a.free) { const u = (t - a.commit) / (a.free - a.commit); p = ride(j, u, real); s.halo = 1; if (paint) s.tilt = j.kind === 'wall' ? 5 * Math.cos(wave * 3 * u) : 0; else { s.press = 1; if (!give) p[1] -= 6 * (1 - seg(t, a.commit, 60)); } }
      else { const e = t - a.free, u = E.glide(seg(e, 0, 220)), r = after(j); p = paint ? [r[0] + 12 * u, r[1] + 10 * u + bob * u] : [r[0] - 10 * u, r[1] - 8 * u + bob * u]; if (!paint) { s.press = 1 - E.snap(seg(e, 0, 220)); const f = E.glide(seg(e, 0, 360)); s.flare = mix(1.7, 1, f); s.halo = mix(1, .6, f); } }
      if (!paint && !give && t >= a.commit - 20) s.ticket = 1 - E.glide(seg(t, a.commit - 20, 140)); if (j.kind === 'remove' && t >= a.commit) s.ticket = E.pop(seg(t, a.commit, 220)); // what is taken away goes home with it, as a picture
      return { ...s, x: p[0], y: p[1] };
    }

    const inside = (x, w) => Math.max(6 - x, 0) + Math.min(innerWidth - 6 - w - x, 0); // at the side of the screen a tag slides along its arrow and stays whole
    // Tags that would lie on each other: decided once, now, from where everyone is going to be
    function seat() {
      const phone = innerWidth < 700, H = phone ? 25 : 22, X = phone ? 14 : 13, Y = phone ? 20 : 19, times = []; for (let q = plan.at[0].there - 100; q < plan.leave; q += 70) times.push(q); const where = crew.map((c) => times.map((q) => pose(c, q, false)));
      const box = (c, p, o) => { const w = c.wide[p.k] ??= (dress(c, p.k), c.tag.offsetWidth); const x = o.left ? p.x - 6 - w : p.x + X; return { x: x + inside(x, w), y: p.y + Y + (o.low ? 26 : 0), w, h: H }; }, over = (a, b) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) + 4) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) + 3); for (const c of crew) c.wide = {};
      // A real visitor's name in this room is never under a helper, nor beside its arrow as if it were theirs: the name steps up over whoever stands there, and the tags are seated clear of it
      const names = [...document.querySelectorAll('.other')].filter((e) => !e.hidden && e.offsetWidth).map((e) => { e.style.marginTop = ''; const b = e.getBoundingClientRect(), n = { x: b.left - 4, y: b.top - 4, w: b.width + 8, h: b.height + 8 }, stands = crew.flatMap((c) => where[c.h].filter((p) => p && !p.fast && jobs[p.k].kind !== 'wall' && p.x > n.x - 24 && p.x < n.x + n.w + 4)); let up = 0; for (let more = true; more;) { more = false; for (const p of stands) if (p.y < n.y + n.h - up + 8 && p.y > n.y - up - 34) { up = n.y + n.h - p.y + 9; more = true; } } up = Math.min(up, Math.max(0, n.y - 60)); if (up) { e.style.marginTop = -up + 'px'; moved.push(e); } return { ...n, y: n.y - up }; });
      // every way of seating them, four each, and the one where least is covered over the whole flight
      const WAYS = [{}, { left: 1 }, { low: 1 }, { left: 1, low: 1 }], tip = (p) => ({ x: p.x - 2, y: p.y, w: 18, h: 20 }), boxes = crew.map((c) => WAYS.map((o) => where[c.h].map((p) => p && box(c, p, o)))), alone = boxes.map((l, h) => l.map((bs, o) => (WAYS[o].left ? 200 : 0) + (WAYS[o].low ? 1800 : 0) + bs.reduce((v, b, n) => v + (b ? 12 * Math.abs(b.x - (WAYS[o].left ? where[h][n].x - 6 - b.w : where[h][n].x + X)) + crew.reduce((q, d) => q + (d.h !== h && where[d.h][n] ? 2.5 * over(b, tip(where[d.h][n])) : 0), 0) + names.reduce((q, r) => q + (where[h][n].fast ? 0 : 6 * (over(b, r) + over({ x: b.x, y: b.y + H, w: b.w, h: 44 }, r))), 0) : 0), 0)));
      const both = (h, o, d, q) => boxes[h][o].reduce((v, b, n) => v + (b && boxes[d][q][n] ? 1.5 * over(b, boxes[d][q][n]) : 0), 0), pair = crew.map((c) => WAYS.map((_, o) => crew.map((d) => WAYS.map((_, q) => (d.h < c.h ? both(c.h, o, d.h, q) : 0)))));
      let best = { bad: Infinity }; const put = (seats, bad) => { const h = seats.length; if (bad >= best.bad) return; if (h === crew.length) { best = { bad, seats }; return; } WAYS.forEach((_, o) => put([...seats, o], bad + alone[h][o] + seats.reduce((v, q, d) => v + pair[h][o][d][q], 0))); }; put([], 0);
      for (const c of crew) { c.seat = WAYS[best.seats[c.h]]; c.el.classList.toggle('left', !!c.seat.left); c.el.classList.toggle('low', !!c.seat.low); dress(c, c.list[0]); }
    }

    function draw() {
      if (!layer.isConnected) return; look(); layer.t = t; for (const c of crew) {
        let s = going ? null : pose(c, t); if (going) { const f = going.from[c.h], u = seg(t, going.at, going.ms); if (f && u < 1) { const p = going.stay ? [f.x, f.y] : path(S, [f.x, f.y], 1 - E.travel(u), c.h, true); s = { ...f, x: p[0], y: p[1], on: f.on * (going.stay ? 1 - u : 1 - seg(u, .8, .2)), tag: going.stay ? f.tag : f.tag * (1 - seg(u, 0, .3)) }; } }
        if (!s) { c.el.style.opacity = 0; c.now = null; continue; } dress(c, s.k); let vx = 0; if (s.fast && !going) { const p = pose(c, t - 60); vx = p ? (s.x - p.x) / .06 : 0; } c.now = s; const w = c.wide[s.k], x0 = c.seat.left ? s.x - 6 - w : s.x + (innerWidth < 700 ? 14 : 13), slip = inside(x0, w).toFixed(1);
        c.el.style.opacity = s.on.toFixed(3); c.el.style.transform = `translate3d(${s.x.toFixed(1)}px, ${s.y.toFixed(1)}px, 0) scale(${s.size.toFixed(3)})`; c.arrow.style.transform = `rotate(${(s.tilt || clamp(vx * .012, -6, 6)).toFixed(1)}deg) scale(${(1 - .1 * s.press).toFixed(3)})`;
        c.tag.style.opacity = clamp(s.tag).toFixed(3); c.tag.style.transform = `translateX(${slip}px) scale(${mix(.6, 1, s.tag).toFixed(3)})`; c.ticket.style.opacity = (clamp(s.ticket * 1.4) * s.dull).toFixed(3); c.ticket.style.transform = `translateX(${slip}px) rotate(${clamp(-vx * .022, -16, 16).toFixed(1)}deg) scale(${mix(.3, 1, clamp(s.ticket, 0, 1.2)).toFixed(3)})`; c.halo.style.opacity = s.halo.toFixed(3); c.halo.style.transform = `scale(${s.flare.toFixed(3)})`;
      }
    }
    return new Promise((ok, no) => {
      const drawn = V.onDraw, mine = V.onDraw = () => { drawn?.(); if (out === me) try { draw(); } catch (e) { me.end(e); } }; // when the house draws, they are placed again after it, so a helper is never a frame behind what it rides on
      const me = out = { recall(ms, stay, why) { if (going || out !== me) return; look(); going = { at: t, ms, stay, why, from: crew.map((c) => c.now) }; }, end(how) { if (out !== me) return; out = null; cancelAnimationFrame(raf); layer.remove(); for (const e of moved) e.style.marginTop = ''; if (V.onDraw === mine) V.onDraw = drawn; if (how instanceof Error) no(how); else ok(how); } };
      ready.then(() => { isIn = true; }, (e) => { if (out !== me) return; me.recall(320, false, e instanceof Error ? e : new Error(String(e))); }); try { look(); seat(); } catch (e) { return me.end(e); } orb.animate([{ scale: 1 }, { scale: .96 }, { scale: 1 }], { duration: 160, easing: 'cubic-bezier(.2, .9, .3, 1.18)' });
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
  const fade = () => out?.recall(120, true, 'gone'); // the visitor leaves the room: they go out where they are, and lamp.js lands the rest
  const recall = () => out?.recall(320, false, 'stopped'); // Stop: they fly back to the lamp from where they are
  return { play, fade, recall, get on() { return !!out; } };
}
