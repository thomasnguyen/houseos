// The landing page's own behaviour (docs/design/15-landing.md and 17-landing-2.md): it loads the house after the first paint, plays the film while the
// stage is in view, stops it when it is not, and at rest lets the visitor turn the house and open a room in the showroom.
// The words, the links and the pictures work without any of this.
const $ = (s) => document.querySelector(s), q = new URLSearchParams(location.search), stage = $('#stage'), canvas = $('#c'), now = $('#now'), pp = $('#pp'), beats = [...document.querySelectorAll('.beat')];
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches && !q.has('motion');
const REST = () => innerWidth < 720 ? 'Drag to turn it, or tap a room to go in.' : 'A sample house. Drag to turn it, or tap a room to go in.';
const say = (t) => { if (now.dataset.t === t) return; now.dataset.t = t; const s = document.createElement('span'); s.textContent = t; s.className = 'in'; now.replaceChildren(s); };

// ---------- the still: what shows first, and all that shows for reduced motion, a slow line, no WebGL, or a failure ----------
const pic = $('#still'), strip = $('#reel'), note = document.querySelector('.reel .note');
function still(why) {
  track(false); strip.classList.add('on'); stage.classList.remove('live', 'playing', 'loading', 'scan'); stage.style.removeProperty('--lit'); stage.style.removeProperty('--away'); stage.classList.add('rest', 'plain'); soon(); canvas.hidden = true; pic.hidden = false; $('#beats').hidden = true; lay();
  const ask = why === 'calm' || why === 'light'; note.hidden = false; note.textContent = why === 'light' ? 'A picture of our sample house. The film draws it live and loads about 5 MB.' : 'A picture of our sample house, as the showroom draws it.';
  say('A sample house, lit by its own lamps'); pp.hidden = !ask; strip.classList.toggle('flat', pp.hidden);
  if (ask) { pp.setAttribute('aria-label', 'Play the film'); stage.classList.remove('rest'); pp.onclick = () => { pp.onclick = null; canvas.hidden = false; $('#beats').hidden = false; note.hidden = true; begin(true); }; }
}
const webgl = () => { try { const c = document.createElement('canvas'); const gl = window.WebGL2RenderingContext && c.getContext('webgl2'); gl?.getExtension('WEBGL_lose_context')?.loseContext(); return !!gl; } catch { return false; } };

// The pictures further down wait (loading="lazy") until the first screen has what it needs; then they are fetched without waiting for a scroll, so no panel is ever seen empty. They say decoding="sync" for the same reason: with "async" the browser may paint the panel first and its picture a moment later
const soon = () => { for (const i of document.querySelectorAll('img[loading=lazy]')) i.loading = 'eager'; };

