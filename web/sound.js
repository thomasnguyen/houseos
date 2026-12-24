// The sound of HouseOS (docs/design/19-sound.md): furniture at night, not a game. One small Web Audio engine, the showroom's cues, and the sound button of both pages.
// The buttons are recordings: Button Sounds by Josh W. Comeau (MIT, sound/LICENSE.md), a random take each press. Everything else is made here, in code, as it plays.
// The engine is ported from another project of ours. Any context will do: the live one, or an OfflineAudioContext (tools/make-sound.mjs writes the WAVs with it).
// The pages load this file after their first picture and never wait for it: they call cue(name), and without this file nothing happens.

const VOICES = 14, HAND = 4; // sounds at once, and how many of those the film leaves for the hand
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---------- the engine: hand and film -> a gentle limiter -> out (the mute) -> the speakers ----------
export function buildEngine(ctx, { now = () => ctx.currentTime, rand = Math.random } = {}) {
  const gain = (v, to) => { const g = ctx.createGain(); g.gain.value = v; if (to) g.connect(to); return g; }, out = gain(1, ctx.destination), trim = gain(.5, out), limit = ctx.createDynamicsCompressor(), master = gain(.7, limit); limit.connect(trim);
  limit.threshold.value = -16; limit.knee.value = 8; limit.ratio.value = 12; limit.attack.value = .003; limit.release.value = .2; // the browser adds make-up gain of its own; the trim takes it off again
  // two seconds of pink noise (Paul Kellet's economy filter), its seam crossfaded: filtered, it is air, felt and wood
  const len = ctx.sampleRate * 2 | 0, noise = ctx.createBuffer(1, len, ctx.sampleRate), d = noise.getChannelData(0); let b0 = 0, b1 = 0, b2 = 0, seed = 22222;
  for (let i = 0; i < len; i++) { seed = (seed * 16807) % 2147483647; const w = seed / 2147483647 * 2 - 1; b0 = .99765 * b0 + w * .099046; b1 = .963 * b1 + w * .2965164; b2 = .57 * b2 + w * 1.0526913; d[i] = (b0 + b1 + b2 + w * .1848) * .2; }
  const fade = ctx.sampleRate * .02 | 0; for (let i = 0; i < fade; i++) d[i] = d[i] * i / fade + d[len - fade + i] * (1 - i / fade);
  let voices = [];
  const e = { ctx, now, rand, noise, out, buttons: null, most: 0, until: 0, hand: gain(1, master), film: gain(1, master),
    // a sound books its time. No room: it is left out, never queued
    voice(start, end, keep = 0) { const t = now(); voices = voices.filter((v) => v.end > t); let n = 0; for (const v of voices) if (v.start < end && v.end > start) n++; if (n + keep >= VOICES) return false; voices.push({ start, end }); e.most = Math.max(e.most, n + 1); e.until = Math.max(e.until, end); return true; },
    // silence, now: what is sounding fades in 50 ms with its bus, and a new bus takes over
    cut(...which) { const t = now(); for (const k of which.length ? which : ['hand', 'film']) { const old = e[k]; e[k] = gain(1, master); old.gain.setValueAtTime(1, t); old.gain.linearRampToValueAtTime(0, t + .05); setTimeout(() => old.disconnect(), 400); } voices = []; e.until = t; } };
  return e;
}

