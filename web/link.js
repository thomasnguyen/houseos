// "Paste a sofa link": a button in the dock beside the lamp, the line it opens in the lamp's place, and the card that answers it. A shop's page is read by the server; core.js says whether the
// piece fits; if it does it is tried in the room at once, and if it does not the page shows where and why. Nothing here is guessed: a size the page did
// not give is asked for. Everything that came from the shop's page is a stranger's text and is escaped.
import { set } from './dock.js';
const C = window.Core, $ = (s, el = document) => el.querySelector(s), tick = (ms) => new Promise((ok) => setTimeout(ok, ms)), LIMIT = 80; // seconds to read a page before we stop waiting
const word = (t) => (t === 'tv' ? 'TV' : t), a = (t) => (/^[aeiou]/.test(t) ? 'an ' : 'a ') + word(t), low = (r) => r.name.toLowerCase(), KINDS = C.TYPES.filter((t) => t !== 'fixture');
const HOME = '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.5 9.4 10 3.8l6.5 5.6v6.1a1 1 0 0 1-1 1h-11a1 1 0 0 1-1-1z"/></svg>';
const OUT = '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 5H5v10h10v-3M11 4.5h4.5V9M15 5l-6 6"/></svg>';
export const price = (p) => { if (!p || p.price == null) return ''; try { return new Intl.NumberFormat('en-US', { style: 'currency', currency: p.currency, maximumFractionDigits: Number.isInteger(p.price) ? 0 : 2 }).format(p.price); } catch { return `${p.price} ${p.currency}`; } };
// what someone pasted → a https address, or null. A shop's name without the first part is fine
// core.js talks about a piece in the hand ("That blocks..."); here it is the one on the card. The server's sentence goes through the same words
export const ofIt = (s) => String(s).replace(/^That[’']s through the wall/, 'It would go through the wall').replace(/^That /, 'It ');
export function address(t) { t = String(t).trim(); const m = /https?:\/\/\S+/i.exec(t); t = m ? m[0] : t; if (!/^[a-z][a-z\d+.-]*:/i.test(t)) t = 'https://' + t; try { const u = new URL(t.replace(/^http:/i, 'https:')); return u.protocol === 'https:' && !u.username && !u.password && /^([a-z\d-]+\.)+[a-z]{2,}$/i.test(u.hostname) && u.href.length <= 2000 ? u.href : null; } catch { return null; } }

// three numbers someone copied from the shop's page, "228 x 95 x 83 cm" → the three boxes, in this order unless the text names them. They are shown before they are used
export function three(t) {
  const m = [...String(t).slice(0, 200).matchAll(/([a-z]*)[\s:]*(\d+(?:[.,]\d+)?)\s*(mm|cm|inches|inch|in\b|["”″])?\s*([wdhl]\b)?/gi)].map((x) => ({ v: parseFloat(x[2].replace(',', '.')), u: (x[3] || '').toLowerCase(), k: ((x[4] || '') || (/^(width|depth|height|w|d|h)$/i.test(x[1]) ? x[1] : '')).toLowerCase()[0] || '' })); if (m.length !== 3 || m.some((x) => !(x.v > 0))) return null;
  const named = ['w', 'd', 'h'].map((k) => m.find((x) => x.k === k)), l = named.every(Boolean) ? named : m.some((x) => x.k) ? null : m, u = m.map((x) => x.u).filter(Boolean).pop() || ''; if (!l) return null;
  return { v: l.map((x) => (u === 'mm' ? x.v / 10 : x.v)), unit: !u ? null : u === 'mm' || u === 'cm' ? 'cm' : 'in' };
}

export function createLink({ cue = () => {}, live, dock, at, draw, view, hands, esc, tell, clear, keys, other }) {
  const bar = $('#paste'), field = $('#url'), body = $('#link-body'), card = $('#linkcard'), title = $('#link-title'), door = $('#linkbtn'), line = $('#linkline'), go = $('.go-fit', bar), scope = $('#linkscope'), tries = $('#tries'), marks = $('#marks'); let shown = false, up = false, spent = false, some = [], tagged = '', used = false; try { used = !!localStorage.getItem('showroom-linked'); } catch {} let job = null, unit = 'cm'; try { unit = localStorage.getItem('unit') === 'in' ? 'in' : 'cm'; } catch {}
  // job: { url, id, stop, state: reading | trying | size | which | fits | no | failed | locked, p: the product, room, old: the piece it would replace, v: core.js's verdict, step: the one step to undo }
  const now = (j) => job === j, busy = () => at().away || !view() || !!hands()?.held || !!view()?.held;

  // ---------- the line. Open, it stands where the rooms are, like the lamp's; one of the two at a time (other() closes the lamp's) ----------
  const near = () => shown && (live.on || live.there) && !at().away, there = () => near() && !at().look; // near: a shared house can be had here. there: and this one may be changed
  function open() {
    if (!there()) return false; if (busy()) { tell('Wait until the room is finished, then try the link.', { ms: 4000 }); return false; } if (dock.sheetOpen) dock.toggle(false); dock.quiet(); other();
    if (!up) { up = used = true; try { localStorage.setItem('showroom-linked', '1'); } catch {} dress(); keys(true); draw(true); } (off() ? go : field).focus({ preventScroll: true }); return true;
  }
  const dress = () => { line.hidden = !up; document.body.classList.toggle('link-on', up); $('#dock').classList.toggle('linked', up); door.classList.remove('ping'); door.setAttribute('aria-expanded', String(up)); };
  function shut(back, quiet) { if (!up) return; up = false; if (line.contains(document.activeElement)) document.activeElement.blur(); dress(); keys(false); if (back) door.focus({ preventScroll: true }); if (!quiet) draw(true); } // what was typed stays for the next time

  async function ask(e) {
    e.preventDefault(); if (off()) return typeIt(); const url = address(field.value), w = at(); if (!field.value.trim()) return field.focus(); if (busy()) return tell('Wait until the room is finished, then try the link.', { ms: 4000 });
    tell(null); close(true); clear(); shut(false, true); const j = job = { url, state: 'reading', want: w.piece && C.movable(w.piece) ? w.piece.id : null, from: w.room?.id || null, t0: Date.now() };
    if (!url) return fail(j, 'That isn’t a link.', 'Copy the address of the piece’s own page in the shop, and paste all of it.'); draw(); j.late = setTimeout(() => { if (now(j) && j.state === 'reading') { j.stop?.(); fail(j, 'The page took too long.', 'Try the link again, or type the size yourself.', true); } }, LIMIT * 1000);
    try { const r = await live.read(url, (g) => { if (now(j)) heard(j, g); }); if (!now(j)) return r.stop(); j.id = r.id; j.stop = r.stop; if (j.early) heard(j, j.early); } catch (e) { if (now(j)) fail(j, 'That page can’t be read right now.', fresh(e.said) || 'The server can’t be reached. You can still type the size.', true); }
  }
  function heard(j, g) {
    if (!j.id) { j.early = g; return; } if (g.product) j.p = g.product; if (j.state !== 'reading' && !(['size', 'sides'].includes(j.state) && j.sent)) return;
    if (g.status === 'reading') return; clearTimeout(j.late); if (g.status === 'ready') { j.got = j.sent; j.sent = j.fixing = false; return judge(j); } if (g.status === 'needs_size') { if (j.sent) return; j.note = String(g.message || '').slice(0, 160); cue('ready'); return state(j, g.product?.loose ? 'sides' : 'size'); }
    fail(j, 'That page couldn’t be read.', fresh(g.message) || 'Some shops don’t let their pages be read.', true);
  }
  // no page to read, or none we could: the size is typed, and core.js answers here. Such a piece has no shop record on the server; its dimensions are saved without a price
  function typeIt(from) {
    const w = at(), k = w.piece && C.movable(w.piece) ? w.piece.type : 'sofa'; if (busy()) return tell('Wait until the room is finished, then try again.', { ms: 4000 });
    tell(null); close(true); clear(); shut(false, true); const j = job = { url: from?.url || null, typed: true, asks: true, want: from ? from.want : w.piece && C.movable(w.piece) ? w.piece.id : null, p: { type: k }, from: w.room?.id || null }; state(j, 'size'); $('.dims input', body)?.focus({ preventScroll: true });
  }
  const fresh = (m) => String(m || '').replace(/^(That|The) page (couldn|can)[’']t be read( right now)?\.\s*/i, ''); // the card's heading has said that already
  const off = () => live.on && !live.status.firecrawl;
  const state = (j, s) => { j.state = s; draw(); card.closest('#slot').scrollTop = 0; if (document.activeElement === document.body) $(s === 'size' ? 'input' : 'button.main', body)?.focus({ preventScroll: true }); };
  const fail = (j, head, why, type = false) => { clearTimeout(j.late); Object.assign(j, { head, why, type }); cue('no'); state(j, 'failed'); };

  // ---------- which room, which piece, and does it fit ----------
  // core.js's whereFits answers for a room, or, from outside every room, for all that have such a piece: "doesn't fit" is then true of each of them
  async function judge(j, where) { // where: { room } chosen by the visitor
    const it = j.it = C.asItem({ ...j.p, ...(j.typed ? { sku: undefined } : {}), price: j.p.currency === 'USD' ? j.p.price || 0 : 0 }, j.typed ? { id: 'typed-' + C.uid('p') } : undefined), no = new Map(); let r = where?.room || at().room, o, plan, V;
    if (where || !j.room) j.all = !r; if (j.all) r = null;
    for (let tries = 0; ; tries++) { // the server runs the same check on the room it holds. When they differ, no is no, and the next room is asked for
      const rooms = at().rooms, look = () => C.whereFits(j.all ? rooms : [r], it, { no, want: j.all ? null : j.want }); plan = look(); while (j.id && plan[0]?.v?.fits) { const s = await live.fit(j.id, plan[0].room.id, plan[0].old.id); if (!now(j)) return; if (!s || s.fits !== false || no.has(plan[0].room.id)) break; no.set(plan[0].room.id, String(s.reason || 'It doesn’t fit there.').slice(0, 160)); plan = look(); }
      if (j.all && !plan.length) { j.rooms = rooms.filter(C.furnishable); cue('ready'); return state(j, 'which'); } if (j.all) r = plan[0].room; if ((V = view()).focus.room === r.id && V.resting()) break; if (tries > 3) break;
      j.room = r; j.going = true; j.state = 'trying'; if (V.focus.room !== r.id) V.focusRoom(r.id); while (V === view() && !V.resting()) await tick(30); if (!now(j)) return; if (V !== view() || V.focus.room !== r.id) return close(true); j.going = false; // and once more on arrival: someone else may have moved something meanwhile
    }
    j.room = r; j.plan = plan; o = plan[0]; j.old = j.v = j.spot = j.other = j.why = null; j.moved = false; const rest = () => C.whereFits(at().rooms.filter((q) => q !== r), it), best = () => { const b = rest()[0]; return b?.v?.fits ? b.room : null; };
    if (!o) { j.other = best() || rest().find((q) => !q.locked)?.room || null; j.spot = C.placeNew(r, it); if (!j.spot) j.why = C.whyNowhere(r, it); cue('ready'); return state(j, 'none'); } j.old = C.clone(o.old); if (o.locked) { cue('no'); return state(j, 'locked'); } j.v = o.v; j.many = o.many;
    if (o.v.fits) return put(j, o.v.room, [[o.old.id, it.id]]); j.spot = o.spot; if (!j.spot) j.why = C.whyNowhere(r, it, o.old.id); if (!j.all) j.other = best(); wrong(j);
  }
  const plain = (j) => { const { room: r, v } = j; return ofIt(v.said || C.reason(C.findRoom(at().house, r.id).floor.rooms, r, v.why, v.at)); };
  async function wrong(j) { // the thing itself where it would stand, and what it is in the way of
    j.reason = plain(j); hands().drop(); cue('no'); state(j, 'no'); const { v, room: r } = j; try { await view().wrong(r.id, { at: v.at, old: j.old.id, door: v.why?.kind === 'door' ? C.doorIn(r, v.at) : null, other: v.why?.kind === 'overlap' ? v.why.other : null }); } catch (e) { console.warn(e); } if (!now(j) || j.state !== 'no') view()?.right(); else label();
  }
  async function put(j, room, pairs) { // tried in the room at once, as one step to undo
    view().right(); const step = await hands().attempt(j.room, room, pairs, j.it.id); if (!now(j)) { return; } if (!step) return fail(j, 'The 3D shape didn’t load.', 'Nothing has changed. Check the connection and try again.'); j.step = step; j.cross = null; j.way = C.wayIn(C.findRoom(at().house, j.room.id).floor.rooms, j.room, j.it); tell(null); if (stuck(j)) { cue('no'); const z = C.doorAt(j.room, j.way); if (z) view().narrow(j.room.id, z); } state(j, 'fits');
  }

  // ---------- the way in ----------
  const TIGHT = .05, stuck = (j) => j.way && j.way.spare < 0, long = (v, u = unit) => (u === 'in' ? `${Math.round(v / .0254 * 10) / 10}″` : `${Math.round(v * 1000) / 10} cm`);
  function doorName({ door, room: r, to }, home) { const n = (o) => esc(low(o)), kind = door.type === 'door' ? 'door' : 'opening'; return !to ? `the ${kind} into the ${n(r)}` : r.id === home.id || to.id === home.id ? `the ${kind} to the ${n(home)}` : `the ${kind} between the ${n(r)} and the ${n(to)}`; }
  function carried(j) { // one sentence about the doors, or none when no door is known
    const w = j.way; if (!w) return ''; const name = doorName(w, j.room), wide = long(w.door.width);
    const partial = w.partial ? ' Only this doorway was checked; the rest of the route is unknown.' : '';
    if (w.spare >= TIGHT) return `It fits through ${name}, the tightest doorway on the checked route (${wide} wide).${partial}`; if (w.spare >= 0) return `Tight at ${name}: its smallest side is ${long(w.side)} and the way through is ${wide}.${partial}`;
    return (w.side > w.door.width ? `Its smallest side is ${long(w.side)}, and ${name} is ${wide} wide.` : `It is too big for ${name}, which is ${wide} wide and ${long(w.door.h)} high.`) + partial;
  }
  const carriedFine = (j) => (j.way ? ' Only known doors are checked, for the piece in one part, carried straight. Parts that come off or a tilt can help; an open door takes some width. Stairs and corners are not checked.' : ['bed', 'rug'].includes(j.it.type) ? ' Delivery access is not checked for beds or rugs because their packed shape can differ. Ask the shop for packaging dimensions.' : ' No doorway route was found, so delivery access was not checked.');

  // A visitor can check one measured opening; this is separate from the scanned route and never saved as a room measurement.
  function crossCheck(j) {
    if (['bed', 'rug'].includes(j.it.type)) return '';
    const c = j.cross, result = c ? `<p class="lead after" role="status">${c.spare >= 0 ? 'The piece fits this rectangular opening when carried straight, without tilting.' : 'The piece is too large for this rectangular opening when carried straight, without tilting.'} Measured: ${long(c.width, c.u)} wide by ${long(c.h, c.u)} high.</p>` : '';
    return `${result}<p class="fine"><button class="inline" data-link="clearance">${c ? 'Check another opening' : 'Check a stairway or hallway opening'}</button>. This checks one flat opening only; stairs, turns, landings and sloped ceilings need a separate check.</p>`;
  }

  // ---------- the card ----------
  const size = (o) => (unit === 'in' ? [o.w, o.d, o.h].map((v) => Math.round(v / .0254 * 10) / 10 + '″') : [o.w, o.d, o.h].map((v) => Math.round(v * 1000) / 10)), row = (o) => { const [w, d, h] = size(o); return `${w} × ${d}${unit === 'cm' ? ' cm' : ''}, ${h}${unit === 'cm' ? ' cm' : ''} high`; };
  const thing = (j) => { const p = j.p, m = price(p); return `<div class="thing"><b>${esc(p.name)}</b><p>${row(p)}</p>${j.typed && !p.url ? '</div>' : `<div class="buy">${m ? `<span class="new">${esc(m)}</span>` : `<span class="none">${j.typed ? 'Price not read' : p.priceIssue === 'set' ? 'Set or multiple pieces: check shop price' : 'Price not confirmed'}</span>`}${p.url ? `<a href="${esc(p.url)}" target="_blank" rel="noopener noreferrer nofollow">${esc(p.shop || 'The shop')}${OUT}</a>` : ''}</div></div>`}`; };
  const day = (j) => { const d = j.p.readAt && !j.typed && new Date(j.p.readAt); return d && !isNaN(d) ? ` on ${d.getDate()} ${d.toLocaleDateString('en-US', { month: 'long' })}` : ''; }, pageOn = (j) => (j.p.saved && day(j) ? `${j.p.sizeFrom === 'you' ? ' The rest' : 'This'} is a saved reading, made${day(j)}. The shop’s page was not read just now.` : day(j) ? `${j.p.sizeFrom === 'you' ? ' The rest was read' : 'Read'} from the shop’s page${day(j)}.` : j.p.sizeFrom === 'you' ? '' : 'The size is from the shop’s page.');
  const fine = (j) => { const ceiling = C.ceilingOf(j.room); return `<p class="fine">${j.room?.source === 'measured' ? 'This measured room has no doors, windows or existing furniture. Check those yourself. ' : j.room?.source === 'measured-ceiling' ? (j.room.openings.some(o => o.type === 'door') ? 'Only the doors shown are included. Check windows, other doors and existing furniture yourself. ' : 'This room started without doors, windows or existing furniture. Check those yourself. ') : ''}${ceiling == null ? 'Ceiling height is not checked. ' : `Ceiling limit: ${Math.round(ceiling * 1000) / 10} cm. `}<button class="inline" data-link="ceiling">${ceiling == null ? 'Set ceiling height' : 'Change ceiling height'}</button>. The shape is our nearest 3D model, stretched to the real size.${j.state === 'fits' ? carriedFine(j) : ''} ${j.p.sizeFrom === 'you' ? 'You gave the size.' : ''}${pageOn(j)}${j.p.price != null && j.p.currency !== 'USD' ? ' The price is not in dollars, so it is not in any sum here.' : ''} <button class="inline" data-link="fix">Correct the size</button></p>`; };
  const btn = (does, t, main) => `<button class="btn${main ? ' main' : ''}" data-link="${does}">${t}</button>`, two = (h) => `<div class="two">${h}</div>`, yours = (j) => (j.old.sku ? 'the' : 'your'), its = (j) => (j.old.type === j.p.type ? word(j.old.type) : C.inWords(j.old.name)), list = (l, or) => l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} ${or} ${l[l.length - 1]}`;
  const verdict = (yes, head, where, why) => `<div class="verdict ${yes === 'part' ? 'part' : yes ? 'yes' : 'no'}"><strong>${head} <span>${where}</span></strong><p>${why}</p></div>`;
  // where it does not fit, no wider than what was tried: every room that has such a piece, or this one, or only the place of the piece that stands there
  function nowhereIn(j) {
    const r = esc(low(j.room)), t = esc(its(j)), one = esc(a(its(j))), tried = j.plan.filter((o) => !o.locked), where = tried.length > 3 ? `any of the ${tried.length} rooms with ${one}` : 'the ' + list(tried.map((o) => esc(low(o.room))), 'or'); if (tried.length > 1) return j.spot ? `in place of ${one} in ${where}` : `in ${where}`;
    return !j.spot ? `in the ${r}` : j.many ? `in place of any ${t} in the ${r}` : `where ${yours(j)} ${t} is in the ${r}`;
  }
  // why there is no other place in the room either, in core.js's words for it: a blocked way is not a lack of space
  function cause(j) {
    const { kind, id } = j.why || {}, what = kind === 'path' && j.room.items.find((i) => i.id === id);
    return { ceiling: 'The piece is taller than the ceiling.', path: what ? `There is floor for it, but wherever it stands it would block the way to something, like the ${esc(C.inWords(what.name))}.` : 'There is floor for it, but it would leave no clear way to it from the door.', door: 'The only free floor big enough is in front of a door.', overlap: 'The other furniture leaves no free spot of that size.', both: 'Between the doors and the other furniture, there is no free spot of that size.', wall: 'The room itself is too small for it.' }[kind] || 'We found no free place where it passes the check.';
  }
  const apart = (j) => { const l = j.all ? j.plan.filter((o) => o.locked) : []; return l.length ? ` The ${list(l.map((o) => esc(low(o.room))), 'and')} ${l.length === 1 ? 'was' : 'were'} not tried: the ${esc(word(l[0].old.type))} there is locked.` : ''; };
  function form(j) {
    const p = j.p || {}, v = (n) => (p[n] ? String(unit === 'in' ? Math.round(p[n] / .0254 * 10) / 10 : Math.round(p[n] * 1000) / 10) : ''), missing = ['w', 'd', 'h'].filter((n) => !p[n]).length;
    return `<form id="sizes" novalidate>${p.name ? `<p class="named">${esc(p.name)}</p>` : ''}<p class="lead">${j.asks ? 'You find it on the shop’s page, under “dimensions”. You can paste all three at once, like 228 x 95 x 83.' : j.fixing ? 'Measure it, or look for “dimensions” on the shop’s page.' : !missing && j.p ? 'We read its size, but not what kind of piece it is.' : `${esc(j.note || 'The page didn’t give a size we can trust.')} Type it here, or paste all three, like 228 x 95 x 83.`}</p>
      <div class="dims">${[['w', 'Width', 'side to side'], ['d', 'Depth', 'front to back'], ['h', 'Height', 'floor to top']].map(([n, t, s]) => `<label><span>${t}</span><input name="${n}" inputmode="decimal" autocomplete="off" value="${v(n)}" aria-label="${t}, ${s}"><small>${s}</small></label>`).join('')}</div>
      <div class="pair"><div class="unit" role="group" aria-label="Unit">${['cm', 'in'].map((u) => `<button type="button" data-unit="${u}" aria-pressed="${unit === u}">${u === 'in' ? 'inches' : 'cm'}</button>`).join('')}</div><label class="what"><span>It is</span><select name="type"><option value="">Choose</option>${KINDS.map((t) => `<option value="${t}"${p.type === t ? ' selected' : ''}>${a(t)}</option>`).join('')}</select></label></div>
      <p class="bad" role="alert" hidden></p><button class="btn main wide" type="submit">See if it fits</button></form>`;
  }
  // The page gave three numbers and not which is which: they are shown as they stand there, and the person says. Two taps, and the third is what is left
  const SIDES = [['w', 'width', 'side to side'], ['d', 'depth', 'front to back'], ['h', 'height', 'floor to top']], METRES = { mm: .001, cm: .01, m: 1, in: .0254, ft: .3048 }, IN = { in: 'in', ft: 'ft' };
  function sides(j) { // kept on the job: the server lets go of the page's numbers as soon as it is told which is which, and that news can come before the answer
    const l = j.loose ||= j.p.loose, u = l.unit || j.unit, got = j.got3 ||= [], [, side, how] = SIDES[got.length] || SIDES[2], said = (n) => `${l.n[n]}${u ? ' ' + (IN[u] || u) : ''}`;
    if (!u) return ['Which unit is it?', `<p class="named">${esc(j.p.name)}</p><p class="lead">The page says “${esc(l.text)}”, with no unit.</p><div class="picks two-up">${[['cm', 'cm'], ['in', 'inches']].map(([k, t]) => `<button class="btn" data-link="unit3" data-k="${k}">${t}</button>`).join('')}</div>${two(btn('byhand', 'Type them instead'))}`];
    return [`Which is the ${side}?`, `<p class="named">${esc(j.p.name)}</p><p class="lead">The page says “${esc(l.text)}”, but not which is which. ${side[0].toUpperCase()}${side.slice(1)} is ${how}.</p><div class="picks">${l.n.map((_, n) => { const at = got.indexOf(n); return `<button class="btn" data-link="side" data-n="${n}"${at < 0 ? '' : ' disabled'}><b>${said(n)}</b>${at < 0 ? '' : `<small>${SIDES[at][1]}</small>`}</button>`; }).join('')}</div>${two((got.length ? btn('unside', 'Start again') : '') + btn('byhand', 'Type them instead'))}`];
  }
  function words(j) { // → [the card's title, its body]
    const t = j.p?.type && word(j.p.type), r = j.room && esc(low(j.room));
    if (j.state === 'reading') return ['Reading the page', `<div class="read"><p>${esc(new URL(j.url).hostname.replace(/^www\./, ''))}</p><i class="run" aria-hidden="true"></i><small>Looking for its name, price and size. It works on a private link we just made for this house.</small></div>`];
    if (j.state === 'trying') return [`Trying it in the ${r}`, thing(j)];
    if (j.state === 'size') return [j.fixing ? 'Correct the size' : !j.typed && j.p && j.p.w && j.p.d && j.p.h ? 'What is it?' : 'How big is it?', form(j)];
    if (j.state === 'ceiling') { const h = C.ceilingOf(j.room), value = h == null ? '' : String(unit === 'in' ? Math.round(h / .0254 * 10) / 10 : Math.round(h * 1000) / 10); return ['Set ceiling height', `<form id="ceiling-form" class="ceiling-form" data-unit="${unit}" novalidate><p class="lead">Enter the height you measured in the ${r}. It is used for fit checks; the scanned wall shape stays the same.</p><div class="dims"><label><span>Ceiling height</span><input name="ceiling" inputmode="decimal" autocomplete="off" value="${value}" aria-label="Ceiling height"></label><label><span>Unit</span><select name="ceilingUnit"><option value="cm"${unit === 'cm' ? ' selected' : ''}>cm</option><option value="in"${unit === 'in' ? ' selected' : ''}>inches</option></select></label></div><p class="bad" role="alert" hidden></p>${two('<button class="btn main" type="submit">Use height</button><button class="btn" type="button" data-link="ceilingBack">Cancel</button>' + (j.room.ceiling != null ? `<button class="btn" type="button" data-link="ceilingClear">${j.room.source === 'measured-ceiling' ? 'Use original height' : 'Clear height'}</button>` : ''))}</form>`]; }
    if (j.state === 'clearance') return ['Check an opening', `<form id="clearance-form" class="ceiling-form" novalidate><p class="lead">Measure the clear width between walls or handrails and the clear height at one flat, rectangular opening. This checks the piece in one part, carried straight. It cannot check stairs, turns, landings or sloped ceilings.</p><div class="dims"><label><span>Clear width</span><input name="width" inputmode="decimal" autocomplete="off"></label><label><span>Clear height</span><input name="height" inputmode="decimal" autocomplete="off"></label><label><span>Unit</span><select name="clearanceUnit"><option value="cm"${unit === 'cm' ? ' selected' : ''}>cm</option><option value="in"${unit === 'in' ? ' selected' : ''}>inches</option></select></label></div><p class="bad" role="alert" hidden></p>${two('<button class="btn main" type="submit">Check opening</button><button class="btn" type="button" data-link="clearanceBack">Cancel</button>')}</form>`];
    if (j.state === 'sides') return sides(j);
    if (j.state === 'which') return [`Where should ${esc(a(j.p.type))} go?`, `${thing(j)}<p class="lead">There is none in this house yet. Choose a room.</p><div class="rooms">${j.rooms.map((o) => `<button class="btn" data-link="room" data-id="${esc(o.id)}">${esc(o.name)}</button>`).join('')}</div>`];
    const other = (main) => (j.other ? btn('other', `Try it in the ${esc(low(j.other))}`, main) : '');
    if (j.state === 'none') return [`No ${esc(t)} in the ${r} yet`, `${thing(j)}<p class="lead">${j.spot ? 'There is nothing to swap it with, but there is room for it.' : cause(j)}</p>${two((j.spot ? btn('spot', 'Find a place for it', true) : '') + other(!j.spot))}${fine(j)}`];
    if (j.state === 'locked') return [`The ${esc(its(j))} is locked`, `${thing(j)}<p class="lead">You asked for it to stay where it is. Unlock it to try this one in its place.</p>${two(btn('unlock', 'Unlock and try', true) + btn('close', 'Leave it'))}`];
    if (j.state === 'fits') return ['', `${stuck(j) ? verdict('part', `Fits the ${r}`, 'but not through the door', carried(j)) : j.cross?.spare < 0 ? verdict('part', `Fits the ${r}`, 'but not through the measured opening', carried(j)) : verdict(true, 'Fits', `in the ${r}`, `${j.old ? `${j.moved ? 'Tried in another spot, instead of' : 'Tried in place of'} ${yours(j)} ${esc(C.inWords(j.old.name))}.` : 'Tried as a new piece.'} ${carried(j)}`)}${thing(j)}${crossCheck(j)}${two(btn('keep', stuck(j) || j.cross?.spare < 0 ? 'Keep it anyway' : 'Keep it', !(stuck(j) || j.cross?.spare < 0)) + btn('back', j.old ? `Put the ${esc(its(j))} back` : 'Take it out'))}${fine(j)}`];
    if (j.state === 'no') { const more = j.plan.filter((o) => !o.locked).length > 1, reason = more ? `In the ${r}, ${esc(/^It /.test(j.reason) ? 'i' + j.reason.slice(1) : j.reason.replace(/^The /, 'the '))}` : esc(j.reason);
      return ['', `${verdict(false, 'Doesn’t fit', nowhereIn(j), reason)}${thing(j)}${two((j.spot ? btn('spot', 'Try another spot', true) : '') + other(!j.spot) + btn('another', 'Try another link', !j.spot && !j.other) + (j.spot && !j.other ? btn('close', `Keep the ${esc(its(j))}`) : ''))}<p class="lead after">${j.spot ? `There is another place for it in the ${r}.` : `Nowhere else in the ${r} works either. ${cause(j)}`}${apart(j)}</p>${fine(j)}`]; }
    return [esc(j.head), `<p class="lead">${esc(j.why)}</p>${two((j.type ? btn('type', 'Type the size', true) : '') + btn('another', 'Try another link', !j.type))}`];
  }
  const ready = () => go.setAttribute('aria-disabled', String(!off() && !field.value.trim()));
  function paint() {
    const w = at(), on = near(), may = there(), can = !off(), it = w.piece && C.movable(w.piece) ? w.piece : null, r = w.room; $('#top').hidden = !on; if (may && door.hidden && !used) door.classList.add('ping'); door.hidden = !may; document.body.classList.toggle('live', on); if (!may) return;
    label(); if (up) { // where it will be tried: in place of the picked piece, in this room, or wherever the house has such a piece
      set(scope, r ? `<i class="dot"></i><span class="t">${esc(it ? it.name.split(',')[0] : r.name)}${it ? `<span class="of"> · ${esc(r.name)}</span>` : ''}</span>` : `${HOME}<span class="t">Whole house</span>`); scope.classList.toggle('none', !r); if (r) scope.style.setProperty('--c', w.dot(r));
      tries.hidden = !can || !some.length; $('#offnote').hidden = can; field.hidden = !can; field.disabled = !can; go.setAttribute('aria-label', can ? 'See if it fits' : 'Type a size'); bar.classList.toggle('off', !can); ready();
      field.placeholder = `Paste a ${word(it ? it.type : 'sofa')} link. See if it fits${innerWidth <= 420 ? '' : ` your ${r ? 'room' : 'house'}`}.`.replace(/a (?=[aeiou])/, 'an ');
    }
    if (job) { const [head, html] = words(job); title.textContent = ''; title.innerHTML = head; card.classList.toggle('bare-head', !head); set(body, html); }
  }
  const back = { // the buttons
    keep() { close(); field.value = ''; paint(); },
    async back() { const j = job; if (!j.step) return; j.step = null; await hands().takeBack(); close(); },
    async spot() { const j = job, s = j.spot; if (!s || j.moving) return; j.moving = true; j.moved = !!j.old; j.it = s.at; await put(j, s.room, j.old ? [[j.old.id, s.at.id]] : []); j.moving = false; },
    other() { const j = job; j.want = null; view().right(); judge(j, { room: j.other }); }, room(b) { const j = job, r = C.findRoom(at().house, b.dataset.id)?.room; if (r) judge(j, { room: r }); },
    unlock() { const j = job; for (const i of C.group(j.room, j.old.id).items) i.locked = false; judge(j); },
    another() { close(); field.value = ''; open(); }, type() { typeIt(job); },
    byhand() { state(job, 'size'); $('.dims input', body)?.focus({ preventScroll: true }); }, unside() { job.got3 = []; draw(); }, unit3(b) { job.unit = b.dataset.k; draw(); $('.picks .btn', body)?.focus({ preventScroll: true }); },
    side(b) { const j = job, l = j.loose, m = METRES[l.unit || j.unit]; j.got3.push(Number(b.dataset.n)); if (j.got3.length < 2) { draw(); return $('.picks .btn:not([disabled])', body)?.focus({ preventScroll: true }); } j.got3.push([0, 1, 2].find((n) => !j.got3.includes(n))); const o = Object.fromEntries(['w', 'd', 'h'].map((k, n) => [k, Math.round(l.n[j.got3[n]] * m * 1e4) / 1e4])); draw(); j.got3 = []; if (!j.p.type) { Object.assign(j.p, o); return state(j, 'size'); } settle(j, j.p.type, o, (why) => { Object.assign(j.p, o); state(j, 'size'); say(why); }); },
    async fix() { const j = job; view().right(); if (j.step) { j.step = null; await hands().takeBack(); if (!now(j)) return; } j.fixing = true; j.was = j.old?.id || j.want; state(j, 'size'); $('input', body)?.focus({ preventScroll: true }); }, close() { close(); },
    async ceiling() { const j = job; view().right(); if (j.step) { j.step = null; await hands().takeBack(); if (!now(j)) return; } state(j, 'ceiling'); $('input', body)?.focus({ preventScroll: true }); },
    clearance() { state(job, 'clearance'); $('#clearance-form input', body)?.focus({ preventScroll: true }); }, clearanceBack() { state(job, 'fits'); },
    ceilingBack() { const j = job; judge(j, { room: j.room }); },
    ceilingClear() { const j = job; j.room.ceiling = null; draw(); judge(j, { room: j.room }); },
  };
  async function sizes(f) {
    const j = job, k = unit === 'in' ? .0254 : .01, o = {}, type = f.type.value; for (const n of ['w', 'd', 'h']) { o[n] = Math.round(parseFloat(f[n].value.replace(',', '.')) * k * 1e4) / 1e4; if (!(o[n] > 0)) { say('Give all three as numbers.'); return f[n].focus(); } if (o[n] > 6) { say(`That is over 6 metres. Is it in ${unit === 'in' ? 'cm' : 'inches'}?`); return f[n].focus(); } }
    if (o.w < .15 && o.d < .15) { say(`That is very small. Is it in ${unit === 'in' ? 'metres' : 'inches'}?`); return f.w.focus(); }
    if (!type) { say('Say what it is, so we know what it would replace.'); return f.type.focus(); } const go = $('[type=submit]', f); go.textContent = 'Checking'; go.disabled = true; settle(j, type, o, (why) => { go.disabled = false; go.textContent = 'See if it fits'; say(why); });
  }
  function setCeiling(f) { const j = job, v = Number(String(f.elements.ceiling.value).replace(',', '.')), h = Math.round(v * (f.elements.ceilingUnit.value === 'in' ? .0254 : .01) * 1e4) / 1e4; if (!Number.isFinite(h) || h < 1.8 || h > 6) { say('Use a ceiling height from 1.8 to 6 metres.'); return f.elements.ceiling.focus(); } j.room.ceiling = h; draw(); judge(j, { room: j.room }); }
  function checkOpening(f) {
    const j = job, factor = f.elements.clearanceUnit.value === 'in' ? .0254 : .01, read = (name) => Number(String(f.elements[name].value).trim().replace(',', '.')) * factor, width = read('width'), h = read('height');
    if (![width, h].every((v) => Number.isFinite(v) && v > 0 && v <= 6)) { say('Enter a width and height above zero and at most 6 metres.'); return; }
    j.cross = { width, h, u: f.elements.clearanceUnit.value, spare: C.spareAt({ width, h }, j.it) }; state(j, 'fits');
  }
  const say = (t) => { const e = $('.bad', body); if (e) { e.textContent = t; e.hidden = false; } };
  async function settle(j, type, o, no) { // the size is known: to the server's record of the piece, if there is one, and then the answer
    const named = (shop) => `${word(type)[0].toUpperCase()}${word(type).slice(1)}${shop ? ' from ' + shop : ', size you typed'}`, shop = j.url && new URL(j.url).hostname.replace(/^www\./, ''); j.want ??= j.was;
    if (j.typed) { j.p = { name: named(shop), price: null, currency: 'USD', color: '#b9aea4', url: j.url || '', shop, type, ...o, sizeFrom: 'you' }; j.fixing = j.asks = false; return judge(j); } j.sent = true; j.got = false;
    try { const r = await live.size(j.id, { type, ...o }); if (!now(j)) return; if (!r?.ok) throw Object.assign(new Error('refused'), { said: r?.message }); j.p = { ...(j.p || { sku: 'link-' + j.id, name: named(shop), price: null, currency: 'USD', color: '#b9aea4', url: j.url, shop }), type, ...o, sizeFrom: 'you' }; if (!j.got) { j.sent = j.fixing = false; judge(j); } }
    catch (e) { if (!now(j)) return; j.sent = false; no(e.said || 'The server can’t be reached. Try again.'); }
  }
  // "Doesn't fit", said in the room as well: the name on the piece, and one word on the spot
  function label() {
    const j = job, narrow = j?.state === 'fits' && stuck(j), p = (j?.state === 'no' || narrow) && view()?.wrongAt?.(); if (!p) { if (tagged) { tagged = ''; marks.innerHTML = ''; } return; } if (narrow) { const html = `<span class="mk no">${long(j.way.door.width)} door</span>`; if (tagged !== html) { tagged = html; marks.innerHTML = html; } const [e] = marks.children, [x, y] = [p.spot[0], p.spot[1] - 30]; e.style.transform = `translate(${Math.round(Math.max(e.offsetWidth / 2 + 8, Math.min(innerWidth - e.offsetWidth / 2 - 8, x)))}px, ${Math.round(y)}px) translate(-50%, -50%)`; return; } const why = j.v?.why || {}, spot = !p.spot ? '' : why.kind === 'door' ? 'Doorway' : why.kind === 'overlap' ? C.inWords(j.room.items.find((i) => i.id === why.other)?.name || '').replace(/^./, (c) => c.toUpperCase()) : '', html = `<span class="mk">${esc(j.p.name.split(',')[0])}</span>${spot ? `<span class="mk no">${esc(spot)}</span>` : ''}`;
    if (tagged !== html) { tagged = html; marks.innerHTML = html; } const [a, b] = marks.children, put = (e, [x, y]) => { e.style.transform = `translate(${Math.round(Math.max(e.offsetWidth / 2 + 8, Math.min(innerWidth - e.offsetWidth / 2 - 8, x)))}px, ${Math.round(y)}px) translate(-50%, -50%)`; }; let [x, y] = p.piece; y -= 26; if (b) { const [u, v] = p.spot, near = Math.abs(u - x) < (a.offsetWidth + b.offsetWidth) / 2 + 8 && Math.abs(v - y) < 32; put(b, p.spot); if (near) y = v - 34; } put(a, [x, y]);
  }
  function close(quiet) { const j = job; if (!j) return; job = null; clearTimeout(j.late); j.stop?.(); view()?.right?.(); if (j.step) { hands()?.settleTrial(); kept(j); } if (!quiet) draw(); }
  // a piece that is being tried stays when its card goes, as everywhere else, however it goes: that is said, and one press takes it back
  function kept(j) {
    const s = j.step, H = hands(); tell(`Kept. The ${low(j.room)} has the ${C.inWords(j.p.name)} now.`, { ms: 9000, label: 'Undo', act: async () => { if (at().away || hands() !== H || !await H.undoOnly(s)) tell('Something changed after that. Use the undo arrow, one step at a time.', { ms: 5000 }); } });
  }

  // ---------- presses and keys ----------
  bar.addEventListener('submit', ask); door.addEventListener('click', () => (up ? shut(true) : open())); $('#offnote').addEventListener('click', () => typeIt()); field.addEventListener('input', () => ready()); field.addEventListener('focus', () => field.select());
  field.addEventListener('paste', () => setTimeout(() => { if (address(field.value) && !busy()) bar.requestSubmit(); })); // a whole link was pasted: that is the question
  tries.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { field.value = some[b.dataset.n].url; bar.requestSubmit(); } });
  card.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b || !job) return; if (b.dataset.link) return void back[b.dataset.link](b); if (b.dataset.unit && b.dataset.unit !== unit) { const f = $('#sizes'), k = b.dataset.unit === 'in' ? 1 / 2.54 : 2.54; unit = b.dataset.unit; try { localStorage.setItem('unit', unit); } catch {} for (const n of ['w', 'd', 'h']) { const v = parseFloat(f[n].value.replace(',', '.')); if (v) f[n].value = Math.round(v * k * 10) / 10; } for (const o of f.querySelectorAll('[data-unit]')) o.setAttribute('aria-pressed', String(o.dataset.unit === unit)); } });
  card.addEventListener('focusin', (e) => keys(e.target.matches('.dims input'))); card.addEventListener('focusout', (e) => { if (!e.relatedTarget?.matches?.('.dims input')) setTimeout(() => { if (!card.contains(document.activeElement) || !document.activeElement.matches('.dims input')) keys(false); }); });
  card.addEventListener('change', (e) => { const f = e.target.closest('#ceiling-form'); if (!f || e.target.name !== 'ceilingUnit') return; const v = Number(String(f.elements.ceiling.value).replace(',', '.')), to = e.target.value; if (Number.isFinite(v) && v > 0 && f.dataset.unit !== to) f.elements.ceiling.value = String(Math.round(v * (to === 'in' ? 1 / 2.54 : 2.54) * 10) / 10); f.dataset.unit = to; });
  card.addEventListener('paste', (e) => { const f = e.target.closest('#sizes'), t = f && e.target.matches('.dims input') && three(e.clipboardData.getData('text')); if (!t) return; e.preventDefault(); if (t.unit && t.unit !== unit) $(`[data-unit="${t.unit}"]`, f).click(); ['w', 'd', 'h'].forEach((n, k) => { f[n].value = Math.round(t.v[k] * 10) / 10; }); $('[type=submit]', f).focus({ preventScroll: true }); });
  card.addEventListener('submit', (e) => { e.preventDefault(); if (e.target.id === 'ceiling-form') setCeiling(e.target); else if (e.target.id === 'clearance-form') checkOpening(e.target); else if (e.target.id === 'sizes') sizes(e.target); });
  addEventListener('keydown', (e) => { if (e.key !== 'Escape') return; if (up && !dock.menuOpen && $('#sharecard').hidden) { e.preventDefault(); e.stopImmediatePropagation(); shut(true); } else if (job && !dock.menuOpen && !view()?.held && $('#sharecard').hidden && $('#lampline').hidden) { e.preventDefault(); e.stopImmediatePropagation(); close(); } }, true);

  document.addEventListener('pointerdown', (e) => { spent = false; if (up && !e.target.closest('#linkline, #linkbtn')) { spent = true; shut(); } }, true); // a press anywhere else closes it, and does only that on empty ground: as with the lamp
  document.addEventListener('paste', (e) => { // a web address pasted with no field in use is the question itself. Only a whole address, never this app's own
    if (e.target.closest?.('input, textarea, select, [contenteditable]') || !$('#sharecard').hidden) return; const t = (e.clipboardData?.getData('text') || '').trim(), url = /^https?:\/\/\S+$/i.test(t) && address(t); if (!url || new URL(url).host === location.host || !there()) return;
    e.preventDefault(); if (!open() || off()) return; field.value = url; ready(); bar.requestSubmit();
  });

  return {
    // may the field be seen? Not while the landing page's last frame still lies over our house
    begin() { shown = true; }, open,
    // a link that came in the page's own address. From our own page it is read at once; from anywhere else it only waits in the field, because a read costs money
    arrive(t, ours) { const url = address(t); if (!url || new URL(url).host === location.host || !open() || off()) return; field.value = url; ready(); if (ours) bar.requestSubmit(); }, examples(l) { some = (Array.isArray(l) ? l : []).map((o) => { const url = address(typeof o === 'string' ? o : o?.url || ''); return url && { url, name: String((typeof o === 'object' && o.name) || new URL(url).hostname.replace(/^www\./, '')).slice(0, 34) }; }).filter(Boolean).slice(0, 3); tries.innerHTML = some.length ? '<span class="lnote short">Try one</span>' + some.map((o, n) => `<button class="eg" type="button" data-n="${n}">${esc(o.name)}</button>`).join('') : ''; },
    place: label,
    get line() { return up; }, shut, spent: () => spent, get top() { return up ? line.getBoundingClientRect().top : 1e9; }, get hint() { return there() && !used && !off(); }, // hint: has this visitor yet to find it?
    get card() { return !!job; }, get stage() { return job?.state || ''; }, paint, close,
    // before anything is drawn: the visitor went somewhere else, or the step was undone
    heed() { const w = at(), j = job; if (up && w.away) shut(false, true); if (!j) return; if (w.away || (j.room && !j.going && ['fits', 'no', 'none', 'locked', 'size', 'clearance'].includes(j.state) && (w.room?.id !== j.room.id || !C.findRoom(w.house, j.room.id)))) return close(true); if (j.step && hands()?.trial !== j.step && ['fits', 'clearance'].includes(j.state)) { j.step = null; close(true); } },
    changed(roomId) { const j = job; if (j && j.state === 'no' && j.room.id === roomId) { view().right(); j.old && j.room.items.some((i) => i.id === j.old.id) ? judge(j) : (j.want = null, judge(j)); } }, // someone else moved something meanwhile
    tried: (id) => job?.state === 'fits' && job.it.id === id,
  };
}