// ---------- the film ----------
let sound = null, score = null, view = null, film = null, kit = null, playing = false, seen = true, near = true, wanted = true, THREE = null;
// the part of the stage the words leave free: the house is framed in it, and the film is centred on it
const alone = q.has('alone'); if (alone) stage.classList.add('alone'); // ?alone: the stage with no words on it, for the tool that makes the stills
// 17: where the showroom keeps the house, and a room: what dock.js's inset() returns for a window at least 620 tall. Read off the dock; tools/play-landing.mjs holds the two houses together, to the pixel
const SHOWROOM = (room) => (innerWidth <= 720 ? { left: 0, right: 0, top: 50, bottom: 214 } : innerWidth <= 1023 ? { left: 24, right: 24, top: 46, bottom: 224 } : { left: 24, right: room ? (innerWidth <= 1100 ? 320 : 332) : 24, top: 46, bottom: 180 });
let leaving = null; // what the page is leaving for: { room } once it is
const inset = () => { if (alone) return { left: 0, right: 0, top: 0, bottom: 0 }; if (leaving) { const i = SHOWROOM(leaving.room); return { ...i, right: i.right - (innerWidth - canvas.clientWidth) }; } const s = stage.getBoundingClientRect(), wide = innerWidth >= 1024, t = !wide && stage.classList.contains('scan') ? { bottom: $('#chap').getBoundingClientRect().top + chapH() } : $('#say').getBoundingClientRect(), r = $('#reel').getBoundingClientRect(); return wide ? { left: Math.round(t.right - s.left + 8), right: Math.max(8, Math.round(t.left - s.left - 64)), top: 56, bottom: 20 } : { left: 0, right: 0, top: Math.round(t.bottom - s.top + 4), bottom: Math.round(s.bottom - r.top + 4) }; };
const chapH = () => Math.max(...[...document.querySelectorAll('.chap .card')].map((c) => c.offsetHeight)); // 18: on a phone the chapters are shorter than the opening words, and the film takes the height they leave
const lay = () => { stage.style.setProperty('--sayh', $('#say').offsetHeight + 'px'); stage.style.setProperty('--caph', chapH() + 'px'); const i = inset(); for (const k of ['left', 'right', 'top', 'bottom']) stage.style.setProperty('--f' + k[0], i[k] + 'px'); }; lay(); addEventListener('resize', lay); document.fonts?.ready.then(lay); if (alone) pic.hidden = true;
const script = (src) => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = no; document.head.append(s); });
const BEATS = () => [0, film.T.snap, film.T.pull, film.T.dark, film.T.end];
function tick() { // the four hairlines fill as the film goes
  if (!film) return; const t = film.over ? film.T.end : film.time, B = BEATS(); if (score || sound?.engine) (score ??= window.__score = sound.score(film.marks(), () => sound.engine, sound.wake)).at(t); beats.forEach((b, k) => { const u = Math.min(1, Math.max(0, (t - B[k]) / (B[k + 1] - B[k]))); b.style.setProperty('--u', u.toFixed(4)); b.setAttribute('aria-current', String(t >= B[k] && (t < B[k + 1] || k === 3))); });
}
function state() { stage.classList.toggle('playing', playing || !!chase); stage.classList.toggle('rest', !!film?.over && !chase); pp.setAttribute('aria-label', film?.over ? 'Play the film again' : playing ? 'Pause the film' : 'Play the film'); }
const rested = () => { film.rest(); tick(); say(REST()); warm(); view.onPick = (room) => leave('./?focus=room:' + encodeURIComponent(room.name), room); state(); slow(); }; // 17: the film rests and is kept: the scroll bar, or the button, takes it up again
async function run(from, again = false) { // play while the stage is in view; rest when the last lamp is up
  if (!film || (film.over && !again) || playing || side !== 'rest') return; view.onPick = null; playing = true; state(); const done = await film.play(from); playing = false;
  if (done) rested();
  state();
}
// The house's 31 models come as one compressed file, half their size (tools/make-landing.mjs pack), and are handed to three.js as if it had
// fetched them. Anything wrong with that file, or a browser that cannot open it: house.js fetches each model by itself, as in the showroom.
async function pack(THREE) {
  if (!window.DecompressionStream) return false; const r = await got; if (!r) return false; let raw = r;
  if (raw[0] === 0x1f && raw[1] === 0x8b) raw = new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()); // a host may have unpacked it on the way
  const cut = raw.indexOf(10), list = JSON.parse(new TextDecoder().decode(raw.subarray(0, cut))); let at = cut + 1; THREE.Cache.enabled = true;
  for (const [name, bytes] of list) { THREE.Cache.add(new URL(name, document.baseURI).href, raw.slice(at, at + bytes).buffer); at += bytes; } return list.map(([name]) => name);
}
let got = null; const fetchPack = async () => { // how much of it is in is drawn round the button
  try { const r = await fetch('landing/house.pack'); if (!r.ok) return null; const all = Number(r.headers.get('content-length')) || 3.8e6, parts = [], from = r.body.getReader(); let n = 0;
    for (;;) { const { done, value } = await from.read(); if (done) break; parts.push(value); n += value.length; stage.style.setProperty('--load', Math.min(1, n / all).toFixed(3)); }
    const o = new Uint8Array(n); let at = 0; for (const p of parts) { o.set(p, at); at += p.length; } return o; } catch { return null; }
};
async function begin(force) {
  try {
    stage.classList.remove('plain', 'rest'); stage.classList.add('loading'); strip.classList.add('on'); pp.hidden = false; strip.classList.remove('flat'); say('Loading the house');
    const ours = (f) => import.meta.resolve(f[0] === '/' ? f : '../' + f); // the address the import map gives it, so that nothing is fetched twice or left from an older version
    for (const f of ['house.js', 'landing/film.js', 'landing/light.js', 'theme.js', '/vendor/three/build/three.module.min.js', '/vendor/three/examples/jsm/loaders/GLTFLoader.js', '/vendor/three/examples/jsm/utils/BufferGeometryUtils.js']) { const l = document.createElement('link'); l.rel = 'modulepreload'; l.href = ours(f); document.head.append(l); } // asked for together, not one after the other finds it
    got = fetchPack(); loadTex(); await script(ours('core.js')); const C = window.Core, json = async (f) => { const r = await fetch(f); if (!r.ok) throw new Error(f); return r.json(); };
    const [scan, sold, show, shapes, look, house, reel] = await Promise.all([json('sample-scan.json'), json('catalog.json'), json('showroom.json'), json('models/fixtures.json'), import('../theme.js'), import('../house.js'), import('./film.js')]);
    kit = reel; THREE = house.THREE; const catalog = C.loadCatalog(sold), home = C.furnish(C.load(scan), show, catalog, false), names = await pack(THREE).catch(() => false); got = null;
    try { await make(home, catalog, shapes, look.theme, house, force); } finally { THREE.Cache.enabled = false; THREE.Cache.clear(); }
    later = names;
  } catch (e) { console.warn(e); still('failed'); }
}
// Once the film is over, on a computer: the showroom's own model files, one more time and at the lowest priority, so that it opens at once. A phone is not sent them unasked.
// Astra's haze (docs/design/17-assets.md): asked for with the house and never waited for: the film draws its own stand-in. The other three pictures of brief 17 went when the phone and the moonlight became real light (light.js)
const tex = {}, loadTex = () => { for (const [k, f] of [['haze', 'haze-512.jpg']]) { const i = new Image(); i.decoding = 'async'; i.onload = () => { tex[k] = i; }; i.src = 'landing/tex/' + f; } };
const texOf = () => Object.fromEntries(Object.entries(tex).map(([k, i]) => { const t = new THREE.Texture(i); t.needsUpdate = true; return [k, t]; }));
const onLight = (lit, flash = 0) => { stage.style.setProperty('--lit', lit.toFixed(3)); stage.style.setProperty('--flash', flash.toFixed(3)); }; // 18: --flash is a lamp striking: it throws a moment of warm light on the words too
let later = false; const warm = () => { if (!later || !matchMedia('(pointer: fine)').matches) return; for (const f of later) { const l = document.createElement('link'); l.rel = 'prefetch'; l.href = f; document.head.append(l); } later = false; };
async function make(home, catalog, shapes, theme, house, force) {
  view = house.createHouseView({ canvas, labelLayer: null, theme, house: home, catalog, shapes, inset }); await view.start({ asleep: true });
  // 15's critic: a model that did not load is drawn as a plain block (house.js, modelShop). A house of blocks is not shown: the picture of the real one is
  const blocks = view.floors.flatMap((f) => f.rooms.flatMap((r) => r.pieces)).filter((p) => !p.userData.item.kind && p.children[0]?.isMesh && p.children[0].material === view.mats.matte); if (blocks.length) { view.sleep(); view = null; throw new Error(`${blocks.length} models did not load`); }
  await view.shaders;
  film = kit.createFilm(view, { say, tags: $('#sizes'), inset, tex: texOf(), onLight }); film.warm(); view.wake(); film.at(0); view.liveOnce(); stage.classList.remove('loading'); stage.classList.add('live'); setTimeout(() => { pic.hidden = true; }, 600); soon();
  if (!q.has('noscrub') && !alone) { track(true); onScroll(); } // the scroll bar can run the film from now on
  window.__film = film; window.__view = view; window.__bench = () => kit.benchFilm(view, film); window.__rest = () => { rested(); view.invalidate(); }; window.__scrub = { p: () => p, side: () => side, at: (u) => { free(); scrollTo({ top: take.offsetTop + u * (take.offsetHeight - stage.offsetHeight), behavior: 'instant' }); } }; // for the tools that take pictures
  view.onDraw = ((draw) => () => { draw?.(); tick(); if (gaps && playing) { const t = performance.now(); if (drew) gaps.push(t - drew); drew = t; } })(view.onDraw);
  if (q.has('t')) { const t = Number(q.get('t')) || 0; film.seek(t); tick(); say(film.caption(t)); state(); return; } // ?t=5200 holds one frame, for pictures
  if (q.has('end')) { window.__rest(); return; }
  wanted = true; if (map(p).side === 'scan') { state(); onScroll(); } else if (seen || force) run(0); else state(); // opened part way down the track: the scroll bar has the film
}
// The track is for a device that can follow a hand. The film's own first play is timed: under 22 frames a second (a phone saving its battery still gives 30) the page stays brief 15's, with the plate
let gaps = [], drew = 0; const slow = () => { const g = gaps?.sort((a, b) => a - b); gaps = null; if (g?.length > 60 && g[g.length >> 1] > 45 && side === 'rest' && scrollY < 8) track(false); };
pp.addEventListener('click', () => { if (!film || side !== 'rest') return; if (film.over) { wanted = true; return run(0, true); } if (playing) { wanted = false; film.pause(); } else { wanted = true; run(film.time); } });
beats.forEach((b, k) => b.addEventListener('click', async () => { if (!film) return; if (side === 'scan') { free(); return scrollTo({ top: take.offsetTop + pOf(BEATS()[k] + 1) * (take.offsetHeight - stage.offsetHeight), behavior: 'smooth' }); } wanted = true; film.pause(); await Promise.resolve(); playing = false; run(BEATS()[k], true); }));

