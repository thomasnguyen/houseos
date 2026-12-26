// The first screen's one choice, the start step, opening a scan, and which of the two houses is in view (docs/design/06-generate.md).
// home.js draws the dock for the house in view and calls paint() each time: it fills the start card and the house menu.
// house.js draws the house; build.js plays the build.
const C = window.Core, $ = (s) => document.querySelector(s), body = document.body;
const SAVED = 'room-makeover-v2', SEEN = 'house-in-view'; // the workbench's own saved state holds the opened scan, so both pages have one house
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches || new URLSearchParams(location.search).has('still'), short = (s) => (s.length > 16 ? s.slice(0, 16).trimEnd() + '…' : s), tick = (ms) => new Promise((ok) => setTimeout(ok, ms));
const GLIDE = 'cubic-bezier(0.16, 1, 0.3, 1)', store = (f) => { try { return f(); } catch { return undefined; } }, KEYS = { 'sample-house': 'sample', mine: 'mine', shared: 'live' }, NUM = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];
// Someone's own scan, as the workbench last left it. The plain sample the workbench opens by itself is not one.
function kept() {
  return store(() => { const s = JSON.parse(localStorage.getItem(SAVED)); if (!s || !s.house || !(s.own ?? !/^sample house$/i.test(s.house.name))) return null; const h = C.normaliseHouse(s.house); h.floors = h.floors.filter((f) => f.rooms.length); if (!C.roomsOf(h).length) return null; h.name = C.houseTitle(h); return C.lightUp(h, true); }) || null;
}

