// The first screen: HouseOS, the house at night and what floats over it. This file says what is in view, answers the controls and hands
// a request to workbench.html. The house itself is drawn by house.js; the dock, the chips and the slot by dock.js; a picked piece is
// arrange.js; starting from a scan, and which house is in view, is start.js.
import { createStart } from './start.js';
import { createDock, set } from './dock.js';
const C = window.Core, $ = (s) => document.querySelector(s), body = document.body, q = new URLSearchParams(location.search);
const bare = q.has('bare'); if (bare) body.classList.add('bare');
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const money = (n) => '$' + Math.round(n).toLocaleString('en-US'), area = (r) => Math.abs(C.area(r.poly)), count = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`, once = (store, key) => { try { const s = window[store], had = s.getItem(key); s.setItem(key, '1'); return !had; } catch { return true; } }; // `store` by name: with storage blocked, even naming window.localStorage throws
const TRIES = { house: ['Make the living room cosier for movie nights, under $1,500', 'Swap the living room sofa for something smaller', 'Calmer colours in the main bedroom'], living: ['Cosier for movie nights, under $1,500', 'Swap the sofa for something smaller', 'More light for reading'], room: ['Make this room cosier, under $1,500', 'Swap one piece for something smaller', 'More light for reading'] };
let picked = (() => { try { return !!localStorage.getItem('showroom-picked'); } catch { return false; } })(), turn = false; // the line about tapping a piece goes for good with the first pick, the one about turning with the first press
let house = null, view = null, theme = { dots: {}, dot: '#ffb456' };
const hands = () => view && view.arranger; // each house's view has an arranger of its own: what is selected, tried and undoable there
// what a room's list shows: its pieces, then the lights that belong to it. The laptops are dressing and are not listed. A ceiling light we put in a scan is listed and not counted.
const listed = (r) => [...r.items, ...r.fittings.filter((f) => f.kind !== 'laptop')], tally = (r) => { const all = listed(r), n = all.filter((i) => i.added).length; return count(all.length - n, 'piece') + (n ? ` · ${n} added` : ''); };
const start = createStart({ draw: (calm) => house && draw(calm), show: (h, v) => { hands()?.leave(); house = h; view = v; }, house: () => house, view: () => view });
const dock = createDock({ start, view: () => view, draw: () => draw(), quiet: () => house && quiet(), money, esc, count, area, listed, tally });
// what is in view, once, for everything that draws it
function at() {
  const f = view ? view.focus : { level: 'house', floor: null, room: null }, floor = f.floor == null ? null : house.floors[f.floor], room = floor && f.room ? floor.rooms.find((r) => r.id === f.room) : null, id = hands()?.selected;
  return { house, level: f.level, k: f.floor, floor, room, piece: (room && id && [...room.items, ...room.fittings].find((i) => i.id === id)) || null, rooms: C.roomsOf(house), away: !!start.mode, dot: (r) => start.dot(theme, r) };
}

// ---------- drawing: the words first, then the sizes, then the camera makes room ----------
function draw(calm) { // calm: the camera is about to travel, or to be placed, and takes the new frame by itself
  const w = at(), { level, room, piece } = w; body.classList.remove('lv-house', 'lv-floor', 'lv-room'); body.classList.add('lv-' + level);
  if (level !== 'house') turn = false; if (piece && !picked) { picked = true; once('localStorage', 'showroom-picked'); }
  dock.paint(w); start.paint(); hands()?.paint(room); compose(w); dock.lay(w); dock.fit(piece ? piece.id : null, hands()?.picks); hands()?.slideCards(); quiet();
  if (!calm && view && start.mode !== 'load' && start.mode !== 'build') view.refit(); // only when the free part of the window changed
}
// the one line over the chips: what a scan had to say, or how to begin
function quiet() {
  const { level, room, piece } = at(), open = !$('#asks').hidden;
  dock.say(start.mode || piece || open || dock.menuOpen || dock.sheetOpen ? '' : (level === 'house' && start.told()) || (level === 'house' && turn ? 'Drag to turn. Tap a floor to open it.' : room && !picked && room.items.some(C.movable) ? 'Tap a piece to move or swap it' : ''));
}

// ---------- the composer ----------
function compose({ room }) {
  const skip = !!room && !C.furnishable(room), long = room ? `Ask for a change in the ${room.name.toLowerCase()}` : 'Ask for a change', a = $('#ask');
  a.placeholder = !room || innerWidth <= 1280 ? 'Ask for a change' : long.length <= 35 ? long : 'Ask for a change in this room';
  set($('#tries'), (skip ? [] : room ? (/living/i.test(room.name) ? TRIES.living : TRIES.room) : start.own ? start.tries() : TRIES.house).map((t) => `<li><button data-try tabindex="-1">${esc(t)}</button></li>`).join('')); say(); grow();
}
// the line under the examples: what a makeover will do with these words, said before they are sent
let stuck = false, shut = false; // a send that couldn't go says why until the words change or another house is in view. shut: Escape closed the examples
function say() {
  const { room } = at(), text = $('#ask').value.trim(), about = !room && text ? C.requestRoom(house, text) : null, low = (r) => r.name.toLowerCase();
  if (stuck && start.handover()) stuck = false;
  $('#note').textContent = stuck ? "This scan couldn't be kept, so the workbench can't open it." : room ? (C.furnishable(room) ? '' : 'Makeovers skip this room.')
    : about && about.absent ? `This house has no ${about.absent}.`
    : about && about.skipped ? `Makeovers skip the ${low(about.skipped)}. Try the ${options()}.`
    : 'Makeovers work on one room at a time for now.' + (about && !about.named && about.room ? ` This one will open in the ${low(about.room)}.` : '');
  $('#tries').hidden = !!text; $('#send').setAttribute('aria-disabled', String(!text || (!!room && !C.furnishable(room)))); asks();
}
function asks() { // the examples and the note rise over the composer while it has the focus
  const card = $('#asks'), f = document.activeElement, on = (f === $('#ask') || card.contains(f)) && !shut && !start.mode && !!($('#note').textContent || (!$('#tries').hidden && $('#tries').children.length)); if (card.hidden === !on) return;
  card.hidden = !on; body.classList.toggle('asking', on); quiet();
}
const options = () => { const rs = C.roomsOf(house).filter(C.furnishable), bed = (r) => /bed|kid/i.test(r.name), l = rs.filter((r) => !bed(r)).map((r) => r.name.toLowerCase()).sort((a, b) => /living/.test(b) - /living/.test(a)); if (rs.some(bed)) l.push('a bedroom'); return l.length > 1 ? l.slice(0, -1).join(', ') + ' or ' + l[l.length - 1] : l[0] || 'living room'; };
function grow() { // as tall as its words, up to three lines of 20 px
  const a = $('#ask'), v = a.value + innerWidth; if (a._v === v) return; a._v = v; a.style.height = '20px'; const n = Math.max(1, Math.floor((a.scrollHeight - parseFloat(getComputedStyle(a).paddingTop) * 2) / 20)); a.style.height = Math.min(3, a.value ? n : 1) * 20 + 'px'; a.style.overflowY = n > 3 ? 'auto' : 'hidden'; dock.fit();
}
const go = (to) => { if (!start.handover()) { stuck = true; $('#ask').focus(); say(); return; } location.href = 'workbench.html?' + new URLSearchParams({ house: start.at, ...to }); }; // the hand-over names the house in view
function send() { const text = $('#ask').value.trim(), room = at().room, r = room ? C.furnishable(room) && room : text && C.requestRoom(house, text).room; shut = false; if (!text || !r) { $('#ask').focus(); return say(); } go({ tab: 'makeover', room: r.id, ask: text }); }
$('#ask').addEventListener('input', () => { stuck = shut = false; say(); grow(); });
$('#askbox').addEventListener('focusin', () => { if (house) asks(); });
$('#askbox').addEventListener('focusout', (e) => { if (!$('#askbox').contains(e.relatedTarget)) shut = false; setTimeout(asks); }); // the next thing has the focus only after this
$('#asks').addEventListener('pointerdown', (e) => e.preventDefault()); // a press on an example leaves the focus in the composer
$('#askbox').addEventListener('keydown', (e) => {
  const a = $('#ask'), l = [...$('#tries').querySelectorAll('button')], n = l.indexOf(document.activeElement), typing = e.target === a; if (e.isComposing) return;
  if (e.key === 'Escape') { e.stopPropagation(); if (!$('#asks').hidden) { a.focus(); shut = true; asks(); } else document.activeElement.blur(); }
  else if (typing && e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); }
  else if (typing && e.key === 'ArrowUp' && !a.value && l.length && !$('#asks').hidden) { e.preventDefault(); l[l.length - 1].focus(); }
  else if (n >= 0 && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) { e.preventDefault(); (e.key === 'ArrowUp' ? l[Math.max(0, n - 1)] : l[n + 1] || a).focus(); }
});

// ---------- what the controls do ----------
const seen = new Map(); // for a row that stands for several pieces: the one its last click went to
document.addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
  if (d.act) { if (!start.busy) hands()?.act(d.act, b); } else if (d.do === 'slot') dock.toggle(); else if (d.do) dock.press(b); else if (b.id === 'send') send(); else if (b.id === 'again') location.reload();
  else if ('try' in d) { $('#ask').value = b.textContent; $('#ask').focus(); say(); grow(); }
  else if (start.mode === 'step' && d.level === 'house') start.leave(); // the mark, from the start step
  else if (!view || start.busy) return;
  else if (d.piece) { const w = at(), ids = d.piece.split(' ').map(decodeURIComponent), now = hands().selected, i = w.room && listed(w.room).find((i) => i.id === ids[(ids.indexOf(ids.includes(now) ? now : seen.get(d.piece)) + 1) % ids.length]); if (i) { seen.set(d.piece, i.id); view.onTap(i); } } // two of a kind: each click goes to the next, also after the first was let go
  else if (d.room) view.focusRoom(d.room); else if (d.floor) view.focusFloor(Number(d.floor)); else if (d.level === 'house') view.focusHouse();
});
// a room's name points at the house: resting on it brings that room's lights up
for (const box of [$('#chips'), $('#slot')]) {
  box.addEventListener('pointerover', (e) => { if (!view || start.busy || start.resting || e.pointerType === 'touch' || view.focus.level === 'room') return; const b = e.target.closest('button[data-room]'); view.hint(b ? b.dataset.room : null); });
  box.addEventListener('pointerleave', () => { if (view && !start.busy && view.focus.level !== 'room') view.hint(null); });
}
addEventListener('keydown', (e) => { // Escape goes one step at a time; the menu, the composer and the start step answer it before this
  if (start.busy) return; const out = e.key === 'Escape'; if (out && dock.sheetOpen && !view?.held) return dock.toggle(false);
  if (hands()?.key(e)) return; if (out && view && view.focus.level !== 'house') view.back();
});
addEventListener('resize', () => { if (house) draw(); });

// ---------- start ----------
const plain = (html) => { $('#poster').src = 'poster.jpg'; $('#wait').hidden = true; $('#plain').innerHTML = html; dock.plain(); };
let late;
try {
  late = setTimeout(() => { $('#wait').hidden = false; }, 600);
  const json = async (f) => { const r = await fetch(f); if (!r.ok) throw new Error(`${f}: ${r.status}`); return r.json(); };
  const [scan, sold, show, shapes, look, kit, arrange] = await Promise.all([json('sample-scan.json'), json('catalog.json'), json('showroom.json'), json('models/fixtures.json'), import('./theme.js'), import('./house.js'), import('./arrange.js')]);
  const catalog = C.loadCatalog(sold); house = start.first(C.furnish(C.load(scan), show, catalog, q.get('floors') === 'all')); start.counts(scan); theme = look.theme; draw(); // out of sight until the house is ready: the camera's first frame needs its sizes
  try {
    const inset = () => (bare ? { left: 0, right: 0, top: 0, bottom: 0 } : dock.inset());
    const make = (house, canvas, labelLayer) => { // one house, one view, one canvas: start.js makes a second for an opened scan
    const v = kit.createHouseView({ canvas, labelLayer, theme, house, catalog, shapes, inset });
    v.onFocus = (f, starting) => { view = v; if (starting) { v.arranger.leave(); draw(true); } }; v.onDraw = () => { if (v === view) dock.place(); }; v.onPick = (room, k) => (start.busy ? null : v.focus.level === 'house' ? v.focusFloor(k) : v.focusRoom(room.id));
    v.arranger = arrange.createArranger({ view: v, house, catalog, look: theme.piece, draw, dock, set, money, esc }); return v; }, v = make(house, $('#c'), $('#tags'));
    // the opening plays on the first look only; ?open=1500 plays it anyway, that many milliseconds late, so a film can catch the dark house
    const first = once('sessionStorage', 'showroom-opened') || start.own, id = new URLSearchParams(location.hash.slice(1)).get('room'), back = id && C.roomsOf(house).some((r) => r.id === id) ? id : ''; // #room=<id>: coming back from the workbench
    await v.start({ open: (first && !back) || q.has('open'), room: back, wait: 200 + (Number(q.get('open')) || 0) }); view = v; clearTimeout(late); $('#wait').hidden = true; draw(); dock.arrive();
    start.stage(v, make);
    if (view.focus.level === 'house' && !start.busy && once('localStorage', 'showroom-turned')) { turn = true; quiet(); $('#c').addEventListener('pointerdown', () => { turn = false; quiet(); }, { once: true }); }
  } catch (e) { console.warn(e); clearTimeout(late); view = null; start.failed(); plain('<p>This browser can’t draw the 3D house. The plan view still works.</p><a class="btn main" href="workbench.html">Open the plan view</a>'); }
} catch (e) { console.warn(e); clearTimeout(late); start.failed(); plain('<p>The showroom didn’t load. Check the connection and reload.</p><button class="btn main" id="again">Reload</button>'); }