// ---------- 17: the scroll bar runs the film (docs/design/17-landing-2.md, section 4) ----------
// The stage is held for a track a few screens long. p is how far down the track the page is, 0 to 1. Above DIP the page is on the lit house ('rest' side): the clock owns the
// film, and once it has rested the first scroll takes the lamps down. Past DIP it is in the dark room ('scan' side) and p is a place in the film. The film never jumps to that
// place: it chases it, on a TAU ms ease, no faster than FWD times real time, so the snap and the lamps have their own weight. Crossing DIP is a cut, through night. 18: so is being
// left far behind: nobody watches seconds of film rushed through. Night falls, and the film goes on just before the place the hand has reached, or as the lamps come on (leap).
const take = $('#take'), cut = $('#cut'), cards = [...document.querySelectorAll('.chap .card')];
const DIP = .1, A1 = .085, B0 = .13, B1 = .58, C1 = .66, D1 = .965, TAU = 110, FWD = 3, BACK = 5, FAR = 3900, FARBACK = 5200, LAMPS = 1.7;
const clamp01 = (v) => Math.min(1, Math.max(0, v)), lerp = (a, b, u) => a + (b - a) * clamp01(u), smooth = (u) => u * u * (3 - 2 * u);
let p = 0, side = 'rest', cutting = false, chase = 0, last = 0, wasOver = false, card = -1, pace = FWD;
const map = (p) => { const T = film.T; if (p < DIP) return { side: 'rest', t: lerp(T.end, T.dark - 150, smooth(clamp01(p / A1))) }; // the lamps go down as the page starts to move
  return { side: 'scan', t: p < B0 ? lerp(0, T.anti, (p - DIP) / (B0 - DIP)) : p < B1 ? lerp(T.anti, T.snap, (p - B0) / (B1 - B0)) : p < C1 ? lerp(T.snap, T.pull, (p - B1) / (C1 - B1)) : lerp(T.pull, T.end, (p - C1) / (D1 - C1)) }; };
