// The first screen: the showroom, with the rail (desktop) or the sheet (phone) that names what you are looking at.
// The house itself is drawn by house.js. Starting from a scan, and which house is in view, is start.js. Makeovers are handed to workbench.html.
import { createStart } from './start.js';
const C = window.Core, $ = (s) => document.querySelector(s), body = document.body, panel = $('.panel'), q = new URLSearchParams(location.search);
const phone = () => innerWidth <= 720, bare = q.has('bare'); if (bare) body.classList.add('bare');
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const money = (n) => '$' + Math.round(n).toLocaleString('en-US'), area = (r) => Math.abs(C.area(r.poly)), once = (store, key) => { try { const s = window[store], had = s.getItem(key); s.setItem(key, '1'); return !had; } catch { return true; } }; // `store` by name: with storage blocked, even naming window.localStorage throws
const TRIES = { house: ['Make the living room cosier for movie nights, under $1,500', 'Swap the living room sofa for something smaller', 'Calmer colours in the main bedroom'], living: ['Cosier for movie nights, under $1,500', 'Swap the sofa for something smaller', 'More light for reading'], room: ['Make this room cosier, under $1,500', 'Swap one piece for something smaller', 'More light for reading'] };
let picked = (() => { try { return !!localStorage.getItem('showroom-picked'); } catch { return false; } })(); // the line about tapping a piece goes for good with the first pick
let house = null, view = null, theme = { dots: {}, dot: '#ffb456' };
const hands = () => view && view.arranger; // each house's view has an arranger of its own: what is selected, tried and undoable there
const start = createStart({ phone, panel, draw: () => house && draw(), show: (h, v) => { hands()?.leave(); house = h; view = v; }, house: () => house, view: () => view });
// what a room's list shows: its pieces, then the lights that belong to it. The laptops are dressing and are not listed.
const listed = (r) => [...r.items, ...r.fittings.filter((f) => f.kind !== 'laptop')], counted = (r) => listed(r).filter((i) => !i.added).length, tally = (r, count) => { const n = listed(r).length - counted(r); return count(counted(r), 'piece') + (n ? ` · ${n} added` : ''); }, whose = (i) => (i.added ? 'added' : 'yours'), // a ceiling light we put in a scan is listed, tagged and not counted
  fixed = (i) => i.type === 'fixture' || /^(pendant|hood|mirror)$/.test(i.kind || '');
const at = () => { const f = view ? view.focus : { level: 'house', floor: null, room: null }, floor = f.floor == null ? null : house.floors[f.floor]; return { level: f.level, floor, k: f.floor, room: floor && f.room ? floor.rooms.find((r) => r.id === f.room) : null }; };