// ---------- what sounds are made of ----------
export const cents = (c) => 2 ** (c / 1200), wide = (e, c) => cents((e.rand() * 2 - 1) * c), db = (n) => 10 ** (n / 20);
const pluck = (p, t, peak, attack, decay) => { p.setValueAtTime(0, t); p.linearRampToValueAtTime(peak, t + attack); p.setTargetAtTime(0, t + attack, decay / 5); };
const osc = (e, type, f) => { const o = e.ctx.createOscillator(); o.type = type; o.frequency.value = f; return o; }, vol = (e, v = 0) => { const g = e.ctx.createGain(); g.gain.value = v; return g; };
export const band = (e, type, f, q = .7) => { const b = e.ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; return b; }, air = (e, rate = 1) => { const s = e.ctx.createBufferSource(); s.buffer = e.noise; s.loop = true; s.playbackRate.value = rate; return s; };
const blow = (e, s, t, end) => { s.start(t, e.rand() * 1.8); s.stop(end); }, tidy = (src, ...nodes) => { src.onended = () => { src.disconnect(); for (const n of nodes) n.disconnect(); }; };
const place = (e, out, pan) => { if (!pan || !e.ctx.createStereoPanner) return [out, []]; const p = e.ctx.createStereoPanner(); p.pan.value = Math.max(-.7, Math.min(.7, pan)); p.connect(out); return [p, [p]]; };

const WOOD = [[1, 1, .07], [2.62, .3, .03], [4.1, .1, .014]]; // a small block: [ratio, share, seconds] of each mode
// something small and hard is struck: its modes, sagging a little in pitch, and the click of contact
export function strike(e, t, { f, level, modes = WOOD, drop = .06, click = .25, hz = 3000, out = e.hand, pan = 0, keep = 0 }) {
  const end = t + Math.max(...modes.map((m) => m[2])) + .04; if (!e.voice(t, end, keep)) return false; const [to, extra] = place(e, out, pan), g = vol(e, level); g.connect(to); const nodes = [g, ...extra]; let first = null;
  for (const [ratio, share, decay] of modes) { const o = osc(e, 'sine', f * ratio), m = vol(e); o.frequency.setValueAtTime(f * ratio * (1 + drop), t); o.frequency.exponentialRampToValueAtTime(f * ratio, t + .025); pluck(m.gain, t, share, .0015, decay); o.connect(m).connect(g); o.start(t); o.stop(end); nodes.push(m); if (first) nodes.push(o); else first = o; }
  if (click) { const n = air(e), b = band(e, 'bandpass', hz, 1.2), c = vol(e); pluck(c.gain, t, click * 2.5, .0005, .012); n.connect(b).connect(c).connect(g); blow(e, n, t, t + .05); nodes.push(n, b, c); }
  tidy(first, ...nodes); return true;
}
// something with weight and felt feet comes down on a wooden floor
export function thump(e, t, { f, level, decay = .14, felt = .6, out = e.hand, pan = 0, keep = 0 }) {
  const end = t + decay + .06; if (!e.voice(t, end, keep)) return false; const [to, extra] = place(e, out, pan), o = osc(e, 'sine', f), g = vol(e), n = air(e, .7), b = band(e, 'lowpass', 900), c = vol(e);
  o.frequency.setValueAtTime(f * 1.7, t); o.frequency.exponentialRampToValueAtTime(f, t + .04); pluck(g.gain, t, level, .003, decay); pluck(c.gain, t, level * felt, .001, .035); o.connect(g).connect(to); n.connect(b).connect(c).connect(to); o.start(t); o.stop(end); blow(e, n, t, end); tidy(o, g, n, b, c, ...extra); return true;
}
// air, cloth or a thing slid along: noise moving from one band to another
export function sweep(e, t, { from, to: up, len, level, q = .9, peak = .4, out = e.hand, pan = 0, keep = 0 }) {
  const end = t + len * 1.25 + .05; if (!e.voice(t, end, keep)) return false; const [to, extra] = place(e, out, pan), n = air(e), b = band(e, 'bandpass', from, q), g = vol(e);
  b.frequency.setValueAtTime(from, t); b.frequency.exponentialRampToValueAtTime(up, t + len); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(level, t + len * peak); g.gain.setTargetAtTime(0, t + len * peak, len * (1 - peak) / 3); n.connect(b).connect(g).connect(to); blow(e, n, t, end); tidy(n, b, g, ...extra); return true;
}
// a small bar of a music box, softened: the only thing here with a note
export function tine(e, t, { f, level, decay = .7, bright = .16, soft = .004, out = e.hand, pan = 0, keep = 0 }) {
  const end = t + decay + .05; if (!e.voice(t, end, keep)) return false; const [to, extra] = place(e, out, pan), g = vol(e), nodes = [g, ...extra]; pluck(g.gain, t, level, soft, decay); g.connect(to); let first = null;
  for (const [ratio, share, dec] of [[1, 1, 0], [2, .12, decay * .5], [3.93, bright, Math.min(.12, decay * .25)]]) { const o = osc(e, 'sine', f * ratio); if (dec) { const m = vol(e); pluck(m.gain, t, share, .002, dec); o.connect(m).connect(g); nodes.push(m); } else o.connect(g); o.start(t); o.stop(end); if (first) nodes.push(o); else first = o; }
  tidy(first, ...nodes); return true;
}
// a lamp comes on: the switch, then a warm hum that blooms and settles. `up`: which note of a quiet chord the hum leans on
const CHORD = [146.8, 220, 185, 293.7, 246.9, 220, 370, 293.7];
export function lamp(e, t, { n = 0, level = 1, last = false, click = true, out = e.hand, pan = 0, keep = 0 } = {}) {
  if (click) strike(e, t, { f: 1500 * wide(e, 90), level: .05 * level, modes: [[1, 1, .016], [2.4, .4, .008]], click: .7, hz: 2600, out, pan, keep });
  const len = last ? 3.4 : 1.7, at = t + .11, end = at + len, f = last ? 73.4 : CHORD[n % CHORD.length]; if (!e.voice(at, end, keep)) return false; // the light itself is late by the same 110 ms: film.js, the held breath
  const [to, extra] = place(e, out, pan), g = vol(e), b = band(e, 'lowpass', 1400, .5), nodes = [g, b, ...extra]; b.frequency.setValueAtTime(last ? 1500 : 1700, at); b.frequency.setTargetAtTime(last ? 640 : 420, at + .05, .22); b.connect(g).connect(to);
  g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime((last ? .15 : .05) * level, at + .07); g.gain.setTargetAtTime((last ? .05 : .016) * level, at + .07, .2); g.gain.setTargetAtTime(0, at + len * .45, len * .13);
  let first = null; for (const [type, ratio, share] of last ? [['triangle', 1, .55], ['sine', 2, .8], ['sine', 3, .5], ['sine', 4, .55]] : [['triangle', 1, .7], ['sine', 1.003, .6], ['sine', 2, .22]]) { const o = osc(e, type, f * ratio), m = vol(e, share); o.connect(m).connect(b); o.start(at); o.stop(end); nodes.push(m); if (first) nodes.push(o); else first = o; }
  tidy(first, ...nodes); return true;
}