const pOf = (t) => { const T = film.T; return t < T.anti ? lerp(DIP, B0, t / T.anti) : t < T.snap ? lerp(B0, B1, (t - T.anti) / (T.snap - T.anti)) : t < T.pull ? lerp(B1, C1, (t - T.snap) / (T.pull - T.snap)) : lerp(C1, D1, (t - T.pull) / (T.end - T.pull)); };
const CARD = (t) => { const T = film.T; return t < T.sweep + 200 ? 0 : t < T.sweep + 1350 ? 1 : t < T.sweep + 2500 ? 2 : t < T.snap ? 3 : t < T.pull + 300 ? 4 : t < T.dark ? 5 : 6; };
function chapter(k) { if (k === card) return; const old = cards[card]; if (old) { old.classList.remove('on'); old.classList.add('off'); setTimeout(() => old.classList.remove('off'), 180); } card = k; if (cards[k]) { cards[k].classList.remove('off'); cards[k].classList.add('on'); } }
// The track comes in (or goes) above whatever is being read: that stays where it is on the screen. After a reload or Back, the page goes to where it was left, which it could not do while it was shorter
let moved = false; for (const e of ['wheel', 'touchmove', 'keydown', 'pointerdown']) addEventListener(e, () => { moved = true; }, { once: true, passive: true });
const LEFT = 'houseos:left', back = () => { try { const y = Number(sessionStorage.getItem(LEFT)); sessionStorage.removeItem(LEFT); return performance.getEntriesByType('navigation')[0]?.type === 'navigate' ? 0 : y; } catch { return 0; } };
addEventListener('pagehide', () => { try { if (document.documentElement.classList.contains('scrub')) sessionStorage.setItem(LEFT, String(Math.round(scrollY))); } catch {} });
function track(on) {
  const root = document.documentElement; if (root.classList.contains('scrub') === on) return; const read = scrollY > stage.offsetHeight * .6 && ['#sofa', '#change', '.facts', '.door'].map($).find((e) => e.getBoundingClientRect().bottom > 0), y = read ? read.getBoundingClientRect().top : 0, left = on ? back() : 0;
  root.style.overflowAnchor = 'none'; root.classList.toggle('scrub', on); if (on && !moved && left > 0) scrollTo({ top: left, behavior: 'instant' }); else if (read) scrollBy({ top: read.getBoundingClientRect().top - y, behavior: 'instant' }); requestAnimationFrame(() => { root.style.overflowAnchor = ''; });
}
function onScroll() {
  if (!document.documentElement.classList.contains('scrub')) return; const len = take.offsetHeight - stage.offsetHeight; p = len > 0 ? clamp01((scrollY - take.offsetTop) / len) : 0;
  stage.style.setProperty('--away', clamp01(p / (A1 * .8)).toFixed(3)); if (!film) return;
  const want = map(p); if (want.side !== side) return cross(want.side);
  if (side === 'rest' && !film.over && !wasOver) return; // the clock still has the film: it plays on while the page starts to move
  if (side === 'rest' && p === 0 && film.over) return; if (!chase) { last = performance.now(); chase = requestAnimationFrame(step); }
}
function step(now) { // one frame of the chase
  chase = 0; if (cutting || !near) return; const want = map(p), dt = Math.min(50, now - last); last = now; if (want.side !== side) return;
  if (playing) { film.pause(); playing = false; } const t = film.over ? film.T.end : film.time, d = want.t - t; if (side === 'scan' && (d > FAR || d < -FARBACK)) return leap(); if (d <= 0) pace = FWD;
  if (Math.abs(d) < 2) { if (want.t >= film.T.end - 1) { if (!film.over) rested(); if (side === 'scan') chapter(6); } else if (d) { film.seek(want.t); say(film.caption(want.t)); } state(); tick(); return; } // there: the house settles and nothing more is drawn
  view.onPick = null; wasOver = true; wanted = false; const s = d * (1 - Math.exp(-dt / TAU)), lim = (d > 0 ? pace : BACK) * dt, to = t + (Math.abs(s) > lim ? Math.sign(d) * lim : Math.abs(s) < .6 ? d : s);
  film.seek(to); say(side === 'scan' || to < film.T.end ? film.caption(to) : REST()); if (side === 'scan') chapter(CARD(to)); state(); tick(); chase = requestAnimationFrame(step);
}
const night = (ms = 200) => cut.animate([{ opacity: 1 }], { duration: ms, easing: 'ease-in', fill: 'forwards' }).finished, dawn = () => cut.animate([{ opacity: 0 }], { duration: calm ? 1 : 460, easing: 'cubic-bezier(.16, 1, .3, 1)', fill: 'forwards' }); // both from wherever it stands
const nearTo = (t, from) => { const T = film.T; pace = t >= T.dark ? LAMPS : FWD; return t >= T.dark ? T.lights - 60 : Math.max(0, Math.min(T.end, t + (t > from ? -450 : 450))); }; // where the film goes on after a cut: a little before the place the hand has reached, or as the lamps come on
const past = () => { if (side === 'scan' && p > D1) { rested(); chapter(6); } view.hush(); }; // the page went right past: the house is lit when it comes back, and nothing is drawn for nobody
async function leap() { // 18: the hand is seconds away: a cut, on the same side
  cutting = true; score?.cut(); view.onPick = null; await night(170); cutting = false; const want = map(p); if (want.side !== side) return cross(want.side);
  const to = nearTo(want.t, film.time); film.seek(to); say(film.caption(to)); chapter(CARD(to)); state(); tick(); dawn();
  if (!near) return past(); last = performance.now(); chase ||= requestAnimationFrame(step);
}
async function cross(to) { // the cut: night covers the picture, the film is put where the other side starts, night lifts
  if (cutting) return; cutting = true; score?.cut(); wanted = false; if (playing) { film.pause(); playing = false; } view.onPick = null; wasOver = true;
  if (!calm && near) await night();
  side = to; stage.classList.toggle('scan', to === 'scan'); { const w = map(p); pace = FWD; film.seek(to !== 'scan' ? film.T.dark - 150 : w.side === to && w.t > FAR ? nearTo(w.t, 0) : 0); } lay(); if (innerWidth < 1024) film.refit(); /* the two sides leave the house different room */ chapter(to === 'scan' ? CARD(film.time) : -1); state(); tick(); say(film.caption(film.time));
  dawn(); cutting = false; if (!near) return past();
  if (map(p).side !== side) return cross(map(p).side); last = performance.now(); chase ||= requestAnimationFrame(step);
}
// 18: a flick on a phone lands on a chapter (landing.html, .stop). A place that is asked for is not pulled to the nearest of them: free() lets go until the next touch, and from the foot of the scan down the page is free
const free = () => document.documentElement.classList.add('free'); let auto = 0;
for (const e of ['touchstart', 'wheel', 'keydown', 'pointerdown']) addEventListener(e, () => { if (auto) { cancelAnimationFrame(auto); auto = 0; } if (e === 'touchstart') document.documentElement.classList.toggle('free', p > .985); }, { passive: true, capture: true });
// "Scan again", at the foot: the scan from its start, at its own speed. It moves the scroll bar, so any touch, key or turn of the wheel takes over from where it is (heard on the way down: the house keeps a wheel turned over it to itself)
$('#again').addEventListener('click', () => { if (!film || side !== 'scan' || !film.over) return; free(); const go = (t) => scrollTo({ top: take.offsetTop + pOf(t) * (take.offsetHeight - stage.offsetHeight), behavior: 'instant' }); let t = 0, was = 0; go(1); onScroll();
  const run = (now) => { auto = requestAnimationFrame(run); if (cutting || film.over || (!t && film.time > 900)) { was = now; return; } t = Math.min(film.T.end + 1, (t || film.time) + Math.min(50, now - (was || now))); was = now; go(Math.max(1, t)); if (t > film.T.end) { cancelAnimationFrame(auto); auto = 0; } }; auto = requestAnimationFrame(run); });