// ---------- the rail and the sheet ----------
function draw() {
  const { level, floor, k, room } = at(), rooms = C.roomsOf(house), sum = (l) => l.reduce((s, r) => s + area(r), 0).toFixed(0), count = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
  body.classList.remove('lv-house', 'lv-floor', 'lv-room'); body.classList.add('lv-' + level);
  $('#title').textContent = room ? room.name : floor ? floor.name : start.name();
  $('#sub').textContent = room ? `${area(room).toFixed(1)} m² · ${tally(room, count)}` : floor ? `${count(floor.rooms.length, 'room')} · ${sum(floor.rooms)} m²` : `${count(house.floors.length, 'floor')} · ${count(rooms.length, 'room')} · ${sum(rooms)} m²`;
  const dot = (r) => `<i class="dot" style="--c:${start.dot(theme, r)}"></i>`, here = (r) => (room === r ? 'aria-current="true"' : ''), floors = house.floors.map((f, n) => ({ f, n })).reverse();
  const row = (r) => `<li><button class="room" data-room="${esc(r.id)}">${dot(r)}<b>${esc(r.name)}</b><span>${area(r).toFixed(1)} m²</span></button></li>`, cost = (i) => (i.sku ? `<span class="new">${money(i.price)}</span>` : `<span class="mine">${whose(i)}</span>`);
  const piece = !!hands()?.on; $('#list').scrollTop = 0;
  if (!piece) $('#list').innerHTML = room
    ? (counted(room) ? '' : '<p class="note">Nothing here yet. Ask for a change and the room gets furnished from the sample catalog.</p>') + (listed(room).length ? `<div class="floor">In this room <span>${tally(room, count)}</span></div><ul class="rooms">${listed(room).map((i) => `<li><div class="room piece"><b>${esc(i.name)}<small>${i.w.toFixed(2)} × ${i.d.toFixed(2)} m${fixed(i) ? ' · fixed' : ''}</small></b>${cost(i)}</div></li>`).join('')}</ul>` : '')
    : floors.map(({ f, n }) => `<button class="floor" data-floor="${n}">${esc(f.name)} <span>${count(f.rooms.length, 'room')}</span></button><ul class="rooms">${f.rooms.map(row).join('')}</ul>`).join('');
  // phone: one row of places to go, and at room level a second row with the room's pieces
  $('#chips').innerHTML = floor ? floor.rooms.map((r) => `<button class="chip" data-room="${esc(r.id)}" ${here(r)}>${dot(r)}${esc(r.name)}</button>`).join('') : floors.map(({ f, n }) => `<button class="chip" data-floor="${n}" aria-label="${esc(f.name)}, ${count(f.rooms.length, 'room')}"><i class="dot" style="--c:${theme.dot}"></i>${esc(f.name)} · ${f.rooms.length}</button>`).join('');
  { const c = $('#chips'), cur = c.querySelector('[aria-current]'); c.scrollLeft = cur ? Math.max(0, cur.offsetLeft - c.offsetLeft - (c.clientWidth - cur.offsetWidth) / 2) : 0; } // the current room's chip is always in view
  $('#pieces').innerHTML = room ? listed(room).map((i) => `<span class="chip">${esc(i.name)} <small class="${i.sku ? 'new' : ''}">${i.sku ? money(i.price) : whose(i)}</small></span>`).join('') : ''; $('#pieces').scrollLeft = 0;
  const [toHouse, sep, toFloor] = document.querySelectorAll('.crumbs > *'); (phone() ? $('.crumbs') : $('.mark')).append($('#hist')); toHouse.hidden = !floor; sep.hidden = toFloor.hidden = !room; if (room) { toFloor.textContent = floor.name; toFloor.dataset.floor = k; }
  const skip = !!room && !C.furnishable(room); $('#askbox').classList.toggle('skip', skip);
  say();
  start.paint();
  $('#tries').innerHTML = (skip ? [] : room ? (/living/i.test(room.name) ? TRIES.living : TRIES.room) : start.own ? start.tries() : TRIES.house).map((t) => `<li><button>${esc(t)}</button></li>`).join('');
  $('#ask').placeholder = room ? 'Ask for a change in this room' : 'Ask for a change';
  const bought = rooms.flatMap((r) => r.items.filter((i) => i.sku)).length; roll($('#total'), money(rooms.reduce((s, r) => s + C.spend(r), 0))); $('#count').textContent = `· ${count(bought, 'catalog piece')}`;
  if (level !== 'house') $('#turn').classList.remove('on'); if (piece && !picked) { picked = true; once('localStorage', 'showroom-picked'); }
  $('#pick').classList.toggle('on', !!room && !piece && !picked && room.items.some(C.movable)); body.classList.toggle('few', level === 'house' && rooms.length < 4);
  hands()?.paint(room); grow(); fitRows(); sheet(); hands()?.slideCards();
}
// a number that changes: the old one slides up and out, the new one in
function roll(el, text) { const old = el.dataset.v; if (old === text) return; el.dataset.v = text; el.innerHTML = `<span>${text}</span>`; if (!old || matchMedia('(prefers-reduced-motion: reduce)').matches) return; el.insertAdjacentHTML('beforeend', `<span class="out" aria-hidden="true">${old}</span>`); const [now, was] = el.children, how = { duration: 220, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' }; now.animate([{ transform: 'translateY(100%)' }, { transform: 'none' }], how); was.animate([{ transform: 'none' }, { transform: 'translateY(-100%)' }], how).finished.finally(() => was.remove()); }
const sheet = () => { if (phone()) body.style.setProperty('--sheet-h', panel.offsetHeight + 'px'); }; // the hint sits above the sheet, however tall it is
// the line under the composer: what a makeover will do with these words, said before they are sent
let stuck = false; // a send that couldn't go says why until the words change or another house is in view
function say() {
  const { room } = at(), text = $('#ask').value.trim(), about = !room && text ? C.requestRoom(house, text) : null, low = (r) => r.name.toLowerCase();
  body.classList.toggle('typed', !!text);
  if (stuck && start.handover()) stuck = false;
  $('#note').textContent = stuck ? "This scan couldn't be kept, so the workbench can't open it." : room ? (C.furnishable(room) ? '' : 'Makeovers skip this room.')
    : about && about.absent ? `This house has no ${about.absent}.`
    : about && about.skipped ? `Makeovers skip the ${low(about.skipped)}. Try the ${options()}.`
    : 'Makeovers work on one room at a time for now.' + (about && !about.named && about.room ? ` This one will open in the ${low(about.room)}.` : '');
}
const options = () => { const rs = C.roomsOf(house).filter(C.furnishable), bed = (r) => /bed|kid/i.test(r.name), l = rs.filter((r) => !bed(r)).map((r) => r.name.toLowerCase()).sort((a, b) => /living/.test(b) - /living/.test(a)); if (rs.some(bed)) l.push('a bedroom'); return l.length > 1 ? l.slice(0, -1).join(', ') + ' or ' + l[l.length - 1] : l[0] || 'living room'; };
// the composer is as tall as its words, up to three lines
const grow = () => { const a = $('#ask'); a.style.height = 'auto'; a.style.height = Math.min(82, a.scrollHeight) + 'px'; a.style.overflowY = a.scrollHeight > 82 ? 'auto' : 'hidden'; $('#send').setAttribute('aria-disabled', String(!a.value.trim())); };
// the list always ends on a whole row; what is left over is counted, and the count scrolls to it
function fitRows() {
  const l = $('#list'), more = $('#more'); l.style.flex = ''; l.style.height = ''; more.hidden = true; if (phone() || body.classList.contains('plain')) return;
  const top = l.getBoundingClientRect().top, room = l.clientHeight, rows = [...l.querySelectorAll('.floor, li')], end = (r) => r.getBoundingClientRect().bottom - top + l.scrollTop;
  if (!rows.length || end(rows[rows.length - 1]) <= room + 1) { l.style.flex = '0 0 auto'; return; }
  const fit = rows.filter((r) => end(r) <= room - 26); while (fit.length && fit[fit.length - 1].matches('.floor')) fit.pop(); // never end on a floor heading with no rooms under it
  const last = fit[fit.length - 1]; if (!last) return;
  l.style.flex = '0 0 auto'; l.style.height = Math.ceil(end(last)) + 'px'; more.hidden = false; count();
}
// how many rows are still below; at the end of the list the same line goes back to the top
function count() { const l = $('#list'), more = $('#more'), b = l.getBoundingClientRect().bottom + 1, left = [...l.querySelectorAll('li')].filter((r) => r.getBoundingClientRect().bottom > b).length; if (!more.hidden) more.textContent = left ? `${left} more ↓` : 'Back to the top ↑'; }

// ---------- what the controls do ----------
const go = (to) => { if (!start.handover()) { stuck = true; say(); return; } location.href = 'workbench.html?' + new URLSearchParams({ house: start.at, ...to }); }; // the hand-over names the house in view
function send() { const text = $('#ask').value.trim(), r = at().room || (text && C.requestRoom(house, text).room); say(); if (!text || !r) return $('#ask').focus(); go({ tab: 'makeover', room: r.id, ask: text }); }
const resized = () => { fitRows(); sheet(); if (view && phone()) view.refit(); }; // the sheet's height is part of the frame the camera aims for
document.addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
  if (d.act) { if (!start.busy) hands()?.act(d.act, b); } else if (b.id === 'send') send(); else if (b.id === 'again') location.reload();
  else if (b.id === 'more') { const l = $('#list'), end = l.scrollTop + l.clientHeight >= l.scrollHeight - 2; l.scrollTo({ top: end ? 0 : l.scrollTop + l.clientHeight, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); }
  else if (b.closest('.tries')) { $('#ask').value = b.textContent; say(); grow(); resized(); $('#ask').focus(); }
  else if (!view) return; else if (d.room) view.focusRoom(d.room); else if (d.floor) view.focusFloor(Number(d.floor)); else if (d.level === 'house') view.focusHouse();
});
$('#list').addEventListener('scroll', count, { passive: true });
$('#ask').addEventListener('input', () => { stuck = false; const h = panel.offsetHeight; say(); grow(); if (phone() ? panel.offsetHeight !== h : true) resized(); });
$('#ask').addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); send(); } });
// the list points at the house: resting on a room's name brings that room's lights up
$('#list').addEventListener('pointerover', (e) => { if (!view || start.busy || start.resting || e.pointerType === 'touch' || view.focus.level === 'room') return; const b = e.target.closest('button[data-room]'); view.hint(b ? b.dataset.room : null); });
$('#list').addEventListener('pointerleave', () => { if (view && !start.busy && view.focus.level !== 'room') view.hint(null); });
addEventListener('keydown', (e) => { if (start.busy) return; if (hands()?.key(e)) return; if (e.key === 'Escape' && view && view.focus.level !== 'house') view.back(); });
addEventListener('resize', () => { if (house) draw(); });