// ---------- the recorded buttons: one file, press i of a sound at `at + 2 * i * SLOT`, its release one SLOT later ----------
const SLOT = .35, SOUNDS = { soft: [0, 7], space: [4.9, 6], on: [14.7, 6], off: [18.9, 6], medium: [33.6, 7] }; // [where its takes start, how many]. The file holds nine sounds, HouseOS plays five
const ROLES = { tap: ['soft', -10], lamp: ['space', -9], toggleOn: ['on', -10], toggleOff: ['off', -10], open: ['medium', -10], close: ['medium', -11.5] }; // [the sound, dB]
const last = {}, take = (e, key, n) => { let i = e.rand() * n | 0; if (i === last[key]) i = (i + 1) % n; return last[key] = i; };
function shot(e, role, up, t) {
  if (!e.buttons) return false; const [name, level] = ROLES[role], [at, n] = SOUNDS[name], i = take(e, name + up, n), rate = 1 + (e.rand() * 2 - 1) * .03; if (!e.voice(t, t + SLOT)) return true;
  const s = e.ctx.createBufferSource(), g = vol(e, db(level)); s.buffer = e.buttons; s.playbackRate.value = rate; s.connect(g).connect(e.hand); s.start(t, at + (2 * i + (up ? 1 : 0)) * SLOT, SLOT * rate); tidy(s, g); return true;
}
// until the file is in: a small wooden tock, so the first tap is not lost
const STAND = { tap: [900, .07], lamp: [560, .09], toggleOn: [1100, .07], toggleOff: [760, .06], open: [700, .055], close: [540, .045] };
const down = (e, role, t) => shot(e, role, false, t) || strike(e, t, { f: STAND[role][0] * wide(e, 30), level: STAND[role][1], hz: 2400 }), up = (e, role, t) => shot(e, role, true, t) || strike(e, t, { f: STAND[role][0] * 1.2 * wide(e, 30), level: STAND[role][1] * .4, hz: 2800 });