addEventListener('scroll', onScroll, { passive: true }); addEventListener('resize', onScroll);
document.querySelector('.say .more')?.addEventListener('click', (e) => { if (!document.documentElement.classList.contains('scrub')) return; e.preventDefault(); $('#mark-scan').scrollIntoView({ behavior: calm ? 'instant' : 'smooth', block: 'start' }); });

// ---------- 17: leaving for the showroom is one move, not a page that starts cold (section 8) ----------
// The words step aside while the house goes to where the showroom keeps it, or goes into the room that was tapped, by the showroom's own travel (house.js, go()). That last frame is
// handed over, and the showroom shows it until its own house is up (web/index.html, web/home.js). While the film is still running there is no lit house to hand over: night covers it, and the
// showroom opens as it always does. The same when it will open another house. From further down the page, with less motion, or when the stage does not fill the window, a link is a link.
const FRAME = 'houseos:handoff', ours = () => { try { return localStorage.getItem('house-in-view') !== 'mine'; } catch { return true; } }; // 18: a visitor whose showroom holds their own scan (start.js, SEEN) is not handed a picture of the sample house
async function leave(href, room) {
  if (leaving) return; score?.cut(); const go = () => { location.href = href; }, b = stage.getBoundingClientRect(); if (!film || !seen || calm || document.hidden) return go(); const root = document.documentElement;
  if (!ours() || !film.over || cutting || Math.abs(b.top) > 1 || Math.abs(b.height - innerHeight) > 1) { leaving = {}; film.pause(); playing = false; root.classList.add('leaving'); await cut.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200, easing: 'ease-in', fill: 'forwards' }).finished.catch(() => {}); return go(); }
  leaving = { room }; view.onPick = null; view.hint(null); $('#hint').classList.remove('on'); root.classList.add('leaving'); if (room) view.focusRoom(room.id); else view.focusHouse(620);
  const t0 = performance.now(); await new Promise((ok) => { const f = () => (view.resting() || performance.now() - t0 > 2500 ? ok() : requestAnimationFrame(f)); requestAnimationFrame(f); }); // the travel, then the walls that follow it
  try { view.liveOnce(); sessionStorage.setItem(FRAME, JSON.stringify({ at: Date.now(), to: new URL(href, location.href).search, w: innerWidth, h: innerHeight, cw: canvas.clientWidth, frame: canvas.toDataURL('image/jpeg', .86) })); } catch { try { sessionStorage.removeItem(FRAME); } catch {} } go();
}
for (const a of document.querySelectorAll('a.go, .tries a')) a.addEventListener('click', (e) => { if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button) return; e.preventDefault(); leave(a.getAttribute('href')); });
// ---------- a sofa's link: into the showroom with it (?showroom&link=<address>), where it is read and tried ----------
// The same rule for an address as the showroom's own field (link.js): https, a real host, no name or password in it. A shop's name without the first part is fine
const field = $('#link'), wrong = $('#link-said');
function address(t) { t = String(t).trim(); t = /https?:[/][/]\S+/i.exec(t)?.[0] || t; if (!/^[a-z][a-z\d+.-]*:/i.test(t)) t = 'https:' + t; try { const u = new URL(t.replace(/^http:/i, 'https:')); return u.protocol === 'https:' && !u.username && !u.password && /^([a-z\d-]+\.)+[a-z]{2,}$/i.test(u.hostname) && u.href.length <= 2000 ? u.href : null; } catch { return null; } }
$('#paste').addEventListener('submit', (e) => { e.preventDefault(); const url = address(field.value); if (!field.value.trim()) return field.focus(); if (!url) { wrong.textContent = 'That isn’t a link. Copy the address of the sofa’s own page in the shop.'; wrong.hidden = false; field.setAttribute('aria-invalid', 'true'); field.focus(); return lay(); } field.blur(); leave('./?showroom&link=' + encodeURIComponent(url)); });
field.addEventListener('input', () => { if (wrong.hidden) return; wrong.hidden = true; field.removeAttribute('aria-invalid'); lay(); }); field.addEventListener('paste', () => setTimeout(() => { if (address(field.value)) $('#paste').requestSubmit(); })); // a whole link was pasted: that is the question, as in the showroom
addEventListener('pageshow', (e) => { if (!e.persisted || !leaving) return; leaving = null; document.documentElement.classList.remove('leaving'); cut.getAnimations().forEach((a) => a.cancel()); if (!film) return; if (film.over) { view.focusHouse(1); rested(); } else { view.invalidate(); onScroll(); if (side === 'rest' && !wasOver) { wanted = true; run(film.time); } } }); // Back, to a page the browser had kept
// Nothing draws when the stage is out of view. The clock's film waits when less than a third of it shows; the scroll bar's goes on catching up until none does.
// Thrown right past the track, the house is lit by the time it is seen again. Out and back in quickly comes as two changes in one call: the last one is how things are
new IntersectionObserver((all) => { const e = all.at(-1); seen = e.intersectionRatio > .35; near = e.isIntersecting; if (!film || leaving) return; if (!seen && playing) film.pause(true);
  if (!near) { if (side === 'scan' && p > D1 && !film.over) { rested(); chapter(6); } return view.hush(); } if (!seen && side === 'rest') return view.hush();
  if (seen && !film.over && !playing && wanted) run(film.time); else if (canvas.dataset.settled !== '1') view.invalidate(); onScroll(); }, { threshold: [0, .35, .6] }).observe(stage);
