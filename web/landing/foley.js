// The sound of the landing film (docs/design/19-sound.md). It has no clock of its own: the page tells it where the film is, every time a frame is drawn, and it plays what lies between there and the last place.
// So it follows the scroll bar as the picture does: faster, slower, held, or backwards. Everything is made in code, here and in sound.js.
//   one-shots   a line drawn, a knock for a box, a lamp: when the film passes them, each kind no oftener than its own gap in real time. What comes too thick is left out, never queued
//   a held sound the shimmer of dots: every frame says how loud, and with no frame it fades by itself. Nothing low is held and nothing climbs:
//               the pull-back had two gliding notes and wind, and the lamps a long low hum, and together they sounded like a car
//   a cut       the film jumps: everything stops within 50 ms and nothing in between is played
import { air, band, cents, lamp, strike, sweep, thump, tine, wide } from '../sound.js';

const JUMP = 700, KEEP = 4, TOUCH = 156; // JUMP: ms of film in one frame that is a cut, not a move. KEEP: voices left to the hand. TOUCH: a piece in the film meets the floor this long after it appears
const GAP = { dot: 62, line: 130, box: 60, room: 150, thing: 85, lamp: 85, off: 110 }; // ms of real time between two of a kind
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));

// marks: film.js, when each thing happens. engine(): the engine, or nothing while there is no sound
export function createScore(marks, engine, wake = () => {}) {
  const { T, dots } = marks; let was = null, e = null, on = null, clock = 0, last = {}; const heard = {}, panOf = (t) => -.45 + .9 * clamp((t - T.look) / (T.over - T.look)); // the sweep goes from left to right, and so does what it finds
  const note = (k) => { heard[k] = (heard[k] || 0) + 1; }, may = (k, now) => { if ((now - (last[k] ?? -9)) * 1000 < GAP[k]) return false; last[k] = now; return true; };
  // the one-shots, in the film's order: [ms of film, what to play(engine, when), its kind (for the gap)]
  const film = (o) => ({ ...o, out: e.film, keep: KEEP }), list = [];
  const add = (t, kind, play) => list.push({ t, kind, play });
  add(T.wake, 'wake', (n) => tine(e, n, film({ f: 587.3, level: .05, decay: .7, bright: .1, soft: .012 }))); // the phone's screen comes on
  for (const [t, ms] of marks.lines) add(t, 'line', (n, pace) => { const len = clamp(ms / 1000 / pace, .12, .7), pan = panOf(t); sweep(e, n, film({ from: 1500, to: 2900, len, level: .13, q: 2.2, peak: .5, pan })); tine(e, n + len, film({ f: 1174.7 * wide(e, 8), level: .026, decay: .3, bright: .1, pan })); }); // a pencil along a ruler, and it stops
  for (const [t, size, side] of marks.boxes) add(t, 'box', (n) => strike(e, n, film({ f: 520 * (.5 / clamp(size, .05, 2)) ** .22 * wide(e, 15), level: .15, hz: 2000, pan: side * .5 }))); // a small knock: the box closes on the piece, and a big piece is lower
  add(T.snap, 'snap', (n) => { thump(e, n, film({ f: 112, level: .15, decay: .2 })); tine(e, n + .02, film({ f: 440, level: .05, decay: 1, bright: .12 })); }); // the cloud becomes planes
  marks.tags.forEach((t, k) => add(t, 'tag', (n) => strike(e, n, film({ f: 1250 + 130 * k, level: .05, modes: [[1, 1, .03]], hz: 3600 }))));
  [587.3, 740, 880, 1174.7, 1480].forEach((f, k) => add(T.pull + 250 + 420 * k, 'rise', (n) => tine(e, n, film({ f, level: .034 - .003 * k, decay: 1.3, bright: .1, soft: .01, pan: k % 2 ? .3 : -.3 })))); // the camera climbs: five small bells, one after another
  for (const t of marks.rooms) add(t, 'room', (n) => sweep(e, n, film({ from: 1300, to: 2300, len: .2, level: .03, q: 2.2, peak: .5 }))); // each room is drawn on the floor
  for (const t of marks.slabs) add(t + 200, 'slab', (n) => thump(e, n, film({ f: 88, level: .13, decay: .26 }))); // a floor is laid above
  add(T.walls, 'walls', (n) => thump(e, n, film({ f: 132, level: .1, decay: .16, felt: 1 }))); // the walls stand
  for (const [t, size] of marks.things) add(t + TOUCH, 'thing', (n) => thump(e, n, film({ f: 150 * (.5 / clamp(size, .05, 2)) ** .2 * wide(e, 60), level: .12, decay: .1, felt: 1, pan: e.rand() * .8 - .4 }))); // the furniture comes down
  marks.lamps.forEach((t, k) => add(t, 'lamp', (n) => lamp(e, n, film({ glow: .15, n: k, last: k === marks.lamps.length - 1, pan: k === marks.lamps.length - 1 ? 0 : .5 * Math.sin(k * 2.4) }))));
  list.sort((a, b) => a.t - b.t);
  const below = (a, t) => { let lo = 0, hi = a.length; while (lo < hi) { const m = (lo + hi) >> 1; if (a[m] <= t) lo = m + 1; else hi = m; } return lo; };

  // the held sound. It ends by itself 0.2 s after the last frame that asked for it, so nothing hangs when the film does
  function begin() {
    const g = e.ctx.createGain(), n = air(e), hiss = band(e, 'bandpass', 5200, .8); g.gain.value = 0; n.connect(hiss).connect(g).connect(e.film); n.start(e.now(), e.rand()); on = { for: e, bus: e.film, src: [n], hiss, shimmer: g.gain };
  }
  const drop = () => { if (!on) return; for (const s of on.src) try { s.stop(on.for.now() + .1); } catch {} on = null; }, set = (p, v, now, go = .2, tail = .16) => { p.cancelScheduledValues(now); p.setTargetAtTime(v, now, .05); p.setTargetAtTime(0, now + go, tail); };
  function cut() { was = null; drop(); engine()?.cut('film'); }
  function at(t) { // the film is at t
    const now0 = engine(); if (!now0) { drop(); was = e = null; return; } if (t === was) return; if (now0 !== e) { drop(); e = now0; clock = 0; last = {}; } wake(); const now = e.now(), from = was; was = t; if (from === null) { clock = now; return; }
    const d = t - from; if (Math.abs(d) > JUMP) { cut(); was = t; clock = now; return; } if (on && on.bus !== e.film) drop(); if (!on) begin();
    const dt = clamp(now - clock, .004, .1), pace = clamp(Math.abs(d) / 1000 / dt, .2, 6), back = d < 0; clock = now;
    // the dots: how many were found in this frame, in real time. The shimmer is all of them, the ticks a few
    const n = Math.abs(below(dots, t) - below(dots, from)), rate = n / dt, much = clamp(Math.sqrt(rate / 9000)); set(on.shimmer, (back ? .015 : .03) * much, now); on.hiss.frequency.setTargetAtTime(4300 + 1500 * clamp((t - T.look) / (T.over - T.look)), now, .1);
    if (n && e.rand() < 1 - Math.exp(-n / 70) && may('dot', now)) { note('dot'); const p = [0, 200, 500, 700, 1000, 1200][e.rand() * 6 | 0]; strike(e, now + .008 + e.rand() * .02, film({ f: 1760 * cents(p) * wide(e, 12), level: (back ? .018 : .042) * (.5 + .7 * e.rand()), modes: [[1, 1, .03], [2.7, .2, .012]], drop: .02, click: .12, hz: 6000, pan: panOf(t) + e.rand() * .3 - .15 })); }
    if (back) { for (const l of marks.lamps) if (l + 110 <= from && l + 110 > t && may('off', now)) { note('off'); strike(e, now + .008, film({ f: 900 * wide(e, 60), level: .035, modes: [[1, 1, .02]], click: .6, hz: 1800 })); } return; } // backwards the lamps go out, and nothing else is played in reverse
    for (let k = below(list.at_ ??= list.map((x) => x.t), from); k < list.length && list[k].t <= t; k++) { const x = list[k]; if (GAP[x.kind] && !may(x.kind, now)) continue; note(x.kind); x.play(now + .008, pace); }
  }
  return { at, cut, heard, get list() { return list.map(({ t, kind, play }) => ({ t: Math.round(t), kind, play })); } };
}