export const press = (e, role, t, released) => (released ? up : down)(e, role, t); // for tools/make-sound.mjs

// ---------- the showroom's cues: (engine, when, what). Seconds are house.js's own: 0.12 to the floor when a piece is let go, 0.156 when one is swapped in, 0.5 for a turn ----------
const bulk = (i) => Math.max(.02, Math.min(2.2, (i?.w || .6) * (i?.d || .6) * (i?.h || .6))), soft = (i) => ['rug', 'plant', 'bed'].includes(i?.type); // cubic metres: a sofa is 1.6, a lamp 0.1
function floor(e, t, i, level = 1) { // the piece meets the floor: heavier is lower and longer, a rug is only cloth
  if (i?.type === 'rug') return sweep(e, t - .02, { from: 700, to: 260, len: .18, level: .36 * level, peak: .15 }); const v = bulk(i), f = 128 * (.5 / v) ** .2 * wide(e, 40); thump(e, t, { f, level: .2 * level, decay: .13 + .05 * v });
  if (!soft(i)) { strike(e, t + .004, { f: f * 4.3, level: .085 * level, modes: [[1, 1, .045], [2.62, .3, .02]], hz: 1800 }); strike(e, t + .085, { f: f * 4.8, level: .035 * level, modes: [[1, 1, .03]], click: .4, keep: 3 }); } // it rocks once and settles
}
const slow = () => (still() ? 0 : 1); // with less motion the piece is there at once, and so is its sound
export const CUES = {
  pick: (e, t) => strike(e, t, { f: 640 * wide(e, 40), level: .1, hz: 1900 }), // a piece is chosen
  lift: (e, t, i) => { sweep(e, t, { from: 300, to: 900, len: .15, level: .14, peak: .3 }); strike(e, t + .01, { f: 420 * (.5 / bulk(i)) ** .12, level: .11, drop: -.12, click: .15, hz: 1500 }); },
  set: (e, t, i) => floor(e, t + .12 * slow(), i),
  back: (e, t, i) => { sweep(e, t, { from: 500, to: 260, len: .22, level: .08 }); floor(e, t + .34 * slow(), i, .6); }, // it goes back to where it stood
  no: (e, t) => { thump(e, t, { f: 150, level: .15, decay: .09, felt: .9 }); thump(e, t + .1, { f: 126, level: .11, decay: .1, felt: .9 }); }, // two soft knocks on felt: not there
  turn: (e, t, i) => { sweep(e, t + .1 * slow(), { from: 340, to: 760, len: .3, level: .12, q: 1.4 }); floor(e, t + .5 * slow(), i, .75); },
  lock: (e, t, on) => { strike(e, t + .05, { f: on ? 620 : 760, level: .09, hz: 2200 }); on ? thump(e, t + .12, { f: 150, level: .12, decay: .08 }) : strike(e, t + .12, { f: 1010, level: .07, click: .15 }); }, // a wooden latch: it drops, or it lifts
  swap: (e, t, i) => { sweep(e, t, { from: 900, to: 420, len: .16, level: .09 }); floor(e, t + .156 * slow(), i); },
  undo: (e, t) => { sweep(e, t, { from: 1100, to: 380, len: .22, level: .13, peak: .6 }); strike(e, t + .21 * slow(), { f: 520, level: .1, hz: 1700 }); },
  redo: (e, t) => { sweep(e, t, { from: 380, to: 1100, len: .22, level: .13, peak: .6 }); strike(e, t + .21 * slow(), { f: 700, level: .1, hz: 2000 }); },
  ask: (e, t) => { sweep(e, t, { from: 260, to: 700, len: .28, level: .035, peak: .5 }); tine(e, t + .05, { f: 293.7, level: .05, decay: .8, bright: .08, soft: .02 }); }, // the lamp comes on over the line
  change: (e, t, c) => { const k = c?.kind, i = c?.to?.id ? c.to : c?.from; if (k === 'wall' || k === 'floor') sweep(e, t, { from: 1500, to: 600, len: .5, level: .12, q: .6 }); else if (k === 'remove') sweep(e, t, { from: 800, to: 240, len: .22, level: .2 }); else if (k === 'move' || k === 'turn') { sweep(e, t, { from: 340, to: 620, len: .22, level: .11, q: 1.3 }); floor(e, t + .22 * slow(), i, .5); } else floor(e, t + .156 * slow(), i, .9); },
  ready: (e, t) => tine(e, t, { f: 293.7, level: .05, decay: 1, bright: .08, soft: .01 }), // the answer is in, and nothing has landed: it waits in another room, or nothing changes
  done: (e, t) => { tine(e, t + .02, { f: 293.7, level: .05, decay: 1.1, bright: .08, soft: .01 }); tine(e, t + .16, { f: 440, level: .045, decay: 1.4, bright: .06, soft: .01 }); }, // D, then A: the lamps are back up
  lamp: (e, t) => lamp(e, t, { n: 0, level: 1.4 }), // the landing page's hello: the sound is on
};
const GAP = { no: 350, pick: 60 }; // ms before the same cue may sound again; 40 for the rest