document.addEventListener('visibilitychange', () => { if (!film || film.over) return; if (document.hidden && playing) film.pause(true); else if (!document.hidden && seen && wanted && !playing) run(film.time); });
// the wheel scrolls the page, it never zooms the house; a resize takes the frame again
stage.addEventListener('wheel', (e) => e.stopPropagation(), { capture: true, passive: true });
let sized = 0; addEventListener('resize', () => { clearTimeout(sized); sized = setTimeout(() => { if (film && !film.over) film.refit(); else view?.refit(); }, 120); });
// at rest: the room under the pointer lights up and says where a tap goes
{ const hint = $('#hint'); let ray = null, at = null;
  canvas.addEventListener('pointermove', (e) => { if (!film?.over || e.pointerType === 'touch' || e.buttons) return; ray ??= new THREE.Raycaster(); const b = canvas.getBoundingClientRect(); ray.setFromCamera(new THREE.Vector2((e.clientX - b.left) / b.width * 2 - 1, -((e.clientY - b.top) / b.height) * 2 + 1), view.camera);
    const hit = ray.intersectObjects(view.floors.flatMap((f) => f.rooms.map((r) => r.mesh)))[0], room = hit ? hit.object.userData.room : null; if ((room && room.id) !== at) { at = room && room.id; view.hint(at); }
    hint.classList.toggle('on', !!room); if (room) { hint.textContent = 'Open the ' + room.name.replace(/^[A-Z]/, (c) => c.toLowerCase()); hint.style.transform = `translate(${e.clientX - b.left + 14}px, ${e.clientY - b.top + 16}px)`; } });
  canvas.addEventListener('pointerleave', () => { if (!film?.over) return; at = null; view.hint(null); hint.classList.remove('on'); });
  canvas.addEventListener('pointerdown', () => hint.classList.remove('on'));
}

