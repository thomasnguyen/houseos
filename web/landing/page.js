// The landing page's own behaviour (docs/design/15-landing.md): it loads the house after the first paint, plays the film while the
// stage is in view, stops it when it is not, and at rest lets the visitor turn the house and open a room in the showroom.
// The words, the links and the pictures work without any of this.
const $ = (s) => document.querySelector(s), q = new URLSearchParams(location.search), stage = $('#stage'), canvas = $('#c'), now = $('#now'), pp = $('#pp'), beats = [...document.querySelectorAll('.beat')];
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches && !q.has('motion');
const REST = () => innerWidth < 720 ? 'Drag to turn it, or tap a room to go in.' : 'A sample house. Drag to turn it, or tap a room to go in.';
const say = (t) => { if (now.dataset.t === t) return; now.dataset.t = t; const s = document.createElement('span'); s.textContent = t; s.className = 'in'; now.replaceChildren(s); };

// ---------- the still: what shows first, and all that shows for reduced motion, a slow line, no WebGL, or a failure ----------
const pic = $('#still'), strip = $('#reel'), note = document.querySelector('.reel .note'), NOTE = note.textContent;
function still(why) {
  stage.classList.remove('live', 'playing', 'loading'); stage.classList.add('rest', 'plain'); soon(); canvas.hidden = true; pic.hidden = false; $('#beats').hidden = true; lay();
  const ask = why === 'calm' || why === 'light'; note.textContent = why === 'light' ? 'A picture of our sample house. The film draws it live and loads about 5 MB.' : 'A picture of our sample house, as the showroom draws it.';
  say('A sample house, lit by its own lamps'); pp.hidden = !ask; strip.classList.toggle('flat', pp.hidden);
  if (ask) { pp.setAttribute('aria-label', 'Play the film'); stage.classList.remove('rest'); pp.onclick = () => { pp.onclick = null; canvas.hidden = false; $('#beats').hidden = false; note.textContent = NOTE; begin(true); }; }
}
const webgl = () => { try { const c = document.createElement('canvas'); const gl = window.WebGL2RenderingContext && c.getContext('webgl2'); gl?.getExtension('WEBGL_lose_context')?.loseContext(); return !!gl; } catch { return false; } };

// The pictures further down wait (loading="lazy") until the first screen has what it needs; then they are fetched without waiting for a scroll, so no panel is ever seen empty. They say decoding="sync" for the same reason: with "async" the browser may paint the panel first and its picture a moment later
const soon = () => { for (const i of document.querySelectorAll('img[loading=lazy]')) i.loading = 'eager'; };

