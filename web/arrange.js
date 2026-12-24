// Moving, turning, locking, undoing and swapping one piece in the showroom (docs/design/05-arrange.md).
// core.js decides what fits, house.js draws it; this file holds what is selected, what is being tried and the steps to undo,
// and fills the bar on the piece and the card of things that fit. home.js calls paint() whenever it draws the page.
// A whole request to the lamp (lamp.js) is one step here too: undone and done again in one go, exactly.
const C = window.Core, $ = (s) => document.querySelector(s), body = document.body;
const PLURAL = { shelf: 'shelves', tv: 'TVs' }, word = (t) => (t === 'tv' ? 'TV' : t), words = (t, n) => (n === 1 ? word(t) : PLURAL[t] || t + 's');
const ICON = { turn: '<path d="M13 8a5 5 0 1 1-1.7-3.8M13 2.5v3h-3"/>', lock: '<rect x="3.5" y="7" width="9" height="6.5" rx="1.6"/><path d="M5.5 7V5a2.5 2.5 0 0 1 4.6-1.3"/>', locked: '<rect x="3.5" y="7" width="9" height="6.5" rx="1.6"/><path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2"/>' };
const SWAP = '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h11.5M12.5 4l3 3-3 3M16 13H4.5M7.5 10l-3 3 3 3"/></svg>';
const svg = (k) => `<svg viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${ICON[k]}</svg>`;