// ---------- one sofa, followed: the step nearest the middle of what the picture leaves free has the picture ----------
// biome-ignore lint/correctness/noUnusedVariables: `due ||=` below reads it
{ const box = $('#follow'), frame = $('#frame'), steps = [...document.querySelectorAll('.tale > li')], both = [...document.querySelectorAll('.both button')]; let on = null, choice = 'fits', due = 0;
  const show = (k) => { for (const p of frame.querySelectorAll('.pic')) p.classList.toggle('on', p.dataset.pic === k); }, of = (s) => (s.dataset.pic === 'fits' ? choice : s.dataset.pic);
  const look = () => { due = 0; const b = box.getBoundingClientRect(); if (b.bottom < 0 || b.top > innerHeight) return; const f = frame.getBoundingClientRect(), from = innerWidth < 1024 ? Math.max(0, f.bottom) : 0, mid = from + (innerHeight - from) * (innerWidth < 1024 ? .3 : .5), s = steps.find((s) => s.getBoundingClientRect().bottom > mid) || steps.at(-1); if (s === on) return;
    on = s; for (const o of steps) o.classList.toggle('on', o === s); show(of(s)); frame.classList.toggle('dim', 'dim' in s.dataset); }, soon = () => { due ||= requestAnimationFrame(look); };
  for (const b of both) b.addEventListener('click', () => { choice = b.dataset.pic; for (const o of both) o.setAttribute('aria-pressed', String(o === b)); show(choice); });
  box.classList.add('live'); addEventListener('scroll', soon, { passive: true }); addEventListener('resize', soon); look();
  document.querySelector('.with a').addEventListener('click', (e) => { e.preventDefault(); free(); $('#sofa').scrollIntoView({ behavior: 'instant' }); }); // past the film in one step: smoothly it would be rushed through
}