// ---------- start ----------
const plain = (html) => { body.classList.add('plain'); $('#poster').src = 'poster.jpg'; $('#sub').innerHTML = html; };
let late;
try {
  late = setTimeout(() => { $('#sub').textContent = 'Opening the showroom'; }, 600);
  const json = async (f) => { const r = await fetch(f); if (!r.ok) throw new Error(`${f}: ${r.status}`); return r.json(); };
  const [scan, sold, show, shapes, look, kit, arrange] = await Promise.all([json('sample-scan.json'), json('catalog.json'), json('showroom.json'), json('models/fixtures.json'), import('./theme.js'), import('./house.js'), import('./arrange.js')]);
  const catalog = C.loadCatalog(sold); house = start.first(C.furnish(C.load(scan), show, catalog, q.get('floors') === 'all')); start.counts(scan); theme = look.theme; draw(); clearTimeout(late); // the rail is right from the first moment; only the sub line waits
  const wait = setTimeout(() => { $('#sub').textContent = 'Opening the showroom'; }, 600);
  try {
    const inset = (f) => (bare ? { left: 0, right: 0, top: 0, bottom: 0 } : phone() ? { left: 0, right: 0, top: 8, bottom: start.sheet() + 4 } : { left: 350, right: f.level === 'house' ? 150 : 10, top: 8, bottom: 0 });
    const make = (house, canvas, labelLayer) => { // one house, one view, one canvas: start.js makes a second for an opened scan
    const v = kit.createHouseView({ canvas, labelLayer, theme, house, catalog, shapes, inset });
    v.onFocus = (f, starting) => { view = v; if (starting) { v.arranger.leave(); draw(); } }; v.onPick = (room, k) => (start.busy ? null : v.focus.level === 'house' ? v.focusFloor(k) : v.focusRoom(room.id));
    v.arranger = arrange.createArranger({ view: v, house, catalog, look: theme.piece, draw, money, esc, phone }); return v; }, v = make(house, $('#c'), $('#tags'));
    // the opening plays on the first look only; ?open=1500 plays it anyway, that many milliseconds late, so a film can catch the dark house
    const first = once('sessionStorage', 'showroom-opened') || start.own, id = new URLSearchParams(location.hash.slice(1)).get('room'), back = id && C.roomsOf(house).some((r) => r.id === id) ? id : ''; // #room=<id>: coming back from the workbench
    await v.start({ open: (first && !back) || q.has('open'), room: back, wait: 200 + (Number(q.get('open')) || 0) }); view = v; clearTimeout(wait); draw();
    start.stage(v, make);
    if (view.focus.level === 'house' && !start.busy && once('localStorage', 'showroom-turned')) { $('#turn').classList.add('on'); $('#c').addEventListener('pointerdown', () => $('#turn').classList.remove('on'), { once: true }); }
    document.fonts?.ready.then(fitRows);
  } catch (e) { console.warn(e); clearTimeout(wait); view = null; start.failed(); draw(); plain('This browser can’t draw the 3D house. <a href="workbench.html">The plan view</a> still works.'); }
} catch (e) { console.warn(e); clearTimeout(late); $('#askbox').hidden = true; $('.foot').hidden = $('#which').hidden = true; start.failed(); plain('The showroom didn’t load. Check the connection and reload.<br><button class="again" id="again">Reload</button>'); }