// dock: the bar's place (fit) and which card the slot holds (kind). locked(): this house came by a view-only link. A piece can be picked, to read what it is, and that is all.
export function createArranger({ view, house, catalog, look, draw, dock, set, money, esc, worth, extra = () => [], changed = () => {}, cue = () => {}, locked = () => false }) { // cue: a sound, if there is any (sound.js)
  const log = C.makeHistory(50), cards = new Map(), pictures = new Map(), still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let sel = null, trying = null, hand = null, note = null, busy = false, blocked = new Set(), offer = null, shown = null, picks = 0, held = null, trial = null; // trial: the step that put in a piece from a shop's link, until it is kept or put back. picks: counts every new pick, so the bar arrives once for each
  const room = () => { const id = view.focus.room; return id ? C.findRoom(house, id)?.room : null; }, inRoom = (r, id) => r && (r.items.find((i) => i.id === id) || (r.fittings || []).find((i) => i.id === id)), inHold = () => !!held && view.focus.room === held.id, item = () => (inHold() ? null : inRoom(room(), sel));
  // held: { id, all }: a request is out for this room, or its answer waits there. Nothing in it can be picked, moved or undone until
  // that is over; `all`: no step can be taken back anywhere meanwhile. ask: what lamp.js wants to hear
  const ask = { peeking: () => false, look() {}, stepped() {}, spent: () => false }, stuck = (way) => { const s = log.peek(way); return !s || locked() || (!!held && (held.all || s.room === held.id)); };
  const near = () => C.findRoom(house, view.focus.room).floor.rooms, lockedOne = (r, id) => C.group(r, id)?.items.find((i) => i.locked), price = (i) => (i.sku ? i.price : 0);
  const light = (i) => (i.locked && C.movable(i) ? { colour: look.light, gain: look.locked } : trying && i.sku ? { colour: look.amber, gain: look.amberGain } : { colour: look.light, gain: look.gain });
  const mark = () => { const i = item(); view.mark(i ? i.id : null, i ? light(i) : {}); };

  // ---------- the bar's one line: the piece's size and price, or for a moment what stopped it ----------
  function say(text, cls = 'no', ms = 2400) { clearTimeout(note?.timer); if (note?.text === text && !ms) return; note = text ? { text, cls, timer: ms ? setTimeout(() => { note = null; sub(); }, ms) : 0 } : null; sub(); }
  function sub() {
    const i = item(), el = $('#line'), say = $('#bubble'); if (!i) return; const was = el.textContent; el.className = note ? note.cls : ''; say.className = 'bubble ' + (note ? note.cls : '');
    const text = note ? note.text : C.movable(i) ? '' : i.added ? 'We added this light. It stays where it is.' : 'Part of the house. It stays where it is.'; say.textContent = text; // the phone's bar has no words of its own: these show by it
    if (text) el.textContent = text; else el.innerHTML = `${i.w.toFixed(2)} × ${i.d.toFixed(2)} m · ${i.sku ? `<span class="new">${esc(worth(i))}</span>` : /^typed-/.test(i.id) ? 'size you typed' : locked() ? 'already here' : 'yours'}${C.group(room(), i.id).fittings.some((f) => f.kind !== 'laptop') ? ' · carries its lamp' : ''}`;
    if (el.textContent !== was) { el.title = text; if (!still) for (const e of [el, say]) e.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 160, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' }); dock.fit(); }
  }
  const lockedNote = (i) => { cue('no'); say(`The ${C.inWords(i.name)} is locked. Unlock it to move it.`, 'soft'); };

  // ---------- selecting ----------
  function select(id, quiet) { // letting go of a piece that is being tried keeps it
    if (id === sel) return; sel = id; trying = trial = null; blocked.clear(); clearTimeout(note?.timer); note = null; offer = null; if (id) picks++; if (quiet) return; if (id) cue('pick'); mark(); draw(); if (id) warm();
  }
  // The models that fit are fetched, and their shaders built, as soon as the piece is selected: a tap on a card then swaps at once.
  let warming = 0; async function warm() { const me = ++warming, r = room(); await new Promise((ok) => setTimeout(ok, 220)); const list = offer ? [offer.mine, ...offer.list].filter(Boolean) : []; if (me !== warming || !sel) return; try { await view.fadable(sel); } catch {} for (const i of list) { if (me !== warming) return; try { await view.ready(i, r); } catch {} } }
  function commit(r, out, from, to) { const was = C.holds(r); Object.assign(r, C.holds(out)); log.push({ room: r.id, from, to, before: was, after: C.holds(r) }); blocked.clear(); offer = null; }

  view.onTap = (i) => { if (busy) return true; if (inHold()) return !!i; if (ask.peeking()) { const now = ask.look(i && i.id); i = i && inRoom(room(), now); if (!i) return true; } if (i) { select(i.id); return true; } if (!sel) return ask.spent(); select(null); return true; };
  view.mayGrab = (i, touch) => (busy || locked() || inHold() || ask.peeking() || !C.movable(i) || lockedOne(room(), i.id) ? null : touch && i.id !== sel ? 'rest' : 'now');
  view.onStuck = (i) => { const l = i.id === sel && C.movable(i) && lockedOne(room(), i.id); if (l) lockedNote(l); };

  // ---------- holding ----------
  view.onGrab = (i) => {
    if (busy || locked() || inHold()) return null; const r = room(); trial = null; if (sel !== i.id) select(i.id, true); else if (trying) trying = null;
    const at = view.lift(i.id); hand = { r, id: i.id, start: at, last: at, key: '' }; mark(); say(null); body.classList.add('held'); draw(); cue('lift', i); return at;
  };
  view.onAsk = (to) => { if (hand) follow(C.slide(hand.r, hand.id, to, hand.last)); };
  function follow(s) {
    const h = hand; h.last = { x: s.x, z: s.z, rot: s.rot }; h.no = s.why ? s : null; view.hold(h.last); const key = s.why ? s.why.kind + (s.why.other || '') : ''; if (key === h.key) return; h.key = key; if (key) cue('no');
    view.refuse(!!s.why, s.why?.other); if (s.why) say(C.reason(near(), h.r, s.why, s.asked), 'no', 0); else say(null);
  }
  view.onRelease = (how) => {
    const h = hand; if (!h) return; hand = null; body.classList.remove('held'); say(null); const gain = light(item()).gain, d = Math.hypot(h.last.x - h.start.x, h.last.z - h.start.z), turned = Math.abs(h.last.rot - h.start.rot) > 1e-6; let back = how === 'cancel' || !!h.no?.back; // stopped by an overlap: exactly where it was
    if (h.no && how !== 'cancel' && (back || (d < .02 && !turned))) say(C.reason(near(), h.r, h.no.why, h.no.asked)); // it did not move, and this is why
    if (!back && (d >= .02 || turned)) { const out = C.land(h.r, h.id, h.last); if (out.why) { back = true; say(C.reason(near(), h.r, out.why, { ...item(), ...h.last })); } else commit(h.r, out.room, h.id, h.id); }
    view.drop({ gain, back }); cue(back ? 'back' : 'set', item()); draw(); warm();
  };

  // ---------- the buttons ----------
  let leaving = false; const diffs = () => [...document.querySelectorAll('.diff')]; // the difference beside the room's sum
  function turn() {
    const i = item(), r = room(); if (!i || busy || locked() || !C.movable(i)) return; const l = lockedOne(r, i.id); if (l) return lockedNote(l);
    if (hand) { const p = C.turnAt(r, i.id, hand.last); if (p) { hand.no = null; hand.last = { x: p.x, z: p.z, rot: p.rot }; view.hold(hand.last); } else { cue('no'); say(C.reason(near(), r, { kind: 'turn' }, i)); } return; }
    if (trying) keep(); const out = C.turnPiece(r, i.id); if (out.why) { view.noTurn(i.id); cue('no'); return say(C.reason(near(), r, out.why, i)); }
    say(null); commit(r, out.room, i.id, i.id); view.turn(i.id, light(item()).gain); cue('turn', item()); draw(); warm();
  }
  function lock() { const i = item(); if (!i || hand || busy || locked() || !C.movable(i)) return; if (trying) keep(); i.locked = !i.locked; cue('lock', i.locked); say(null); mark(); draw(); }
  function keep() { if (!trying) return; trying = null; const ds = diffs(); if (ds[0].textContent && !still) { leaving = true; Promise.allSettled(ds.map((d) => d.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 220, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' }).finished)).then(() => { leaving = false; draw(); }); } mark(); draw(); }
  // Show `next` where the selected piece was. The model is in before anything changes, so a file that fails changes nothing.
  async function change(r, from, next, out, step, wanted = () => true) {
    busy = true; try { await view.ready(next, r); } catch (e) { console.warn(e); busy = false; say(`That one didn't load. The ${word(inRoom(r, from).type)} stays.`); return false; }
    if (!wanted()) { busy = false; draw(); return false; } // the visitor let go of the piece or left the room while the model was on its way
    step(); if (sel === from) sel = next.id; const l = inRoom(r, next.id); view.swap(from, l, light(l)); busy = false; return true;
  }
  async function tryOne(key) {
    const i = item(), r = room(), next = offer && [offer.mine, ...offer.list].find((o) => o && (o.sku || o.id) === key); if (!i || !next || busy || hand || locked() || blocked.has(key)) return; const l = lockedOne(r, i.id); if (l) return lockedNote(l);
    if (trying && next.id === trying.old.id) return putBack();
    const out = C.swapPiece(r, i.id, next); if (out.why) { blocked.add(key); cue('no'); say(out.why.kind === 'path' ? C.reason(near(), r, out.why, next).replace('That would', 'That one would') : C.reason(near(), r, out.why, next)); return draw(); }
    if (await change(r, i.id, next, out, () => { if (sel === i.id) trying ??= { old: C.clone(i), before: C.holds(r) }; commit(r, out.room, i.id, next.id); }, () => sel === i.id)) { cue('swap', item()); say(null); draw(); warm(); }
  }
  async function putBack() { const i = item(), r = room(), t = trying; if (!t || busy) return; if (await change(r, i.id, t.old, null, () => { trying = null; commit(r, C.restore(r, t.before), i.id, t.old.id); })) { cue('swap', item()); say(null); draw(); warm(); } }
  async function step(way) {
    if (busy || hand || stuck(way)) return; ask.look(); const s = log[way](); if (!s) return; if (s === trial) trial = null; if (s.whole || s.moved) return whole(s, way); const [from, to, state] = way === 'undo' ? [s.to, s.from, s.before] : [s.from, s.to, s.after], r = C.findRoom(house, s.room).room;
    if (view.focus.room !== r.id) { busy = true; view.focusRoom(r.id); while (!view.resting()) await new Promise((ok) => setTimeout(ok, 30)); busy = false; }
    const put = () => { Object.assign(r, C.holds(C.restore(r, state))); blocked.clear(); offer = null; if (trying && to === trying.old.id) trying = null; }, mine = sel === from; say(null);
    if (from === to) { put(); view.slide(to); if (mine) mark(); } else { const next = state.items.find((i) => i.id === to); if (!await change(r, from, next, null, put)) { log[way === 'undo' ? 'redo' : 'undo'](); return draw(); } }
    cue(way); if (!mine) view.flash(to); draw(); if (sel) warm();
  }

  // One request, all of it at once. Exactly the room it was, locks and colours too. Its models are at hand: they were in the room a moment ago.
  async function whole(s, way) {
    const back = way === 'undo', state = back ? s.before : s.after, r = C.findRoom(house, s.room).room; if (view.focus.room !== r.id) { busy = true; view.focusRoom(r.id); while (!view.resting()) await new Promise((ok) => setTimeout(ok, 30)); busy = false; }
    if (s.moved) { const bad = C.check({ ...r, ...C.clone(state) }, { baseline: r })[0]; if (bad) { log[back ? 'redo' : 'undo'](); changed(null, `That can’t be ${back ? 'undone' : 'done again'} now. ${C.reason(near(), { ...r, ...state }, bad, state.items.find((i) => i.id === bad.id) || r.items[0])}`); return draw(); } } // someone else changed the room since
    const pairs = s.pairs || (s.from !== s.to ? [[s.from, s.to]] : []); busy = true; try { if (!view.prepared(r.id, state)) await view.prepare(r.id, state); } catch (e) { console.warn(e); busy = false; log[back ? 'redo' : 'undo'](); return draw(); } busy = false;
    view.drawnAs(r.id); Object.assign(r, C.clone(state)); settle(r); view.become(r.id, back ? pairs.map(([a, b]) => [b, a]) : pairs); cue(way); ask.stepped(s, way); draw();
  }
  function settle(r) { blocked.clear(); offer = null; trying = null; say(null); if (sel && !inRoom(r, sel)) { sel = null; view.mark(null); } } // the room's data changed under the bar

  // ---------- the bar, and the things that fit ----------
  const picture = async (i, r, img) => { if (!pictures.has(i.id)) pictures.set(i.id, view.portrait(i, r)); try { img.src = await pictures.get(i.id); } catch (e) { console.warn(e); } };
  function card(i, r, here) { // one node per piece, kept: a picture is asked for once and never flickers
    const key = i.sku || i.id; let li = cards.get(key);
    if (!li) { li = document.createElement('li'); li.innerHTML = `<button class="card" data-act="try" data-key="${esc(key)}" style="--c:${esc(i.color || '#b9aea4')}"><span class="pic"><img alt="" hidden></span><b></b><span class="line"><span class="size"></span>${i.sku ? `<span class="new">${esc(worth(i))}</span>` : '<span class="mine">yours</span>'}</span></button>`; cards.set(key, li); const img = li.querySelector('img'); img.loading = i.sku ? 'eager' : 'auto'; img.onload = () => { img.hidden = false; }; if (i.sku && !worth.linked(i)) img.src = `cards/${encodeURIComponent(i.sku.toLowerCase())}.jpg`; else picture(i, r, img); }
    const b = li.firstChild; b.title = i.name; { const [name, ...tint] = i.name.split(','); b.querySelector('b').innerHTML = `${esc(name)}${tint.length ? `<span class="tint">,${esc(tint.join(','))}</span>` : ''}`; }
    b.querySelector('.size').textContent = `${i.w.toFixed(2)} × ${i.d.toFixed(2)} m`; const pic = b.firstChild; let tag = pic.querySelector('i'); if (!here) tag?.remove(); else { if (!tag) pic.append(tag = document.createElement('i')); tag.textContent = trying ? 'Trying it' : 'In the room'; }
    if (here) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current'); return li;
  }
  let pasted = null; const tile = () => { if (!pasted) { pasted = document.createElement('li'); pasted.innerHTML = '<button class="card shop" data-act="paste"><span class="pic"><svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8.4 11.6a3 3 0 0 0 4.3 0l2.6-2.6a3 3 0 0 0-4.3-4.3L10 5.7M11.6 8.4a3 3 0 0 0-4.3 0L4.7 11A3 3 0 0 0 9 15.3l1-1"/></svg></span><b>Paste a shop link</b><span class="line">See if it fits here</span></button>'; } return pasted; };
  const button = (act, words, icon, more = '') => `<button class="act${icon ? '' : ' plain-act'}${act === 'keep' ? ' main' : ''}" data-act="${act}" ${more}>${icon ? svg(icon) : ''}${words}</button>`;
  function paint(r) {
    const [u, d] = $('#hist').children; u.setAttribute('aria-disabled', String(stuck('undo'))); d.setAttribute('aria-disabled', String(stuck('redo')));
    const kept = !!r && inHold(), i = r && !kept && inRoom(r, sel), on = !!i; if (!on && !kept) { sel = null; shown = null; } body.classList.toggle('trying', !!trying);
    if (trying || !leaving) { const n = trying && on ? price(i) - price(trying.old) : 0; for (const d of diffs()) d.textContent = n ? `${n > 0 ? '+' : '−'}${money(Math.abs(n))}` : ''; }
    if (!on) return; const list = $('#list'), no = $('#nofit'), move = C.movable(i) && !locked(), isLocked = move && !!lockedOne(r, i.id); $('#bar').classList.toggle('fixed', !move); $('#piece').textContent = i.name.split(',')[0]; $('#piece').title = i.name; sub();
    set($('#acts'), !move ? '' : trying ? button('keep', 'Keep it') + button('back', `Put the ${word(trying.old.type)} back`)
      : button('turn', 'Turn', 'turn', `aria-disabled="${isLocked}"`) + button('lock', i.locked ? 'Locked' : 'Lock', i.locked ? 'locked' : 'lock', `aria-pressed="${!!i.locked}"`) + `<button class="act" id="swap" data-do="slot" aria-controls="slot" aria-expanded="${dock.kind === 'fit'}">${SWAP}Swap</button>`);
    if (!move) { list.replaceChildren(); no.hidden = true; return; } if (hand && offer && shown === sel) return;
    offer ??= C.fits(r, sel, [...catalog, ...extra()]); $('#fitcard .fine').textContent = worth.fine([i, ...offer.list].filter((o) => o.sku)); const { mine, list: rest, fit, all } = offer, left = all - fit, big = (n) => (offer.cut ? `${n} more ${n === 1 ? "doesn't" : "don't"} fit this spot.` : `${n} more ${n === 1 ? 'is' : 'are'} too big for this spot.`), more = [mine, ...rest].filter(Boolean).slice(0, 11);
    $('#fits').textContent = isLocked ? 'Unlock it to move or swap it.' : 'Things that fit here'; $('#fitn').textContent = isLocked ? '' : `${fit} of ${all} ${words(i.type, all)}`; no.hidden = !left && !!more.length; no.className = more.length ? 'nofit' : 'nofit only';
    if (!more.length && !(worth.live() && !isLocked)) { list.replaceChildren(); no.textContent = i.sku ? `Only this one fits here.${left ? ' ' + big(left) : ''}` : `Nothing else in the sample catalog fits this spot. Move the ${word(i.type)} somewhere roomier and look again.`; shown = sel; return; }
    if (left) no.textContent = big(left); else if (!more.length) no.hidden = true;
    let ul = list.querySelector('.cards'); const same = !!ul; moved = same && !still ? new Map([...ul.children].map((li) => [li, li.getBoundingClientRect()])) : null; if (!ul) { ul = document.createElement('ul'); ul.className = 'cards'; list.replaceChildren(ul); }
    const at = ul.contains(document.activeElement) && document.activeElement; ul.replaceChildren(card(i, r, true), ...(worth.live() && !isLocked ? [tile()] : []), ...more.map((o) => card(o, r, false))); for (const b of ul.querySelectorAll('.card:not(.shop)')) b.setAttribute('aria-disabled', String(isLocked || blocked.has(b.dataset.key))); if (!same || shown !== sel) ul.scrollLeft = list.parentElement.scrollTop = 0; if (at) (at.isConnected ? at : ul.querySelector('.card')).focus({ preventScroll: true }); shown = sel;
  }
  // Cards that changed places slide there. Called once the slot is laid out: a card on its way would be measured where it was.
  let moved = null; function slideCards() {
    const was = moved; moved = null; if (was) for (const li of document.querySelectorAll('.cards > li')) { const a = was.get(li), b = li.getBoundingClientRect(); if (a && a.width && b.width && (a.left !== b.left || a.top !== b.top)) li.animate([{ transform: `translate(${a.left - b.left}px, ${a.top - b.top}px)` }, { transform: 'none' }], { duration: 220, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' }); }
  }

  const act = (what, b) => { if (what === 'paste') return changed('paste'); if (b?.getAttribute('aria-disabled') === 'true' && what !== 'turn' && what !== 'try') return; if (what === 'try') { if (!b.hasAttribute('aria-current')) tryOne(b.dataset.key); } else ({ turn, lock, keep, back: putBack, room: () => select(null), undo: () => step('undo'), redo: () => step('redo') })[what]?.(); };
  // ---------- a piece from a shop's link (link.js), and other people in the same house (live.js) ----------
  // `out`: the whole room with the piece in it, already passed by core.js. One step to undo, and the piece is picked. → the step, or null when its model did not load
  async function attempt(r, out, pairs, id) {
    if (busy || hand || locked() || inHold()) return null; if (trying) keep(); trial = null; const before = C.holds(r), after = C.holds(out); busy = true; try { await view.prepare(r.id, after, pairs); } catch (e) { console.warn(e); busy = false; return null; } busy = false; if (!C.sameRoom(C.holds(r), before) || view.focus.room !== r.id) return null;
    view.drawnAs(r.id); Object.assign(r, C.clone(after)); const s = { room: r.id, from: id, to: id, before, after, pairs, whole: true }; log.push(s); settle(r); view.become(r.id, pairs); cue('swap', r.items.find((i) => i.id === id)); sel = id; picks++; trial = s; view.mark(id, { colour: look.amber, gain: look.amberGain }); draw(); return s;
  }
  const engaged = (id, asking) => busy || (!!hand && hand.r.id === id) || (!!trying && view.focus.room === id) || trial?.room === id || ask.peeking() || (!asking && held?.id === id); // this room is not to be saved or changed from outside just now
  return {
    attempt, engaged, get trial() { return trial; }, settleTrial() { if (trial) { trial = null; mark(); draw(); } }, async takeBack() { if (trial && log.peek('undo') === trial) await step('undo'); },
    async undoOnly(s) { if (busy || hand || inHold() || log.peek('undo') !== s) return false; await step('undo'); return true; }, // that step, and only while it is the last one
    moved(id, f) { log.each((s) => { if (s.room === id) { s.before = f(s.before); s.after = f(s.after); s.moved = true; } }); }, resync(r) { const was = sel; settle(r); if (view.focus.room === r.id) { if (sel) mark(); changed(r.id, was && !sel ? 'Someone else took that piece away.' : ''); } }, // someone else's change came in
    shot: (i) => { if (!pictures.has(i.id)) pictures.set(i.id, view.portrait(i, C.roomsOf(house).find((r) => r.items.includes(i)))); return pictures.get(i.id); },
    get on() { return !!sel; }, get selected() { return inHold() ? null : sel; }, get busy() { return busy; }, get picks() { return picks; }, paint, slideCards, act, ask,
    // hold a room still: hold(id, all), and hold(null) lets it go. The picked piece comes back if it still stands there
    hold(id, all) { if (id) { if (hand) view.onRelease('cancel'); if (trying) keep(); trial = null; held = { id, all: !!all }; if (sel && inHold()) view.mark(null); } else { const was = inHold(); held = null; if (was && sel) { if (item()) { picks++; mark(); } else sel = null; } } }, get held() { return held?.id || null; },
    whole(s) { log.push({ ...s, whole: true }); settle(C.findRoom(house, s.room).room); return log.peek('undo'); }, drop() { trial = null; if (sel) { sel = trying = null; offer = null; view.mark(null); } },
    // the camera is leaving the room: let go of the piece first
    leave() { if (hand) view.onRelease('cancel'); trial = null; view.right(); if (!sel) return; sel = trying = null; clearTimeout(note?.timer); note = null; offer = null; view.mark(null); },
    key(e) { // true: this key was ours
      if (e.target.matches?.('textarea, input')) return false; const k = e.key.toLowerCase();
      if ((e.metaKey || e.ctrlKey) && k === 'z') { e.preventDefault(); step(e.shiftKey ? 'redo' : 'undo'); return true; } if (e.metaKey || e.ctrlKey || e.altKey) return false;
      if (k === 'escape' && hand) { view.onRelease('cancel'); return true; } if (k === 'escape' && sel && !inHold()) { select(null); return true; } if (k === 'r' && sel) { turn(); return true; } if (k === 'l' && sel) { lock(); return true; } return false;
    },
  };
}