// ---------- the page's one sound: made at the first real tap or key, remembered, silent in a hidden tab ----------
const KEY = 'houseos-sound', KEEP = 12000; // KEEP: ms of silence before the audio hardware is let go
const NOT = new Set(['Tab', 'Escape', 'Shift', 'Control', 'Alt', 'Meta', 'CapsLock', 'Fn', ' ', 'PageUp', 'PageDown', 'Home', 'End', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']); // keys that move about or scroll: not a reason to begin
export const chosen = () => { try { return localStorage.getItem(KEY); } catch { return null; } }; // 'on', 'off', or never said
// asked: off for a visitor who has never chosen (the landing page). hello: the cue that answers the button. press: which control is which recording. file: the recordings
export function createSound({ button, asked = false, hello = '', file = '', press = null } = {}) {
  const AC = window.AudioContext || window.webkitAudioContext; if (!AC) { button.hidden = true; return null; }
  let want = chosen() ? chosen() === 'on' : !asked, e = null, bytes = null, timer = 0, held = null, hushed = false; const log = [], when = {}, runs = () => !!e && e.ctx.state === 'running';
  // The button is the truth on both pages: on, and the first tap or key starts it (no browser lets a page begin by itself); off, and nothing sounds until it is pressed. The pages show a remembered choice before this file is here
  const show = () => { button.setAttribute('aria-pressed', String(want)); };
  const load = () => { if (file && !bytes) bytes = fetch(file, { priority: 'low' }).then((r) => (r.ok ? r.arrayBuffer() : null)).catch(() => null); };
  const rest = () => { clearTimeout(timer); timer = setTimeout(() => { if (!runs()) return; if (e.now() < e.until + .5) rest(); else e.ctx.suspend(); }, KEEP); }; // nothing to hear: the audio thread stops too
  function start() { // only ever from inside a tap or a key
    if (!want || document.hidden) return; if (!e) { e = buildEngine(new AC({ latencyHint: 'balanced' })); const g = e.out.gain, t = e.now(); g.setValueAtTime(.5, t); g.linearRampToValueAtTime(1, t + 1); /* the first sound comes in low */ load(); const me = e; bytes?.then((b) => b && me.ctx.decodeAudioData(b)).then((a) => { if (a) me.buttons = a; }).catch(() => {}); show(); }
    if (!runs()) e.ctx.resume().catch(() => {}); rest();
  }
  const play = (name, f, after = 0) => { if (!want || !e || hushed || document.hidden || e.ctx.state === 'closed') return false; const n = performance.now() + after * 1000; if (n - (when[name] ?? -1e9) < (GAP[name] ?? 40)) return false; when[name] = n; if (!runs()) e.ctx.resume().catch(() => {}); f(e.now() + .012 + after); log.push({ name, at: n }); if (log.length > 400) log.shift(); rest(); return true; };
  const cue = (name, what, after = 0) => play(name, (t) => CUES[name](e, t, what), after); // after: seconds from now
  const hush = (on) => { hushed = on; if (on) e?.cut(); }; // the page is listening to its visitor: what sounds fades, and nothing else plays until it is done
  const quiet = () => { if (!e) return; e.cut(); e.ctx.suspend().catch(() => {}); };
  function set(on) { want = on; try { localStorage.setItem(KEY, on ? 'on' : 'off'); } catch {} if (on) { start(); if (e) { const g = e.out.gain, t = e.now(); g.cancelScheduledValues(t); g.setValueAtTime(1, t); if (hello) cue(hello); else play('toggleOn', (t) => { down(e, 'toggleOn', t); up(e, 'toggleOn', t + .07); }); } } else if (e) { e.cut(); const me = e; setTimeout(() => { if (!want) me.ctx.suspend().catch(() => {}); }, 80); } show(); }
  const toggle = () => set(!want); button.addEventListener('click', toggle);

  // the hand: a mouse is heard going down and coming up; a finger only once it was a tap, or every scroll that starts on a button would click
  const role = (t) => { const b = t.closest?.('button, a'); return !b || b === button ? null : press?.(b) || null; };
  addEventListener('pointerdown', (v) => { held = null; if (!v.isTrusted || v.button || v.pointerType === 'touch' || button.contains(v.target)) return; start(); const r = role(v.target); if (r && play('press', (t) => down(e, r, t))) held = r; }, true);
  addEventListener('click', (v) => { if (button.contains(v.target)) return; if (v.isTrusted) start(); const r = held || role(v.target), pressed = !!held; held = null; if (r) play(r, (t) => { if (!pressed) down(e, r, t); up(e, r, pressed ? t : t + .07); }); }, true);
  addEventListener('keydown', (v) => { if (v.isTrusted && !v.repeat && !NOT.has(v.key) && !v.metaKey && !v.ctrlKey) start(); }, true);
  document.addEventListener('visibilitychange', () => { if (document.hidden) quiet(); }); addEventListener('pagehide', quiet); // what was sounding is gone when the tab comes back: the next cue starts it again
  addEventListener('storage', (v) => { if (v.key !== KEY) return; want = v.newValue === 'on' || (!v.newValue && !asked); if (!want) quiet(); show(); }); // turned off in another tab: off here
  show(); if (want && !navigator.connection?.saveData) load();
  return { cue, toggle, hush, log, get on() { return want; }, get engine() { return want && e && !document.hidden ? e : null; }, get state() { return e ? e.ctx.state : 'none'; }, get most() { return e ? e.most : 0; }, wake() { if (e && want && !document.hidden) { if (!runs()) e.ctx.resume().catch(() => {}); rest(); } }, cut() { e?.cut('film'); } };
}
