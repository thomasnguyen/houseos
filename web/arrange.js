// Moving, turning, locking, undoing and swapping one piece in the showroom (docs/design/05-arrange.md).
// core.js decides what fits, house.js draws it; this file holds what is selected, what is being tried and the steps to undo,
// and fills the panel at piece level. home.js calls paint() whenever it draws the panel.
const C = window.Core, $ = (s) => document.querySelector(s), body = document.body;
const PLURAL = { shelf: 'shelves', tv: 'TVs' }, word = (t) => (t === 'tv' ? 'TV' : t), words = (t, n) => (n === 1 ? word(t) : PLURAL[t] || t + 's');
const ICON = { turn: '<path d="M13 8a5 5 0 1 1-1.7-3.8M13 2.5v3h-3"/>', lock: '<rect x="3.5" y="7" width="9" height="6.5" rx="1.6"/><path d="M5.5 7V5a2.5 2.5 0 0 1 4.6-1.3"/>', locked: '<rect x="3.5" y="7" width="9" height="6.5" rx="1.6"/><path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2"/>' };
const svg = (k) => `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${ICON[k]}</svg>`;

export function createArranger({ view, house, catalog, look, draw: drawPanel, money, esc, phone }) {
  const draw = () => { drawPanel(); if (phone()) view.refit(); }; // the sheet's height is part of the frame the camera aims for
  const log = C.makeHistory(50), cards = new Map(), pictures = new Map(), still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let sel = null, trying = null, hand = null, note = null, busy = false, blocked = new Set(), offer = null, shown = null;
  const room = () => { const id = view.focus.room; return id ? C.findRoom(house, id)?.room : null; }, inRoom = (r, id) => r && (r.items.find((i) => i.id === id) || (r.fittings || []).find((i) => i.id === id)), item = () => inRoom(room(), sel);
  const near = () => C.findRoom(house, view.focus.room).floor.rooms, lockedOne = (r, id) => C.group(r, id)?.items.find((i) => i.locked), price = (i) => (i.sku ? i.price : 0);
  const light = (i) => (i.locked && C.movable(i) ? { colour: look.light, gain: look.locked } : trying && i.sku ? { colour: look.amber, gain: look.amberGain } : { colour: look.light, gain: look.gain });
  const mark = () => { const i = item(); view.mark(i ? i.id : null, i ? light(i) : {}); };

  // ---------- what the sub line says for a moment ----------
  function say(text, cls = 'no', ms = 2400) { clearTimeout(note?.timer); if (note?.text === text && !ms) return; note = text ? { text, cls, timer: ms ? setTimeout(() => { note = null; sub(); }, ms) : 0 } : null; sub(); }
  function sub() {
    const i = item(), el = $('#sub'); if (!i) return; const fixed = !C.movable(i), was = el.textContent;
    el.className = note ? `${note.cls} long` : fixed ? 'long' : ''; if (note) el.textContent = note.text; else if (fixed) el.textContent = i.added ? 'We added this light. It stays where it is.' : 'Part of the house. It stays where it is.'; else el.innerHTML = `${i.w.toFixed(2)} × ${i.d.toFixed(2)} m · ${i.sku ? `<span class="new">${money(i.price)}</span>` : 'yours'}${C.group(room(), i.id).fittings.some((f) => f.kind !== 'laptop') ? ' · carries its lamp' : ''}`;
    if (el.textContent !== was && !still) el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 160, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' });
  }
  const lockedNote = (i) => say(`The ${C.inWords(i.name)} is locked. Unlock it to move it.`, 'soft');

  // ---------- selecting ----------
  function select(id, quiet) { // letting go of a piece that is being tried keeps it
    if (id === sel) return; sel = id; trying = null; blocked.clear(); clearTimeout(note?.timer); note = null; offer = null; if (quiet) return; mark(); draw(); if (id) warm();
  }
  // The models that fit are fetched, and their shaders built, as soon as the piece is selected: a tap on a card then swaps at once.
  let warming = 0; async function warm() { const me = ++warming, r = room(); await new Promise((ok) => setTimeout(ok, 220)); const list = offer ? [offer.mine, ...offer.list].filter(Boolean) : []; if (me !== warming || !sel) return; try { await view.fadable(sel); } catch {} for (const i of list) { if (me !== warming) return; try { await view.ready(i, r); } catch {} } }
  function commit(r, out, from, to) { const was = C.holds(r); Object.assign(r, C.holds(out)); log.push({ room: r.id, from, to, before: was, after: C.holds(r) }); blocked.clear(); offer = null; }

  view.onTap = (i) => { if (busy) return true; if (i) { select(i.id); return true; } if (!sel) return false; select(null); return true; };
  view.mayGrab = (i, touch) => (busy || !C.movable(i) || lockedOne(room(), i.id) ? null : touch && i.id !== sel ? 'rest' : 'now');
  view.onStuck = (i) => { const l = i.id === sel && C.movable(i) && lockedOne(room(), i.id); if (l) lockedNote(l); };

  // ---------- holding ----------
  view.onGrab = (i) => {
    if (busy) return null; const r = room(); if (sel !== i.id) select(i.id, true); else if (trying) trying = null;
    const at = view.lift(i.id); hand = { r, id: i.id, start: at, last: at, key: '' }; mark(); say(null); body.classList.add('held'); draw(); return at;
  };
  view.onAsk = (to) => { if (hand) follow(C.slide(hand.r, hand.id, to, hand.last)); };
  function follow(s) {
    const h = hand; h.last = { x: s.x, z: s.z, rot: s.rot }; view.hold(h.last); const key = s.why ? s.why.kind + (s.why.other || '') : ''; if (key === h.key) return; h.key = key;
    view.refuse(!!s.why, s.why?.other); if (s.why) say(C.reason(near(), h.r, s.why, s.asked), 'no', 0); else say(null);
  }
  view.onRelease = (how) => {
    const h = hand; if (!h) return; hand = null; body.classList.remove('held'); say(null); const gain = light(item()).gain, d = Math.hypot(h.last.x - h.start.x, h.last.z - h.start.z), turned = Math.abs(h.last.rot - h.start.rot) > 1e-6; let back = how === 'cancel';
    if (!back && (d >= .02 || turned)) { const out = C.land(h.r, h.id, h.last); if (out.why) { back = true; say(C.reason(near(), h.r, out.why, { ...item(), ...h.last })); } else commit(h.r, out.room, h.id, h.id); }
    view.drop({ gain, back }); draw(); warm();
  };

  // ---------- the buttons ----------
  function turn() {
    const i = item(), r = room(); if (!i || busy || !C.movable(i)) return; const l = lockedOne(r, i.id); if (l) return lockedNote(l);
    if (hand) { const p = C.turnAt(r, i.id, hand.last); if (p) { hand.last = { x: p.x, z: p.z, rot: p.rot }; view.hold(hand.last); } else say(C.reason(near(), r, { kind: 'turn' }, i)); return; }
    if (trying) keep(); const out = C.turnPiece(r, i.id); if (out.why) { view.noTurn(i.id); return say(C.reason(near(), r, out.why, i)); }
    say(null); commit(r, out.room, i.id, i.id); view.turn(i.id, light(item()).gain); draw(); warm();
  }
  function lock() { const i = item(); if (!i || hand || busy || !C.movable(i)) return; if (trying) keep(); i.locked = !i.locked; say(null); mark(); draw(); }
  function keep() { if (!trying) return; trying = null; const d = $('#diff'); if (d.textContent && !still) { d.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 220, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' }).finished.finally(() => draw()); d.dataset.leaving = '1'; } mark(); draw(); }
  // Show `next` where the selected piece was. The model is in before anything changes, so a file that fails changes nothing.
  async function change(r, from, next, out, step, wanted = () => true) {
    busy = true; try { await view.ready(next, r); } catch (e) { console.warn(e); busy = false; say(`That one didn't load. The ${word(inRoom(r, from).type)} stays.`); return false; }
    if (!wanted()) { busy = false; draw(); return false; } // the visitor let go of the piece or left the room while the model was on its way
    step(); if (sel === from) sel = next.id; const l = inRoom(r, next.id); view.swap(from, l, light(l)); busy = false; return true;
  }
  async function tryOne(key) {
    const i = item(), r = room(), next = offer && [offer.mine, ...offer.list].find((o) => o && (o.sku || o.id) === key); if (!i || !next || busy || hand || blocked.has(key)) return; const l = lockedOne(r, i.id); if (l) return lockedNote(l);
    if (trying && next.id === trying.old.id) return putBack();
    const out = C.swapPiece(r, i.id, next); if (out.why) { blocked.add(key); say(out.why.kind === 'path' ? C.reason(near(), r, out.why, next).replace('That would', 'That one would') : C.reason(near(), r, out.why, next)); return draw(); }
    if (await change(r, i.id, next, out, () => { if (sel === i.id) trying ??= { old: C.clone(i), before: C.holds(r) }; commit(r, out.room, i.id, next.id); }, () => sel === i.id)) { say(null); draw(); warm(); }
  }
  async function putBack() { const i = item(), r = room(), t = trying; if (!t || busy) return; if (await change(r, i.id, t.old, null, () => { trying = null; commit(r, C.restore(r, t.before), i.id, t.old.id); })) { say(null); draw(); warm(); } }
  async function step(way) {
    if (busy || hand) return; const s = log[way](); if (!s) return; const [from, to, state] = way === 'undo' ? [s.to, s.from, s.before] : [s.from, s.to, s.after], r = C.findRoom(house, s.room).room;
    if (view.focus.room !== r.id) { busy = true; view.focusRoom(r.id); while (!view.resting()) await new Promise((ok) => setTimeout(ok, 30)); busy = false; }
    const put = () => { Object.assign(r, C.holds(C.restore(r, state))); blocked.clear(); offer = null; if (trying && to === trying.old.id) trying = null; }, mine = sel === from; say(null);
    if (from === to) { put(); view.slide(to); if (mine) mark(); } else { const next = state.items.find((i) => i.id === to); if (!await change(r, from, next, null, put)) { log[way === 'undo' ? 'redo' : 'undo'](); return draw(); } }
    if (!mine) view.flash(to); draw(); if (sel) warm();
  }

  // ---------- the panel at piece level ----------
  const picture = async (i, r, img) => { if (!pictures.has(i.id)) pictures.set(i.id, view.portrait(i, r)); try { img.src = await pictures.get(i.id); } catch (e) { console.warn(e); } };
  function card(i, r, here) { // one node per piece, kept: a picture is asked for once and never flickers
    const key = i.sku || i.id; let li = cards.get(key);
    if (!li) { li = document.createElement('li'); li.innerHTML = `<button class="card" data-act="try" data-key="${esc(key)}" style="--c:${esc(i.color || '#b9aea4')}"><span class="pic"><img alt="" hidden></span><b></b><span class="line"><span class="size"></span>${i.sku ? `<span class="new">${money(i.price)}</span>` : '<span class="mine">yours</span>'}</span></button>`; cards.set(key, li); const img = li.querySelector('img'); img.loading = i.sku ? 'eager' : 'auto'; img.onload = () => { img.hidden = false; }; if (i.sku) img.src = `cards/${encodeURIComponent(i.sku.toLowerCase())}.jpg`; else picture(i, r, img); }
    // On a phone the colour in a name is left to the picture (.tint).
    const b = li.firstChild; b.title = i.name; { const [name, ...tint] = i.name.split(','); b.querySelector('b').innerHTML = `${esc(name)}${tint.length ? `<span class="tint">,${esc(tint.join(','))}</span>` : ''}`; }
    b.querySelector('.size').textContent = `${i.w.toFixed(2)} × ${i.d.toFixed(2)} m`; const tag = b.querySelector('i'); if (here && !tag) b.insertAdjacentHTML('beforeend', '<i>In the room</i>'); else if (!here && tag) tag.remove();
    if (here) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current'); return li;
  }
  function paint(r) {
    const h = $('#hist'), [u, d] = h.children; h.hidden = !log.canUndo && !log.canRedo; u.setAttribute('aria-disabled', String(!log.canUndo)); d.setAttribute('aria-disabled', String(!log.canRedo));
    const i = r && inRoom(r, sel), on = !!i; if (!on) { sel = null; shown = null; } body.classList.toggle('lv-piece', on); body.classList.toggle('trying', !!trying); $('#toroom').hidden = $('#toroom-sep').hidden = !on; const acts = $('#acts'), fits = $('#fits'), no = $('#nofit'), diff = $('#diff');
    if (trying || !diff.dataset.leaving) { const n = trying && on ? price(i) - price(trying.old) : 0; diff.textContent = n ? `${n > 0 ? '+' : '−'}${money(Math.abs(n))}` : ''; } if (!trying) delete diff.dataset.leaving;
    acts.hidden = fits.hidden = no.hidden = true; no.className = 'nofit'; fits.className = 'fits'; if (!on) { $('#sub').className = ''; return; }
    $('#title').textContent = phone() && i.sku ? i.name.split(',')[0] : i.name; $('#toroom').textContent = r.name; sub(); const list = $('#list'); if (!C.movable(i)) { list.replaceChildren(); return; }
    const isLocked = !!lockedOne(r, i.id); acts.hidden = false;
    acts.innerHTML = trying ? `<button class="pill main" data-act="keep">Keep it</button><button class="pill" data-act="back">Put the ${word(trying.old.type)} back</button>` : `<button class="pill" data-act="turn" aria-disabled="${isLocked}">${svg('turn')}Turn</button><button class="pill" data-act="lock" aria-pressed="${!!i.locked}">${svg(i.locked ? 'locked' : 'lock')}${i.locked ? 'Locked' : 'Lock'}</button>`;
    if (hand) { fits.hidden = false; if (!fits.innerHTML || shown !== sel) { offer = C.fits(r, sel, catalog); } else return; }
    offer ??= C.fits(r, sel, catalog); const { mine, list: rest, fit, all } = offer, left = all - fit, big = (n) => (offer.cut ? `${n} more ${n === 1 ? "doesn't" : "don't"} fit this spot.` : `${n} more ${n === 1 ? 'is' : 'are'} too big for this spot.`), more = [mine, ...rest].filter(Boolean).slice(0, 11);
    fits.hidden = false; if (isLocked) { fits.className = 'fits said'; fits.textContent = 'Unlock it to move or swap it.'; } else fits.innerHTML = `Things that fit here <span>${fit} of ${all} ${words(i.type, all)}</span>`;
    if (!more.length) { list.replaceChildren(); no.hidden = false; no.className = 'nofit only'; no.textContent = i.sku ? `Only this one fits here.${left ? ' ' + big(left) : ''}` : `Nothing else in the sample catalog fits this spot. Move the ${word(i.type)} somewhere roomier and look again.`; shown = sel; return; }
    if (left) { no.hidden = false; no.textContent = big(left); }
    let ul = list.querySelector('.cards'); const same = !!ul; moved = same && !still ? new Map([...ul.children].map((li) => [li, li.getBoundingClientRect()])) : null; if (!ul) { ul = document.createElement('ul'); ul.className = 'cards'; list.replaceChildren(ul); }
    ul.replaceChildren(card(i, r, true), ...more.map((o) => card(o, r, false))); for (const b of ul.querySelectorAll('.card')) b.setAttribute('aria-disabled', String(isLocked || blocked.has(b.dataset.key))); if (!same || shown !== sel) list.scrollLeft = 0; shown = sel;
  }
  // Cards that changed places slide there. Called once the list has its height: a card on its way would be measured where it was.
  let moved = null; function slideCards() {
    const was = moved; moved = null; if (was) for (const li of document.querySelectorAll('.cards > li')) { const a = was.get(li), b = li.getBoundingClientRect(); if (a && a.width && b.width && (a.left !== b.left || a.top !== b.top)) li.animate([{ transform: `translate(${a.left - b.left}px, ${a.top - b.top}px)` }, { transform: 'none' }], { duration: 220, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' }); }
  }

  const act = (what, b) => { if (b?.getAttribute('aria-disabled') === 'true' && what !== 'turn' && what !== 'try') return; if (what === 'try') { if (!b.hasAttribute('aria-current')) tryOne(b.dataset.key); } else ({ turn, lock, keep, back: putBack, room: () => select(null), undo: () => step('undo'), redo: () => step('redo') })[what]?.(); };
  return {
    get on() { return !!sel; }, get selected() { return sel; }, get busy() { return busy; }, paint, slideCards, act,
    // the camera is leaving the room: let go of the piece first
    leave() { if (hand) view.onRelease('cancel'); if (!sel) return; sel = trying = null; clearTimeout(note?.timer); note = null; offer = null; view.mark(null); },
    key(e) { // true: this key was ours
      if (e.target.matches?.('textarea, input')) return false; const k = e.key.toLowerCase();
      if ((e.metaKey || e.ctrlKey) && k === 'z') { e.preventDefault(); step(e.shiftKey ? 'redo' : 'undo'); return true; } if (e.metaKey || e.ctrlKey || e.altKey) return false;
      if (k === 'escape' && hand) { view.onRelease('cancel'); return true; } if (k === 'escape' && sel) { select(null); return true; } if (k === 'r' && sel) { turn(); return true; } if (k === 'l' && sel) { lock(); return true; } return false;
    },
  };
}