// ---------- the film ----------
let view = null, film = null, kit = null, playing = false, seen = true, wanted = true, THREE = null;
// the part of the stage the words leave free: the house is framed in it, and the film is centred on it
const alone = q.has('alone'); if (alone) stage.classList.add('alone'); // ?alone: the stage with no words on it, for the tool that makes the stills
const inset = () => { if (alone) return { left: 0, right: 0, top: 0, bottom: 0 }; const s = stage.getBoundingClientRect(), t = $('#say').getBoundingClientRect(), r = $('#reel').getBoundingClientRect(), wide = innerWidth >= 1024; return wide ? { left: Math.round(t.right - s.left + 8), right: Math.max(8, Math.round(t.left - s.left - 64)), top: 56, bottom: 20 } : { left: 0, right: 0, top: Math.round(t.bottom - s.top + 4), bottom: Math.round(s.bottom - r.top + 4) }; };
const lay = () => { const i = inset(); for (const k of ['left', 'right', 'top', 'bottom']) stage.style.setProperty('--f' + k[0], i[k] + 'px'); }; lay(); addEventListener('resize', lay); document.fonts?.ready.then(lay); if (alone) pic.hidden = true;
const script = (src) => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = no; document.head.append(s); });
const BEATS = () => [0, film.T.snap, film.T.pull, film.T.dark, film.T.end];
function tick() { // the four hairlines fill as the film goes
  if (!film) return; const t = film.over ? film.T.end : film.time, B = BEATS(); beats.forEach((b, k) => { const u = Math.min(1, Math.max(0, (t - B[k]) / (B[k + 1] - B[k]))); b.style.setProperty('--u', u.toFixed(4)); b.setAttribute('aria-current', String(t >= B[k] && (t < B[k + 1] || k === 3))); });
}
function state() { stage.classList.toggle('playing', playing); stage.classList.toggle('rest', !!film?.over); pp.setAttribute('aria-label', film?.over ? 'Play the film again' : playing ? 'Pause the film' : 'Play the film'); }
async function run(from) { // play while the stage is in view; rest when the last lamp is up
  if (!film || film.over || playing) return; playing = true; state(); const done = await film.play(from); playing = false;
  if (done) { film.end(); tick(); say(REST()); warm(); view.onPick = (room) => { location.href = './?focus=room:' + encodeURIComponent(room.name); }; }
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
    stage.classList.remove('plain', 'rest'); stage.classList.add('loading'); pp.hidden = false; strip.classList.remove('flat'); say('Loading the house');
    for (const f of ['house.js', 'landing/film.js', 'theme.js', '/vendor/three/build/three.module.min.js', '/vendor/three/examples/jsm/loaders/GLTFLoader.js', '/vendor/three/examples/jsm/utils/BufferGeometryUtils.js']) { const l = document.createElement('link'); l.rel = 'modulepreload'; l.href = f; document.head.append(l); } // asked for together, not one after the other finds it
    got = fetchPack(); await script('core.js'); const C = window.Core, json = async (f) => { const r = await fetch(f); if (!r.ok) throw new Error(f); return r.json(); };
    const [scan, sold, show, shapes, look, house, reel] = await Promise.all([json('sample-scan.json'), json('catalog.json'), json('showroom.json'), json('models/fixtures.json'), import('../theme.js'), import('../house.js'), import('./film.js')]);
    kit = reel; THREE = house.THREE; const catalog = C.loadCatalog(sold), home = C.furnish(C.load(scan), show, catalog, false), names = await pack(THREE).catch(() => false); got = null;
    try { await make(home, catalog, shapes, look.theme, house, force); } finally { THREE.Cache.enabled = false; THREE.Cache.clear(); }
    later = names;
  } catch (e) { console.warn(e); still('failed'); }
}
// Once the film is over, on a computer: the showroom's own model files, one more time and at the lowest priority, so that it opens at once. A phone is not sent them unasked.
let later = false; const warm = () => { if (!later || !matchMedia('(pointer: fine)').matches) return; for (const f of later) { const l = document.createElement('link'); l.rel = 'prefetch'; l.href = f; document.head.append(l); } later = false; };
async function make(home, catalog, shapes, theme, house, force) {
  view = house.createHouseView({ canvas, labelLayer: null, theme, house: home, catalog, shapes, inset }); await view.start({ asleep: true }); await view.shaders;
  film = kit.createFilm(view, { say, tags: $('#sizes'), inset }); film.warm(); view.wake(); film.at(0); view.liveOnce(); stage.classList.remove('loading'); stage.classList.add('live'); setTimeout(() => { pic.hidden = true; }, 600); soon();
  window.__film = film; window.__view = view; window.__bench = () => kit.benchFilm(view, film); window.__rest = () => { film.end(); tick(); state(); say(REST()); view.invalidate(); }; // for the tools that take pictures
  view.onDraw = ((draw) => () => { draw?.(); tick(); })(view.onDraw);
  if (q.has('t')) { const t = Number(q.get('t')) || 0; film.seek(t); tick(); say(film.caption(t)); state(); return; } // ?t=5200 holds one frame, for pictures
  if (q.has('end')) { window.__rest(); return; }
  wanted = true; if (seen || force) run(0); else state();
}
pp.addEventListener('click', () => { if (!film) return; if (film.over) return again(); if (playing) { wanted = false; film.pause(); } else { wanted = true; run(film.time); } });
beats.forEach((b, k) => b.addEventListener('click', async () => { if (!film) return; if (film.over) await again(false); wanted = true; film.pause(); await Promise.resolve(); playing = false; run(BEATS()[k]); }));
async function again(go = true) { // the film once more: the house is put back to sleep and a new film is made over it
  playing = false; view.sleep(); film = kit.createFilm(view, { say: (t) => say(t), tags: $('#sizes'), inset }); view.onPick = null; view.wake(); film.at(0); view.liveOnce(); window.__film = film; state(); if (go) { wanted = true; run(0); }
}
// nothing draws when the stage is out of view. Out and back in quickly comes as two changes in one call: the last one is how things are
new IntersectionObserver((all) => { const e = all.at(-1); seen = e.intersectionRatio > .35; if (!film) return; if (!seen) { if (playing) film.pause(true); else view.hush?.(); return; } // out of view: the film holds and not one more frame is drawn
  if (!film.over && !playing && wanted) run(film.time); else if (canvas.dataset.settled !== '1') view.invalidate(); }, { threshold: [0, .35, .6] }).observe(stage);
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

// ---------- the three films of the showroom: one screen, played once each when they come into view ----------
{ const screen = $('#screen'), steps = [...document.querySelectorAll('.step')], phone = () => innerWidth < 720, src = (k) => `landing/clips/${['room', 'swap', 'ask'][k]}-${phone() ? 'phone' : 'wide'}`;
  let cur = -1, vid = null, auto = false, started = false, first = true;
  function show(k, play = true) {
    cur = k; steps.forEach((s, n) => { s.setAttribute('aria-selected', String(n === k)); s.tabIndex = n === k ? 0 : -1; s.style.setProperty('--u', 0); }); screen.setAttribute('aria-labelledby', 'step-' + k);
    const old = [...screen.children], poster = document.createElement('img'); poster.loading = first ? 'lazy' : 'eager'; first = false; poster.decoding = 'sync'; poster.src = src(k) + (calm ? '-end.jpg' : '.jpg'); poster.alt = ['The showroom going into the living room.', 'The showroom swapping the sofa for one that fits.', 'The showroom answering a request for a change, typed in.'][k]; poster.className = 'on'; screen.append(poster);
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

// ---------- start ----------
const light = q.has('light') || !!navigator.connection && (navigator.connection.saveData || /2g|3g/.test(navigator.connection.effectiveType || '')); // a visitor saving data, or on a slow line, is asked before 5 MB of house is fetched
if (q.has('no3d') || !webgl()) still('none'); else if (calm) still('calm'); else if (light && !q.has('t') && !q.has('end')) still('light'); else { const go = () => begin(); if (document.readyState === 'complete') requestAnimationFrame(go); else addEventListener('load', () => requestAnimationFrame(go), { once: true }); }
