// The sound of the landing film (docs/design/19-sound.md). It has no clock of its own: the page tells it where the film is, every time a frame is drawn, and it plays what lies between there and the last place.
// So it follows the scroll bar as the picture does: faster, slower, held, or backwards. Everything is made in code, here and in sound.js.
//   one-shots   a line drawn, a knock for a box, a lamp: when the film passes them, each kind no oftener than its own gap in real time. What comes too thick is left out, never queued
//   held sounds the shimmer of dots, the rise of the pull-back, the room's own air: every frame says how loud, and with no frame they fade by themselves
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
  add(T.lower, 'lower', (n) => sweep(e, n, film({ from: 700, to: 220, len: .55, level: .08 }))); // the phone goes down and out
  for (const t of marks.rooms) add(t, 'room', (n) => sweep(e, n, film({ from: 1300, to: 2300, len: .2, level: .07, q: 2.2, peak: .5 }))); // each room is drawn on the floor
  for (const t of marks.slabs) add(t + 200, 'slab', (n) => thump(e, n, film({ f: 88, level: .13, decay: .26 }))); // a floor is laid above
  add(T.walls, 'walls', (n) => sweep(e, n, film({ from: 220, to: 800, len: .4, level: .11, q: .7, peak: .6 })));
  for (const [t, size] of marks.things) add(t + TOUCH, 'thing', (n) => thump(e, n, film({ f: 150 * (.5 / clamp(size, .05, 2)) ** .2 * wide(e, 60), level: .12, decay: .1, felt: 1, pan: e.rand() * .8 - .4 }))); // the furniture comes down
  marks.lamps.forEach((t, k) => add(t, 'lamp', (n) => lamp(e, n, film({ n: k, last: k === marks.lamps.length - 1, pan: k === marks.lamps.length - 1 ? 0 : .5 * Math.sin(k * 2.4) }))));
  list.sort((a, b) => a.t - b.t);
  const below = (a, t) => { let lo = 0, hi = a.length; while (lo < hi) { const m = (lo + hi) >> 1; if (a[m] <= t) lo = m + 1; else hi = m; } return lo; };

  // the three held sounds. Each ends by itself 0.2 s after the last frame that asked for it, so nothing hangs when the film does
  function begin() {
    const c = e.ctx, held = (from, ...chain) => { const g = c.createGain(); g.gain.value = 0; let n = from; for (const x of chain) { n.connect(x); n = x; } n.connect(g).connect(e.film); return g.gain; }, n1 = air(e), n2 = air(e, .8), n3 = air(e, .5), hiss = band(e, 'bandpass', 5200, .8), wind = band(e, 'bandpass', 240, .8), low = band(e, 'lowpass', 190, .6), a = c.createOscillator(), b = c.createOscillator(), m = c.createGain(); a.type = 'triangle'; b.type = 'sine'; m.gain.value = .5; a.connect(m); b.connect(m);
    for (const s of [n1, n2, n3]) s.start(e.now(), e.rand()); a.start(e.now()); b.start(e.now()); on = { for: e, bus: e.film, src: [n1, n2, n3, a, b], hiss, wind, a, b, shimmer: held(n1, hiss), blow: held(n2, wind), hum: held(m), bed: held(n3, low) };
  }
  const drop = () => { if (!on) return; for (const s of on.src) try { s.stop(on.for.now() + .1); } catch {} on = null; }, set = (p, v, now, go = .2, tail = .16) => { p.cancelScheduledValues(now); p.setTargetAtTime(v, now, .05); p.setTargetAtTime(0, now + go, tail); };
  function cut() { was = null; drop(); engine()?.cut('film'); }
  function at(t) { // the film is at t
    const now0 = engine(); if (!now0) { drop(); was = e = null; return; } if (t === was) return; if (now0 !== e) { drop(); e = now0; clock = 0; last = {}; } wake(); const now = e.now(), from = was; was = t; if (from === null) { clock = now; return; }
    const d = t - from; if (Math.abs(d) > JUMP) { cut(); was = t; clock = now; return; } if (on && on.bus !== e.film) drop(); if (!on) begin();
    const dt = clamp(now - clock, .004, .1), pace = clamp(Math.abs(d) / 1000 / dt, .2, 6), back = d < 0; clock = now;
    // the dots: how many were found in this frame, in real time. The shimmer is all of them, the ticks a few
    const n = Math.abs(below(dots, t) - below(dots, from)), rate = n / dt, much = clamp(Math.sqrt(rate / 9000)); set(on.shimmer, (back ? .035 : .07) * much, now); on.hiss.frequency.setTargetAtTime(4300 + 1500 * clamp((t - T.look) / (T.over - T.look)), now, .1);
    if (n && e.rand() < 1 - Math.exp(-n / 70) && may('dot', now)) { note('dot'); const p = [0, 200, 500, 700, 1000, 1200][e.rand() * 6 | 0]; strike(e, now + .008 + e.rand() * .02, film({ f: 1760 * cents(p) * wide(e, 12), level: (back ? .018 : .042) * (.5 + .7 * e.rand()), modes: [[1, 1, .03], [2.7, .2, .012]], drop: .02, click: .12, hz: 6000, pan: panOf(t) + e.rand() * .3 - .15 })); }
    // the pull-back: air and two low notes a fifth apart, climbing a fifth as the camera goes up. It is over before the beat of dark
    const u = clamp((t - T.pull) / (T.dark - 350 - T.pull)), bell = Math.sin(Math.PI * u ** .8) ** 1.2 * clamp(.35 + pace * .65, 0, 1.15); set(on.hum, u > 0 && u < 1 ? .06 * bell : 0, now); set(on.blow, u > 0 && u < 1 ? .17 * bell : 0, now); { const f = 110 * cents(700 * u); on.a.frequency.setTargetAtTime(f, now, .06); on.b.frequency.setTargetAtTime(f * 1.5, now, .06); on.wind.frequency.setTargetAtTime(220 + 520 * u, now, .06); }
    set(on.bed, t >= T.dark - 200 && t < T.lights ? .008 : .022, now, 1.2, .7); // the room at night, just above nothing
    if (back) { for (const l of marks.lamps) if (l + 110 <= from && l + 110 > t && may('off', now)) { note('off'); strike(e, now + .008, film({ f: 900 * wide(e, 60), level: .035, modes: [[1, 1, .02]], click: .6, hz: 1800 })); } return; } // backwards the lamps go out, and nothing else is played in reverse
    for (let k = below(list.at_ ??= list.map((x) => x.t), from); k < list.length && list[k].t <= t; k++) { const x = list[k]; if (GAP[x.kind] && !may(x.kind, now)) continue; note(x.kind); x.play(now + .008, pace); }
  }
  return { at, cut, heard, get list() { return list.map(({ t, kind, play }) => ({ t: Math.round(t), kind, play })); } };
}
