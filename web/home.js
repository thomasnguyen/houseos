// The first screen: HouseOS, the house at night and what floats over it. This file says what is in view, answers the controls.
// The house itself is drawn by house.js; the dock, the chips and the slot by dock.js; a picked piece is arrange.js; asking for a change is
// lamp.js; starting from a scan, and which house is in view, is start.js.
import { createStart } from './start.js';
import { createDock, set } from './dock.js';
import { createLamp } from './lamp.js';
import { createLive, slugIn, brokenIn } from './live.js';
import { createLink, price } from './link.js';
import { createShare } from './share.js';
import { createKeeps } from './keeps.js';
import { begin, hush } from './errors.js';
const C = window.Core, $ = (s) => document.querySelector(s), body = document.body, q = new URLSearchParams(location.search);
// ?showroom&link=<a shop's address>, from the landing page. It is taken out of the address at once, so a reload does not read it again. ours: it came from our own page
const sent = q.get('link'), ours = (() => { try { return new URL(document.referrer).origin === location.origin; } catch { return false; } })();
if (sent !== null) { const u = new URL(location.href); u.searchParams.delete('link'); if (!u.search) u.search = '?showroom'; history.replaceState(history.state, '', u.href.replace(/([?&]showroom)=(?=&|#|$)/, '$1')); }
const bare = q.has('bare'); if (bare) body.classList.add('bare');
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const money = (n) => '$' + Math.round(n).toLocaleString('en-US'), area = (r) => Math.abs(C.area(r.poly)), count = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`, once = (store, key) => { try { const s = window[store], had = s.getItem(key); s.setItem(key, '1'); return !had; } catch { return true; } }; // `store` by name: with storage blocked, even naming window.localStorage throws
let picked = (() => { try { return !!localStorage.getItem('showroom-picked'); } catch { return false; } })(), turn = false; // the line about tapping a piece goes for good with the first pick, the one about turning with the first press
let house = null, view = null, catalog = [], theme = { dots: {}, dot: '#ffb456' };
const hands = () => view && view.arranger; // each house's view has an arranger of its own: what is selected, tried and undoable there
// what a room's list shows: its pieces, then the lights that belong to it. The laptops are dressing and are not listed. A ceiling light we put in a scan is listed and not counted.
const listed = (r) => [...r.items, ...r.fittings.filter((f) => f.kind !== 'laptop')], tally = (r) => { const all = listed(r), n = all.filter((i) => i.added).length; return count(all.length - n, 'piece') + (n ? ` · ${n} added` : ''); };
// 19: the sound comes after the house and nothing waits for it (docs/design/19-sound.md). On from the first tap or key; the button beside the name says so, turns it off, and is remembered
let sound = null, coming = null; const cue = (...a) => { sound?.cue(...a); }, bell = $('#sound');
const PRESS = (b) => { if (b.getAttribute('aria-disabled') === 'true') return null; const d = b.dataset, open = b.getAttribute('aria-expanded'), on = b.getAttribute('aria-pressed'); return b.id === 'mic' ? null : b.id === 'orb' ? 'lamp' : b.matches('.x, .done') ? 'close' : open || d.do === 'slot' || b.hasAttribute('aria-haspopup') ? ((open ?? String(dock.sheetOpen)) === 'true' ? 'close' : 'open') : on ? (on === 'true' ? 'toggleOff' : 'toggleOn') : 'tap'; }; // which control is which recording
const hear = () => (coming ??= import('./sound.js').then((kit) => { sound = window.__sound = kit.createSound({ button: bell, file: 'sound/buttons.m4a', press: PRESS }); bell.onclick = null; sound?.hush(listening); return sound; }).catch((e) => { console.warn(e); coming = null; bell.hidden = true; /* no sound to be had: no button that says there is */ })); bell.onclick = () => hear().then((s) => s?.toggle());
let listening = false; const hushed = (on) => { listening = on; sound?.hush(on); }; // while the microphone is open nothing plays, and its own button is silent
// The shared house, the shop links and who else is here. Off, and out of sight, when there is no Convex address (live.js).
const tell = (...a) => share.tell(...a), live = createLive({ draw: () => house && draw(), hush, tell, now: (slug) => (slug ? start.live() && { house: start.live().house, view: start.live().view } : { house, view }), took: () => { share.made(); start.share(); }, started: (status, lib) => { begin(lib, status.sentryDsn); lamp.relive(); } });
// what a piece costs, in words: the catalog's made-up price, or what the shop's page said
const linked = (i) => /^link-/.test(i?.sku || ''), typed = (i) => /^typed-/.test(i?.id || ''), unknown = (i) => typed(i) || (linked(i) && !(i.price > .000001)), incomplete = (l) => l.some(unknown);
const worth = Object.assign((i) => (typed(i) ? 'size you typed · price not confirmed' : linked(i) ? price(live.product(i.sku)) || (unknown(i) ? 'price not confirmed' : money(i.price)) : money(i.price)), { linked, typed, unknown, incomplete, live: () => live.on && !!live.status.firecrawl, pic: (i) => (linked(i) || typed(i) ? `<img data-shot="${esc(i.id)}" alt="" hidden>` : `<img src="cards/${encodeURIComponent(i.sku.toLowerCase())}.jpg" alt="">`), fine: (l) => [l.some((i) => i.sku && !linked(i)) ? 'Sample catalog, prices are made up' : '', l.some(linked) ? 'Shop prices come from linked pages' : '', l.some(typed) ? 'Typed sizes have no price' : '', incomplete(l) ? 'Some prices are not included in US dollar totals' : ''].filter(Boolean).join('. '), short: (l) => (incomplete(l) ? 'Total incomplete' : !l.some(linked) ? 'Sample prices' : l.every(linked) ? 'Shop prices' : 'Shop + sample prices') });
const shots = () => { for (const img of document.querySelectorAll('img[data-shot]')) { if (img.dataset.done) continue; img.dataset.done = '1'; const i = house && C.roomsOf(house).flatMap((r) => r.items).find((i) => i.id === img.dataset.shot); if (i && view) hands().shot(i).then((s) => { img.src = s; img.hidden = false; }, (e) => console.warn(e)); } }; // a linked piece has no picture of its own we may use: its shape is drawn
const start = createStart({ link: () => live.slug, draw: (calm) => house && draw(calm), show: (h, v) => { hands()?.leave(); house = h; view = v; }, house: () => house, view: () => view });
const dock = createDock({ start, view: () => view, draw: () => draw(), quiet: () => house && quiet(), lamp: () => lamp, link: () => link, worth, money, esc, count, area, listed, tally });
const lamp = createLamp({ cue, hush: hushed, start, dock, at: () => at(), draw: (calm) => house && draw(calm), view: () => view, hands, catalog: () => catalog, worth, live, money, esc, count, other: () => link.shut(false, true) });
const link = createLink({ cue, live, dock, at: () => at(), draw: (calm) => house && draw(calm), view: () => view, hands, esc, tell, clear: () => lamp.dismiss(), keys: (on) => lamp.keys(on), other: () => lamp.shut() });
const share = createShare({ live, at: () => at(), view: () => view, dock, esc, C });
const keeps = createKeeps({ live, at: () => at(), start, dock, esc, hush, other: () => { share.shut(false); lamp.shut(); } });
// what is in view, once, for everything that draws it
function at() {
  const f = view ? view.focus : { level: 'house', floor: null, room: null }, floor = f.floor == null ? null : house.floors[f.floor], room = floor && f.room ? floor.rooms.find((r) => r.id === f.room) : null, id = hands()?.selected;
  return { house, level: f.level, k: f.floor, floor, room, piece: (room && id && [...room.items, ...room.fittings].find((i) => i.id === id)) || null, rooms: C.roomsOf(house), away: !!start.mode, look: live.locked(house), dot: (r) => start.dot(theme, r) };
}

// ---------- drawing: the words first, then the sizes, then the camera makes room ----------
function draw(calm) { // calm: the camera is about to travel, or to be placed, and takes the new frame by itself
  if (view) { lamp.heed(); link.heed(); } const w = at(), { level, room, piece } = w; body.classList.remove('lv-house', 'lv-floor', 'lv-room'); body.classList.add('lv-' + level); body.classList.toggle('look', w.look); // look: this house came by a view-only link
  if (level !== 'house') turn = false; if (piece && !picked) { picked = true; once('localStorage', 'showroom-picked'); }
  link.paint(); share.paint(); keeps.paint(); dock.paint(w); lamp.paint(); start.paint(); hands()?.paint(room); dock.lay(w); dock.fit(piece ? piece.id : null, hands()?.picks); hands()?.slideCards(); quiet(); lamp.after(); shots(); live.here(w.room?.id, piece?.id); live.poke();
  if (!calm && view && start.mode !== 'load' && start.mode !== 'build') view.refit(); // only when the free part of the window changed
}
// the one line over the chips: what a scan had to say, or how to begin
function quiet() {
  const { level, room, piece, look } = at(), told = look ? '' : lamp.hint(level);
  dock.say(start.mode || piece || link.card || link.line || lamp.open || dock.menuOpen || (dock.sheetOpen && dock.kind !== 'answer') ? '' : (level === 'house' && start.told()) || (lamp.ears.peeking() ? told : level === 'house' && link.hint ? `${turn ? 'Drag to turn. ' : ''}Paste a sofa link to see if it fits.` : level === 'house' && turn ? (told && 'Drag to turn. Tap Ask to change a room.') || 'Drag to turn. Tap a floor to open it.' : look ? '' : room && !picked && room.items.some(C.movable) ? (told && !matchMedia('(min-width: 1024px)').matches ? `Tap a piece, or tap Ask to change ${C.furnishable(room) ? 'the' : 'a'} room` : 'Tap a piece to move or swap it') : told));
}

// ---------- what the controls do ----------
const seen = new Map(); // for a row that stands for several pieces: the one its last click went to
document.addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
  if (d.act) { if (!start.busy) hands()?.act(d.act, b); } else if (d.do === 'slot') dock.toggle(); else if (d.do) dock.press(b); else if (b.id === 'again') location.reload();
  else if (start.mode === 'step' && d.level === 'house') start.leave(); // the mark, from the start step
  else if (!view || start.busy) return; else if (d.ans || d.lamp || d.eg) return; // lamp.js has them
  else if (d.piece) { const w = at(), ids = d.piece.split(' ').map(decodeURIComponent), now = hands().selected, i = w.room && listed(w.room).find((i) => i.id === ids[(ids.indexOf(ids.includes(now) ? now : seen.get(d.piece)) + 1) % ids.length]); if (i) { seen.set(d.piece, i.id); view.onTap(i); } } // two of a kind: each click goes to the next, also after the first was let go
  else if (d.room) view.focusRoom(d.room); else if (d.floor) view.focusFloor(Number(d.floor)); else if (d.level === 'house') { if ('list' in d) dock.list(); view.focusHouse(); }
});
// a room's name points at the house: resting on it brings that room's lights up
for (const box of [$('#chips'), $('#slot')]) {
  box.addEventListener('pointerover', (e) => { if (!view || start.busy || start.resting || e.pointerType === 'touch' || view.focus.level === 'room') return; const b = e.target.closest('button[data-room]'); view.hint(b ? b.dataset.room : null); });
  box.addEventListener('pointerleave', () => { if (view && !start.busy && view.focus.level !== 'room') view.hint(null); });
}
addEventListener('keydown', (e) => { // Escape goes one step at a time; the menu, the lamp and the start step answer it before this
  if (start.busy) return; const out = e.key === 'Escape'; if (out && (share.open || keeps.open)) return; if (out && dock.sheetOpen && !view?.held) return dock.toggle(false);
  if (hands()?.key(e)) return; if (out && view && view.focus.level !== 'house') view.back();
});
addEventListener('resize', () => { if (house) draw(); });

// ---------- start ----------
const handed = $('#handoff'); clearTimeout(window.__handed); // the landing page's last frame, if the visitor came through it (index.html)
const plain = (html) => { handed?.remove(); $('#poster').src = 'poster.jpg'; $('#wait').hidden = true; $('#plain').innerHTML = html; dock.plain(); };
let late;
try {
  late = setTimeout(() => { $('#wait').hidden = false; }, 600);
  const json = async (f) => { const r = await fetch(f); if (!r.ok) throw new Error(`${f}: ${r.status}`); return r.json(); };
  const slug = slugIn(location.search), shared = slug ? live.open(slug).then((h) => ({ h }), (e) => ({ e })) : null; if (slug) $('#wait').textContent = 'Opening the shared house';
  const found = Promise.race([live.locate(), new Promise((ok) => setTimeout(ok, 1500))]), offers = json('examples.json').then(link.examples, () => {});
  const [scan, sold, show, shapes, look, kit, arrange] = await Promise.all([json('sample-scan.json'), json('catalog.json'), json('showroom.json'), json('models/fixtures.json'), import('./theme.js'), import('./house.js'), import('./arrange.js')]);
  catalog = C.loadCatalog(sold); const got = shared ? await shared : null; await found; if (!handed) link.begin(); house = start.first(C.furnish(C.load(scan), show, catalog, q.get('floors') === 'all'), got?.h); start.counts(scan); theme = look.theme; draw(); // out of sight until the house is ready: the camera's first frame needs its sizes
  try {
    const inset = () => (bare ? { left: 0, right: 0, top: 0, bottom: 0 } : dock.inset());
    const make = (house, canvas, labelLayer) => { // one house, one view, one canvas: start.js makes a second for an opened scan
    const v = kit.createHouseView({ canvas, labelLayer, theme, house, catalog, shapes, inset });
    v.onFocus = (f, starting) => { view = v; if (starting) { lamp.travel(f, true); v.arranger.leave(); draw(true); } else lamp.travel(f, false); }; v.onDraw = () => { if (v === view) { dock.place(); share.place(); link.place(); } }; v.onPick = (room, k) => (start.busy ? null : v.focus.level === 'house' ? v.focusFloor(k) : v.focusRoom(room.id));
    v.arranger = arrange.createArranger({ view: v, house, catalog, locked: () => live.locked(house), look: theme.piece, draw, dock, set, money, esc, cue, worth, extra: () => live.products(), changed: (what, words) => { if (what === 'paste') return link.open(); if (words) tell(words); if (what) link.changed(what); } }); Object.assign(v.arranger.ask, lamp.ears, { spent: () => lamp.ears.spent() || link.spent() }); return v; }, v = make(house, $('#c'), $('#tags'));
    // the opening plays on the first look only; ?open=1500 plays it anyway, that many milliseconds late, so a film can catch the dark house
    const first = once('sessionStorage', 'showroom-opened') || start.at !== 'sample';
    await v.start({ open: (first && !handed) || q.has('open'), wait: 200 + (Number(q.get('open')) || 0) }); view = v; clearTimeout(late); $('#wait').hidden = true; draw(); dock.arrive(); let landed; const down = handed ? new Promise((ok) => { landed = ok; }) : null; // the landing page's last frame has to lie exactly over our house: nothing may move it until that is gone
    if (handed) { const lift = () => { if (!v.resting()) return requestAnimationFrame(lift); handed.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 280, easing: 'ease-in-out', fill: 'forwards' }).finished.finally(() => { handed.remove(); landed(); }); }; requestAnimationFrame(() => requestAnimationFrame(lift)); } // our own house is under it, in the same place
    start.stage(v, make); if (got && !got.h) tell(got.e ? 'The shared house can’t be reached right now. This is the sample house.' : 'No house was found behind this link. Part of it may be missing, so ask for it again. This is the sample house.', { ms: 0, ...(got.e ? { label: 'Try again', act: () => location.reload() } : {}) });
    if (got?.h && live.locked(got.h)) tell('This is a view-only link. You can look around, but not change anything. What others change shows up here.', { ms: 12000 });
    if (brokenIn(location.search)) tell('This link is incomplete, so it opens no house. Ask for it again. This is the sample house.', { ms: 0 });
    (window.requestIdleCallback || setTimeout)(async () => { await down; await offers; link.begin(); if (live.there) draw(); if (await live.start()) { draw(); keeps.returned(); if (sent) link.arrive(sent, ours); } }); // after the first picture: the house never waits for the server
    if (view.focus.level === 'house' && !start.busy && once('localStorage', 'showroom-turned')) { turn = true; quiet(); $('#c').addEventListener('pointerdown', () => { turn = false; quiet(); }, { once: true }); }
  } catch (e) { console.warn(e); clearTimeout(late); view = null; start.failed(); plain('<p>This browser can’t draw the 3D house. The plan view still works.</p><a class="btn main" href="workbench.html">Open the plan view</a>'); }
} catch (e) { console.warn(e); clearTimeout(late); start.failed(); plain('<p>The showroom didn’t load. Check the connection and reload.</p><button class="btn main" id="again">Reload</button>'); }
setTimeout(hear, 200); // the house is up, or it is not coming: now the sound