// ---------- the three films of the showroom: one screen, played once each when they come into view ----------
{ const screen = $('#screen'), steps = [...document.querySelectorAll('.step')], phone = () => innerWidth < 720, src = (k) => `landing/clips/${['room', 'swap', 'ask'][k]}-${phone() ? 'phone' : 'wide'}`;
  let cur = -1, vid = null, auto = false, started = false, first = true;
  function show(k, play = true) {
    cur = k; steps.forEach((s, n) => { s.setAttribute('aria-selected', String(n === k)); s.tabIndex = n === k ? 0 : -1; s.style.setProperty('--u', 0); }); screen.setAttribute('aria-labelledby', 'step-' + k);
    const old = [...screen.children], poster = document.createElement('img'); poster.loading = first ? 'lazy' : 'eager'; first = false; poster.decoding = 'sync'; poster.src = src(k) + (calm ? '-end.jpg' : '.jpg'); poster.alt = ['The showroom going into the living room.', 'The showroom swapping the sofa for one that fits.', 'The showroom giving the living room a makeover: five small lit arrows, each with the name of its piece, carry the changes in together.'][k]; poster.className = 'on'; screen.append(poster);
    if (vid) { vid.pause(); vid = null; } setTimeout(() => old.forEach((o) => o.remove()), 240);
    if (!play || calm) { steps[k].style.setProperty('--u', 1); return; }
    const v = document.createElement('video'); v.muted = true; v.playsInline = true; v.preload = 'auto'; v.src = src(k) + '.mp4'; v.setAttribute('aria-hidden', 'true'); vid = v;
    v.addEventListener('playing', () => { v.className = 'on'; }, { once: true }); v.addEventListener('timeupdate', () => { if (vid === v && v.duration) steps[k].style.setProperty('--u', (v.currentTime / v.duration).toFixed(3)); });
    v.addEventListener('ended', () => { steps[k].style.setProperty('--u', 1); if (auto && vid === v) { if (k < 2) setTimeout(() => { if (auto && cur === k) show(k + 1); }, 700); else auto = false; } }); // each plays once; the last one rests on its last frame
    screen.append(v); v.play().catch(() => {});
  }
  steps.forEach((s, k) => { s.addEventListener('click', () => { auto = false; show(k); }); s.addEventListener('keydown', (e) => { const d = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key]; if (!d) return; e.preventDefault(); const n = (k + d + 3) % 3; auto = false; show(n); steps[n].focus(); }); });
  show(0, false);
  new IntersectionObserver((all) => { const e = all.at(-1); if (e.isIntersecting && e.intersectionRatio > .5 && !started) { started = true; auto = true; show(0); } else if (!e.isIntersecting && vid) { vid.pause(); auto = false; } }, { threshold: [0, .5] }).observe(screen);
}

// ---------- 19: sound (docs/design/19-sound.md) ----------
// Asked for once the page is up and never waited for. Off until the button is pressed, and then remembered: a film that plays by itself should not talk by itself to somebody who has not asked. The film's sound is told where the film is in tick()
const bell = $('#sound'); let coming = null; const hear = () => (coming ??= Promise.all([import('../sound.js'), import('./foley.js')]).then(([kit, reel]) => { sound = window.__sound = kit.createSound({ button: bell, asked: true, hello: 'lamp', press: () => 'tap' }); bell.onclick = null; if (sound) sound.score = reel.createScore; return sound; }).catch((e) => { console.warn(e); coming = null; bell.hidden = true; }));
bell.onclick = () => hear().then((s) => s?.toggle());

// ---------- start ----------
const light = q.has('light') || !!navigator.connection && (navigator.connection.saveData || /2g|3g/.test(navigator.connection.effectiveType || '')); // a visitor saving data, or on a slow line, is asked before 5 MB of house is fetched
if (!light || bell.getAttribute('aria-pressed') === 'true') { const soon = () => setTimeout(hear, 300); if (document.readyState === 'complete') soon(); else addEventListener('load', soon); } // and is sent no sound until the button is pressed, or was left on
if (q.has('no3d') || !webgl()) still('none'); else if (calm) still('calm'); else if (light && !q.has('t') && !q.has('end')) still('light'); else { say('Loading the house'); stage.classList.add('loading'); strip.classList.add('on'); const go = () => begin(); if (document.readyState === 'complete') requestAnimationFrame(go); else addEventListener('load', () => requestAnimationFrame(go), { once: true }); }