// show(house, view): make this the house the page is about. draw(still): draw the page; still: the camera is about to be placed anyway.
// house(), view(): what is in view now.
// link(): the slug of the shared house, or ''.
export function createStart({ draw, show, house, view, link = () => '' }) {
  const sets = { sample: null, mine: null, live: null }; let at = 'sample', mode = '', saved = true, notes = [], caption = '', refused = null, staged = false, going = '', coming = null, build = null, wantSkip = false, measuring = false, making = '', tools = null, open3d; const ready = new Promise((ok) => { open3d = ok; });
  const say = (t) => { if (t !== caption) { caption = t; const c = $('#caption'); if (c) c.textContent = t; } };
  const cls = () => { body.classList.toggle('step', mode === 'step'); body.classList.toggle('building', mode === 'load' || mode === 'build'); body.classList.toggle('away', !!mode); };

  // ---------- what home.js draws, plus this ----------
  function paint() {
    const mine = sets.mine, cur = going || at; for (const b of document.querySelectorAll('#menu [role="menuitemradio"]')) b.setAttribute('aria-checked', String(cur === KEYS[b.dataset.start]));
    $('#mine-name').textContent = mine ? short(C.houseTitle(mine.house)) : 'Your own house'; $('#mine-name').title = mine ? C.houseTitle(mine.house) : ''; $('#mine-line').textContent = mine ? (C.roomsOf(mine.house).some(r => r.source === 'measured' || r.source === 'measured-ceiling') ? 'Your measured room: ' : 'The scan you opened: ') + many(mine.house) : 'Start from measurements or a scan'; $('#sample-line').textContent = 'The dressed showroom: ' + many(sets.sample.house);
    { const l = sets.live; $('#shared').hidden = !l; if (l) { $('#shared-name').textContent = short(title(l.house)); $('#shared-line').textContent = 'Shared by link: ' + many(l.house); } }
    $('#menu [data-start="mine"] > svg:last-child').style.display = mine ? 'none' : ''; $('#another').hidden = !mine;
    $('#start-title').textContent = body.classList.contains('dropping') ? 'Drop it' : 'Your house'; $('#start-sub').textContent = refused ? 'Nothing was opened' : 'Start from measurements or a scan';
    { const x = $('#start-x'), back = at !== 'sample' ? 'Back to ' + name() : 'Back to the sample house'; x.dataset.start = key(); x.title = back + '  Esc'; x.setAttribute('aria-label', back); }
    $('#ways').hidden = !!refused || measuring; $('#room-form').hidden = !!refused || !measuring; $('#room-replace').hidden = !mine; $('#oops').hidden = !refused; cls();
  }
  const some = (n, w) => `${NUM[n] || n} ${w}${n === 1 ? '' : 's'}`, many = (h) => `${some(h.floors.length, 'floor')}, ${some(C.roomsOf(h).length, 'room')}`;
  const title = (h) => (dressed(h) ? 'Sample house' : C.houseTitle(h)), dressed = (h) => /^sample house$/i.test(h.name), name = () => (at === 'sample' ? 'Sample house' : at === 'mine' ? C.houseTitle(house()) : title(house())), key = () => Object.keys(KEYS).find((k) => KEYS[k] === at);

  // The chips come back under a mouse that is only resting there. Until it moves, that is not pointing at a room.
  let resting = false, spot = null; const rest = () => { resting = true; spot = null; };
  addEventListener('pointermove', (e) => { if (!resting) return; if (!spot) spot = [e.clientX, e.clientY]; else if (Math.hypot(e.clientX - spot[0], e.clientY - spot[1]) > 3) resting = false; }, true);

  // ---------- the start step ----------
  // The lamps go where they were last asked to go, once the camera is home.
  let aim = 1; async function dim(to) { aim = to; const v = view(); if (!v) return; while (v.moving()) await tick(30); if (aim === to && v === view()) v.lamps(to, 220); }
  const dark = (v) => { aim = 0; return v.lamps(0, 300, 40); }; // a dim still waiting for the camera must not cut in: this one has to finish
  const clean = () => { const u = new URL(location.href); u.hash = ''; if (at === 'live' && link()) u.searchParams.set('house', link()); else if (sets.live) u.searchParams.delete('house'); if (u.href !== location.href) history.replaceState(null, '', u); }; // the address names the shared house while it is in view
  function step(why = null) {
    clean(); mode = 'step'; staged = false; refused = why; measuring = false; notes = []; const v = view(); if (v && v.focus.level !== 'house') v.focusHouse(); else draw(); dim(.4);
    import('./build.js').catch(() => {}); (why ? $('#other') : $('#ways button')).focus({ preventScroll: true }); // the card has the keyboard
  }
  function leave() { const had = $('#startcard').contains(document.activeElement); mode = ''; rest(); refused = null; draw(); dim(1); if (had) $('#which')?.focus({ preventScroll: true }); }
  function refuse(why, file) { coming = null;
    const o = $('#oops'), size = file ? (file.size < 1e6 ? `${Math.max(1, Math.round(file.size / 1e3))} KB` : `${Math.round(file.size / 1e6)} MB`) : '', safe = at !== 'sample' ? 'your house is untouched' : 'the sample house is untouched';
    o.querySelector('b').textContent = why.head; o.querySelector('span').textContent = why.body; o.querySelector('small').textContent = [file && file.name, size, safe].filter(Boolean).join(' · '); step(why);
  }
  async function take(file) {
    if (!file || busy()) return; if (mode !== 'step') step(); const most = C.SCAN_MOST.bytes; if (file.size > most) return refuse(C.refusal('heavy', file.size), file);
    let text; try { text = await file.text(); } catch { return refuse(C.refusal('unread'), file); }
    const r = C.readScan(text); if (r.refused) return refuse(r.refused, file); return open(r, { file });
  }
  async function sample(live) { // the sample scan, whole, as it was measured
    if (busy()) return; let text; try { const r = await fetch('sample-scan.json'); if (!r.ok) throw 0; text = await r.text(); } catch { return refuse(C.refusal('unread')); }
    return open(C.readScan(text), { live });
  }

  // ---------- opening a scan ----------
  const busy = () => mode === 'load' || mode === 'build' || !!going;
  function keep(h) { const old = store(() => JSON.parse(localStorage.getItem(SAVED))) || {}; saved = store(() => { localStorage.setItem(SAVED, JSON.stringify({ ...old, house: h, scanned: h, room: null, original: null, opts: [], pick: -1, sel: null, tab: 'makeover', own: true })); return true; }) || false; }
  const seen = () => { if (at !== 'live') store(() => localStorage.setItem(SEEN, at)); };
  // A view for a house, made and ready but out of sight: every model in, every shader built.
  async function raise(h) {
    const c = document.createElement('canvas'), tags = document.createElement('div'); c.style.visibility = 'hidden'; tags.className = 'tags'; tags.style.display = 'none'; c.setAttribute('aria-label', `${C.houseTitle(h)} in 3D, lit from inside`); $('#c').after(c); $('#tags').after(tags);
    let v; const was = window.__house; try { v = tools.make(h, c, tags); window.__house = was; await v.start({ asleep: true }); await v.shaders; return v; } catch (e) { window.__house = was; if (v) v.destroy(); else { c.remove(); tags.remove(); } throw e; }
  }
  // Put one view in the other's place. Called in the dark, or under a fade.
  function swap(to, h, v) { const old = view(); if (old && old !== v) old.sleep(); at = to; sets[to] = { fresh: sets[to]?.fresh, house: h, view: v }; show(h, v); clean(); seen(); aim = 1; return old; }
  async function fade(v) { const c = v.renderer.domElement; await Promise.race([v.settled(), tick(4000)]); await c.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 220, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' }).finished.catch(() => {}); }
  async function appear(to, h, v) { // no motion: the finished, lit house fades in over the one that was there
    const old = view(), c = v.renderer.domElement; v.wake(); c.style.opacity = '0'; await Promise.race([v.settled(), tick(4000)]); c.style.opacity = ''; if (old) old.renderer.domElement.after(c); await fade(v); swap(to, h, v);
  }
  async function open({ house: h, notes: said }, { file, live = false } = {}) {
    mode = 'load'; coming = h; staged = live; refused = null; notes = []; wantSkip = false; making = C.houseTitle(h); caption = live ? 'Sample scan playing' : 'Reading the scan'; draw();
    tools ??= await ready; if (!tools) { keep(h); if (!saved) return refuse(C.refusal('draw'), file); location.href = 'workbench.html?house=mine&tab=arrange'; return; } // no 3D on this device: the plan view takes it from here
    let v, veil; const former = sets.mine && sets.mine.view, old = view(), oldC = old.renderer.domElement;
    try {
      const code = import('./build.js');
      if (still()) { if (aim === 1) dim(.4); await code; v = await raise(h); await appear('mine', h, v); }
      else {
        // The lamps go out, then the dark house fades into the night. Making the new view holds the page for up to 0.4 s: that
        // starts once the fade is running, and the browser runs a fade by itself, so nothing on screen is seen to stop.
        while (old.moving()) await tick(30); await dark(old); veil = old.backdrop(); veil.style.pointerEvents = 'none'; $('#c').before(veil);
        const out = oldC.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 220, easing: GLIDE, fill: 'forwards' }); await out.ready; await new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok)));
        const { createBuild } = await code; v = await raise(h); build = createBuild(v, { say, slow: live ? 450 : 0 }); build.warm(); await out.finished;
        mode = 'build'; swap('mine', h, v); const c = v.renderer.domElement; c.style.opacity = '0'; v.wake(); const done = build.play(); // the pile of slabs is drawn: it fades in over the same night
        const come = c.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 220, easing: GLIDE }); c.style.opacity = ''; come.finished.catch(() => {}).then(() => veil.remove()); out.cancel(); if (wantSkip) build.skip(); await done;
      }
    } catch (e) { console.warn(e); build = null; veil?.remove(); oldC.getAnimations().forEach((a) => a.cancel()); if (v && v !== view()) v.destroy(); if (view() === v) location.reload(); return refuse(C.refusal('draw'), file); }
    build = null; if (former && former !== v) former.destroy(); keep(h); notes = saved ? said : [...said, "This browser couldn't keep this scan. It lasts until you close the page."];
    sets.mine.fresh = JSON.stringify(h); mode = ''; coming = null; staged = false; rest(); draw(); // the chips and the card come in. The camera has kept their room free since the first frame of the build
    if (notes.length) { const dismiss = (e) => { if (e.target.closest('[data-start=skip]')) return; removeEventListener('click', dismiss); notes = []; draw(); }; addEventListener('click', dismiss); } // on click, not on press: nothing may move under a finger
  }
  function skip() { wantSkip = true; build?.skip(); }

  // ---------- there and back ----------
  // The house in view now has a link of its own, and is the shared house from here on. The sample house or the scan it came from goes back to how it was opened.
  function share() { if (at === 'live') return clean(); const s = sets[at], old = sets.live; sets.live = { house: s.house, view: s.view }; sets[at] = s.fresh ? { fresh: s.fresh, house: JSON.parse(s.fresh), view: null } : null; at = 'live'; if (old?.view && old.view !== s.view) old.view.destroy(); clean(); draw(); }
  async function visit(to) {
    if (busy() || to === at || !sets[to]) return; going = to; mode = ''; refused = null; notes = []; draw(); const s = sets[to]; const old = view();
    try {
      if (!s.view) { dim(.4); s.view = await raise(s.house); }
      if (still()) { await appear(to, s.house, s.view); going = ''; draw(); return; }
      while (old.moving()) await tick(30); await dark(old); swap(to, s.house, s.view); going = ''; draw(true); s.view.wake(); s.view.lightsOn(0, Math.min(90, 1200 / Math.max(1, C.roomsOf(s.house).length - 1))); s.view.liveOnce();
    } catch (e) { console.warn(e); going = ''; draw(); dim(1); }
  }

  // ---------- controls ----------
  document.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return; const d = b.dataset.start; if (!d) return;
    if (d === 'skip') return skip(); if (busy()) return;
    if (d === 'sample-house') { if (at !== 'sample') visit('sample'); else if (mode === 'step') leave(); }
    else if (d === 'mine') { if (at === 'mine') { if (mode === 'step') leave(); } else if (sets.mine) visit('mine'); else if (mode !== 'step') step(); }
    else if (d === 'shared') { if (at === 'live') { if (mode === 'step') leave(); } else visit('live'); }
    else if (d === 'another') step(); else if (d === 'measure') { measuring = true; draw(); $('#room-form [name=width]').focus(); } else if (d === 'ways') { measuring = false; draw(); $('[data-start=measure]').focus(); } else if (d === 'file') $('#file').click(); else if (d === 'scan') sample(false); else if (d === 'phone') { if (phone) phone.postMessage('scan'); else sample(true); }
  });
  // Inside the iPhone app (ios/): "Scan with your phone" is the real scanner, and its scan comes back through receiveScan. True: it is being opened.
  const phone = window.webkit?.messageHandlers?.roomScanner;
  if (phone) { const b = $('[data-start="phone"]'); b.querySelector('b').textContent = 'Scan with this device'; b.querySelector('small').textContent = 'Room by room, with LiDAR. It opens here when you finish.'; b.querySelector('em').remove(); }
  window.receiveScan = async (text) => { await ready; while (busy()) { skip(); await tick(100); } if (mode !== 'step') step(); const r = C.readScan(text); if (r.refused) { refuse(r.refused); return false; } open(r); return true; };
  $('#room-form').addEventListener('submit', (e) => {
    e.preventDefault(); if (busy()) return; const f = e.currentTarget, k = f.elements.unit.value === 'ft' ? .3048 : 1;
    const w = Number(f.elements.width.value) * k, d = Number(f.elements.namedItem('length').value) * k, height = Number(f.elements.height.value) * k, bad = f.querySelector('.bad');
    if (!Number.isFinite(w) || !Number.isFinite(d) || w < 1 || d < 1 || w > 20 || d > 20 || w * d <= 5) { bad.textContent = 'Use lengths from 1 to 20 metres, with a floor area over 5 m².'; bad.hidden = false; return; }
    if (!Number.isFinite(height) || height < 1.8 || height > 6) { bad.textContent = 'Use a ceiling height from 1.8 to 6 metres.'; bad.hidden = false; return; }
    const openings = [];
    for (const suffix of ['', '2']) { const wall = f.elements['doorWall' + suffix].value; if (wall === '') continue;
      const wf = f.elements['doorWidth' + suffix], sf = f.elements['doorStart' + suffix], width = Number(wf.value) * k, start = Number(sf.value) * k, len = +wall % 2 ? d : w;
      if (!wf.value || !sf.value || !Number.isFinite(width) || !Number.isFinite(start) || width < .2 || start < 0 || start + width > len + 1e-6) { bad.textContent = 'Give a door width of at least 0.2 metres and a distance from the corner; the door must fit on its wall.'; bad.hidden = false; return; }
      if (openings.some((o) => o.edge === +wall && start < o.start + o.width - 1e-6 && o.start < start + width - 1e-6)) { bad.textContent = 'The doors overlap on that wall. Check their widths and distances from the corner.'; bad.hidden = false; return; }
      openings.push({ type: 'door', edge: +wall, width, start });
    }
    bad.hidden = true; const h = C.normaliseHouse({ name: 'My house', floors: [{ name: 'Main floor', rooms: [{ name: 'Living room', source: 'measured-ceiling', poly: [[0, 0], [w, 0], [w, d], [0, d]], height, openings, items: [] }] }] });
    measuring = false; open({ house: C.lightUp(h, true), notes: [openings.length ? 'This room has only the doors you entered. Check other doors, windows and existing furniture yourself.' : 'This room starts without doors, windows or existing furniture. Check those yourself.'] });
  });
  $('#file').addEventListener('change', (e) => { const f = e.target.files[0]; e.target.value = ''; take(f); });
  addEventListener('keydown', (e) => {
    if (body.classList.contains('building')) { if (['Escape', ' ', 'Enter'].includes(e.key)) { e.preventDefault(); e.stopImmediatePropagation(); skip(); } } else if (mode === 'step' && e.key === 'Escape') { e.stopImmediatePropagation(); leave(); }
  }, true);
  // a file held over the page: nearly dark, and the card's title says what to do. Browsers say nothing reliable when it leaves, so silence for a moment means it has.
  let over = 0, before = ''; const files = (e) => e.dataTransfer && [...e.dataTransfer.types].includes('Files');
  function gone(dropped) { clearTimeout(over); over = 0; body.classList.remove('dropping'); if (dropped) return; if (before === 'step') { draw(); dim(.4); } else leave(); }
  addEventListener('dragover', (e) => { if (!files(e)) return; e.preventDefault(); if (busy() || body.classList.contains('plain')) return; if (!over) { before = mode; body.classList.add('dropping'); if (mode !== 'step') step(); else draw(); dim(.08); } clearTimeout(over); over = setTimeout(gone, 260); });
  addEventListener('drop', (e) => { if (!files(e)) return; e.preventDefault(); if (busy()) return; const f = e.dataTransfer.files[0]; gone(true); draw(); dim(.4); take(f); });

  return {
    paint, leave, get mode() { return mode; }, get making() { return making; }, get caption() { return caption; }, get staged() { return staged; }, short: () => short(name()),
    get at() { return at; }, get busy() { return !!mode || !!going; }, get resting() { return resting; }, get own() { return at === 'mine'; }, get changed() { const s = sets[at]; return at !== 'live' && !!s?.fresh && JSON.stringify(s.house) !== s.fresh; }, /* a house without a link that is not as it was opened */ get dressed() { return at === 'sample' || (at === 'live' && dressed(house())); }, get key() { return key(); }, name, share, live: () => sets.live, say(t) { notes = [t]; draw(); }, get coming() { return coming; }, // coming: the house a build is on its way to
    // which house the page opens on: the one the address names (coming back from the workbench), else the one that was in view
    first(sample, shared) {
      const want = new URLSearchParams(location.hash.slice(1)).get('house') || store(() => localStorage.getItem(SEEN)), mine = kept(); sets.sample = { fresh: JSON.stringify(sample), house: sample, view: null }; if (mine) sets.mine = { fresh: JSON.stringify(mine), house: mine, view: null };
      if (shared) { sets.live = { house: shared, view: null }; at = 'live'; } else if (mine && want === 'mine') at = 'mine'; seen(); return sets[at].house;
    },
    counts(scan) { $('#scan-line').textContent = `The sample house as it was measured: ${many(C.load(scan))}, nothing added.`; $('#file-line').textContent = `A .json file from the ${C.NAME} scanner or Apple RoomPlan.`; },
    told: () => (mode || going ? '' : notes.join(' ')), // what a scan had to say, until the next click
    stage(v, make) { tools = { make }; sets[at].view = v; open3d(tools); if (mode === 'step' || mode === 'load') dim(.4); },
    failed() { open3d(null); }, // no 3D here
    dot: (theme, r) => ((at === 'sample' || (at === 'live' && dressed(house()))) && Object.hasOwn(theme.dots, r.name) ? theme.dots[r.name] : theme.dot),
    tries(room) { const rs = C.roomsOf(house()).filter(C.furnishable), a = room || C.defaultRoom(house()); if (!a) return []; const low = (r) => r.name.toLowerCase(), b = rs.find((r) => r !== a) || a; return [`Make the ${low(a)} cosier, under $1,500`, a.items.some((i) => i.type !== 'fixture') ? `Swap one piece in the ${low(a)} for something smaller` : `Furnish the ${low(a)} for two`, `Calmer colours in the ${low(b)}`]; },
  };
}
