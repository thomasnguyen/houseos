// HouseOS over the house: the dock (where you are, the lamp, undo, the list), the rooms as chips, the slot with its one
// card, the house menu and the bar's place on a picked piece (docs/design/14-ui.md). home.js says what is in view and calls
// paint() then lay() on every change; arrange.js fills the bar and the things that fit, start.js the start card and the menu.
const C = window.Core, $ = (s, el = document) => el.querySelector(s), body = document.body;
const side = () => innerWidth > 599 && innerWidth <= 1023 && innerHeight <= 560; // a phone on its side: one row, and the slot stays at the right
export const phone = () => innerWidth <= 720 && !side(), sheet = () => innerWidth <= 1023 && !side(); // under 1024 the slot is a sheet over the dock
const roomy = () => innerWidth > 1023; // the slot is open unless it is closed
const GLIDE = 'cubic-bezier(0.16, 1, 0.3, 1)', POP = 'cubic-bezier(0.2, 0.9, 0.3, 1.18)', still = matchMedia('(prefers-reduced-motion: reduce)').matches, finger = matchMedia('(pointer: coarse)');
const ico = (d) => `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
const PICKER = ico('M6.5 8 10 4.5 13.5 8M6.5 12l3.5 3.5 3.5-3.5'), HOME = ico('M3.5 9.4 10 3.8l6.5 5.6v6.1a1 1 0 0 1-1 1h-11a1 1 0 0 1-1-1z'), TICK = ico('M4.5 10.5 8.5 14.5 15.5 6').replace('<svg', '<svg class="tick"'), NEXT = ico('M7.5 5l5 5-5 5'), ROWS = 3, SLAB = '<svg viewBox="0 0 34 16" aria-hidden="true"><path d="M17 1.2 32.6 8 17 14.8 1.4 8z"/></svg>';
const flag = (el, name, on) => { if (on) el.setAttribute(name, 'true'); else el.removeAttribute(name); }, words = (el, t) => { if (el.textContent !== t) el.textContent = t; };

// New words for a part of the page, only when they changed. The keyboard's place is kept: focus goes to the button that does the same thing.
export function set(el, html) {
  if (el._html === html) return false; const f = el.contains(document.activeElement) ? document.activeElement : null, like = f && [...f.attributes].find((a) => a.name.startsWith('data-'));
  el._html = html; el.innerHTML = html; if (f) ((like && $(`[${like.name}="${CSS.escape(like.value)}"]`, el)) || $('button', el))?.focus({ preventScroll: true }); return true;
}
// a number that changes: the old one slides up and out, the new one in
export function roll(el, text) {
  const old = el.dataset.v; if (old === text) return; el.dataset.v = text; el.innerHTML = `<span>${text}</span>`; if (!old || still) return;
  el.insertAdjacentHTML('beforeend', `<span class="out" aria-hidden="true">${old}</span>`); const [now, was] = el.children, how = { duration: 220, easing: GLIDE };
  now.animate([{ transform: 'translateY(100%)' }, { transform: 'none' }], how); was.animate([{ transform: 'none' }, { transform: 'translateY(-100%)' }], how).finished.finally(() => was.remove());
}

// draw() is home.js drawing everything again, quiet() its one line over the chips, lamp() what the lamp has to say to the slot and the bar (lamp.js)
export function createDock({ start, view, draw, quiet, lamp, link, worth, money, esc, count, area, listed, tally }) {
  const el = Object.fromEntries(['mark', 'on', 'bar', 'bubble', 'bottom', 'slot', 'said', 'chips', 'dock', 'stack', 'path', 'menu', 'floors', 'tally'].map((k) => [k, $('#' + k)])), cards = [...el.slot.children];
  const fresh = (r) => r.items.filter((i) => i.sku || worth.typed(i)), sum = (rs) => rs.reduce((s, r) => s + C.spend(r), 0), m2 = (rs) => rs.reduce((s, r) => s + area(r), 0).toFixed(0);
  document.title = C.NAME; el.dock.setAttribute('aria-label', C.NAME + ' dock'); el.mark.setAttribute('aria-label', C.NAME + ': the whole house'); $('b', el.mark).innerHTML = esc(C.NAME).replace(/OS$/, '<i>OS</i>');

  // ---------- where you are: the floor stack and the path ----------
  const top = (house) => house.floors.map((f, k) => ({ f, k })).reverse(); let stackOf = '', stackHouse = null;
  function stack(w) {
    const n = w.house.floors.length, whole = phone() || finger.matches, many = n > ROWS, key = `${w.away}|${whole}`; // to a finger a slab is too thin: the stack is one button, to the whole house or, when there are more floors than rows of chips, to the list of floors
    if (key !== stackOf || w.house !== stackHouse) {
      stackOf = key; stackHouse = w.house; el.stack.style.setProperty('--step', w.away || n < 4 ? '' : `${Math.min(whole ? 8.7 : 12, (whole ? 26 : 36) / (n - 1)).toFixed(1)}px`);
      const slabs = w.away ? `<span class="slab ghost">${SLAB}</span>`.repeat(2) : top(w.house).map(({ f, k }) => (whole ? `<span class="slab" data-k="${k}">${SLAB}</span>` : `<button class="slab" data-k="${k}" data-floor="${k}" title="${esc(f.name)}" aria-label="${esc(f.name)}, ${count(f.rooms.length, 'room')}">${SLAB}</button>`)).join('');
      el.stack.innerHTML = whole && !w.away ? `<button class="stack" ${many ? 'id="which-floor" data-do="floors" aria-label="Floors" title="Floors" aria-haspopup="menu" aria-expanded="false" aria-controls="floors"' : 'data-level="house" aria-label="Whole house"'}>${slabs}</button>` : slabs; el.dock.classList.toggle('many', many);
      if (many) el.floors.innerHTML = [{ k: null, name: 'Whole house', line: count(n, 'floor') }, ...top(w.house).map(({ f, k }) => ({ k, name: f.name, line: count(f.rooms.length, 'room') }))].map((o) => `<button role="menuitemradio" tabindex="-1" ${o.k == null ? 'data-level="house"' : `data-floor="${o.k}"`}>${TICK}<span><b title="${esc(o.name)}">${esc(o.name)}</b><small>${o.line}</small></span></button>`).join('');
    }
    if (many) for (const b of el.floors.children) b.setAttribute('aria-checked', String(b.dataset.floor === (w.k == null ? undefined : String(w.k))));
    const one = whole && !w.away ? el.stack.firstChild : el.stack; if (one !== el.stack) one.disabled = !many && w.level === 'house'; one.classList.toggle('all', !w.away && w.level === 'house');
    for (const s of el.stack.querySelectorAll('[data-k]')) { const lit = Number(s.dataset.k) === w.k && w.k != null; s.classList.toggle('lit', lit); if (s.dataset.floor) flag(s, 'aria-current', lit); }
  }
  let pathWide = 0;
  function path(w) {
    const { house, level, floor, k, room, piece, rooms } = w, sep = '<span class="sep" aria-hidden="true">›</span>', t = (s) => `<span class="t">${esc(s)}</span>`, here = (s, more = '') => `<li><span class="here" aria-current="page">${t(s)}</span>${more}</li>`;
    let html;
    if (start.mode === 'step') html = `<ol><li><span class="lnk"><button class="to" data-start="${start.key}" title="Back to ${esc(start.name())}">${t(start.short())}</button></span>${sep}</li>${here('Your house')}</ol>`;
    else if (w.away) html = `<ol>${here(start.making, `${start.staged ? '<span class="tagged">Sample</span>' : ''}<span class="meta live" id="caption" role="status">${esc(start.caption)}</span>`)}</ol>`;
    else {
      const which = `<button class="which" id="which" data-do="which" aria-label="Which house" title="Which house" aria-haspopup="menu" aria-expanded="${!el.menu.hidden}" aria-controls="menu">${PICKER}</button>`;
      const steps = [[start.short(), 'data-level="house"', start.name()]]; if (floor) steps.push([floor.name, `data-floor="${k}"`]); if (room) steps.push([room.name, 'data-act="room"']); if (piece) steps.push([piece.name.split(',')[0], '', piece.name]);
      const [last, , full] = steps.pop(), meta = piece ? '' : room ? `${area(room).toFixed(1)} m² · ${tally(room)}` : floor ? `${count(floor.rooms.length, 'room')} · ${m2(floor.rooms)} m²` : `${count(house.floors.length, 'floor')} · ${count(rooms.length, 'room')} · ${m2(rooms)} m²`;
      html = `<ol>${steps.map(([s, does, long], n) => `<li${n === 1 ? ` class="fl${piece ? ' mid' : ''}"` : ''}><span class="lnk${n ? '' : ' first'}"><button class="to" ${does} title="${n ? 'Back to ' + esc(s) : 'The whole house: ' + esc(long)}">${n ? '' : HOME}${t(s)}</button>${n ? '' : which}</span>${sep}</li>`).join('')}`
        + `<li><span class="here${steps.length ? '' : ' lnk first'}" aria-current="page"${full ? ` title="${esc(full)}"` : ''}>${t(last)}${steps.length ? '' : which}</span>${meta ? `<span class="meta" id="meta">${meta}</span>` : ''}</li></ol>`;
    }
    const wide = innerWidth, was = pathWide; pathWide = wide; if (!set(el.path, html) && wide === was) return;
    // To make room the house folds to its glyph, the numbers go, then the floor (its name is beside its chips). The last step is cut only when all that is not enough.
    const cl = el.path.classList, ol = el.path.firstChild, last = ol.lastElementChild.querySelector('.t'), cut = () => ol.scrollWidth > ol.clientWidth + 1 || last.scrollWidth > last.clientWidth + 1, deep = !w.away && level !== 'house';
    cl.toggle('fold', deep && (!!piece || sheet())); cl.remove('nometa', 'nofloor'); if (deep) for (const c of ['fold', 'nometa', 'nofloor']) if (!cl.contains(c) && (c !== 'nofloor' || room) && cut()) cl.add(c);
  }

  // ---------- the rooms: a row a floor, one chip a room. The nodes are kept, so what changes eases ----------
  let chipsOf = null, chipsAs = '', lit = '';
  function chips(w) {
    const { house, k, room, level } = w, show = C.rowsShown(house.floors.length, k, ROWS);
    if (chipsOf !== house || chipsAs !== start.at) {
      chipsOf = house; chipsAs = start.at; lit = '';
      el.chips.innerHTML = top(house).map(({ f, k }) => `<div class="row" data-k="${k}"><button class="fname" data-floor="${k}" title="${esc(f.name)}"><span>${esc(f.name)}</span></button><div class="run">${f.rooms.map((r) => `<button class="chip" data-room="${esc(r.id)}" style="--c:${esc(w.dot(r))}"><i class="dot"></i><span class="t">${esc(r.name)}</span></button>`).join('')}</div></div>`).join('');
    }
    el.chips.classList.toggle('whole', level === 'house');
    for (const row of el.chips.children) {
      const n = Number(row.dataset.k), mine = k === n; row.hidden = !show.includes(n); row.classList.toggle('cur', k == null || mine); flag(row.firstChild, 'aria-current', mine && !room);
      house.floors[n].rooms.forEach((r, j) => { flag(row.lastChild.children[j], 'aria-current', r === room); });
    }
  }
  function centre(w) { // a row too long for the window scrolls sideways, with the lit chip in the middle
    const rows = [...el.chips.children].filter((r) => !r.hidden), long = rows.map((r) => r.lastChild.scrollWidth > r.lastChild.clientWidth + 1 || (r.classList.contains('long') && [...r.lastChild.children].reduce((s, c) => s + c.offsetWidth + 6, 0) > r.lastChild.clientWidth)); rows.forEach((r, n) => r.classList.toggle('long', long[n]));
    const at = (w.room?.id || '') + innerWidth; if (at === lit) return; const first = !lit; lit = at; const c = $('.chip[aria-current]', el.chips); if (c) middle(c, first || still ? 'instant' : 'smooth');
  }
  const middle = (c, behavior) => { const run = c.parentElement; run.scrollTo({ left: Math.max(0, c.offsetLeft - run.offsetLeft - (run.clientWidth - c.offsetWidth) / 2), behavior }); };
  // A long row also answers a wheel and a drag with the mouse, and brings the chip the keyboard is on into view.
  const longRun = (e) => e.target.closest?.('.long .run'); let pull = null, pulled = false;
  el.chips.addEventListener('wheel', (e) => { const run = longRun(e); if (!run || e.ctrlKey || Math.abs(e.deltaX) >= Math.abs(e.deltaY)) return; e.preventDefault(); run.scrollBy({ left: e.deltaY * (e.deltaMode ? 24 : 1), behavior: 'instant' }); }, { passive: false });
  el.chips.addEventListener('focusin', (e) => { const run = longRun(e), c = e.target.closest('.chip'); if (!run || !c || pull) return; const a = c.getBoundingClientRect(), b = run.getBoundingClientRect(); if (a.left < b.left + 10 || a.right > b.right - 22) middle(c, 'instant'); });
  el.chips.addEventListener('pointerdown', (e) => { pulled = false; const run = longRun(e); if (run && e.pointerType === 'mouse' && !e.button) pull = { run, x: e.clientX, from: run.scrollLeft }; });
  addEventListener('pointermove', (e) => { if (!pull) return; if (!(e.buttons & 1)) { pull = null; return; } const d = e.clientX - pull.x; if (Math.abs(d) > 4) pulled = true; if (pulled) pull.run.scrollTo({ left: pull.from - d, behavior: 'instant' }); });
  addEventListener('pointerup', () => { pull = null; });
  el.chips.addEventListener('click', (e) => { if (pulled && e.detail) { e.preventDefault(); e.stopPropagation(); } pulled = false; }, true); // the end of a drag is not a click on a chip

  // ---------- the tally: what is new in this room costs, and nowhere else a figure. It opens the slot ----------
  function sumUp(w) {
    const n = w.rooms.reduce((s, r) => s + fresh(r).length, 0), here = w.room ? C.spend(w.room) : 0, missing = !!w.room && worth.incomplete(fresh(w.room)), shown = !!here || missing, on = !!kind && kind !== 'start', verb = on ? 'Close' : 'Open'; el.tally.classList.toggle('quiet', !shown); if (shown) roll($('#roomsum'), money(here) + (missing ? ' + ?' : '')); else delete $('#roomsum').dataset.v;
    el.tally.setAttribute('aria-expanded', String(on)); el.tally.setAttribute('aria-label', shown ? `New in the ${w.room.name.toLowerCase()}: ${money(here)}${missing ? ' plus prices not included' : ', ' + worth.short(fresh(w.room)).toLowerCase()}. ${verb} what is in this room` : `${verb} the list: ${n ? count(n, 'new piece') + ', with sample prices' : 'nothing new yet'}`); { const s = $('.fig small', el.tally).lastChild, t = w.room && shown ? worth.short(fresh(w.room)) : 'Sample prices'; if (s.nodeValue !== t) s.nodeValue = t; } el.tally.title = shown ? '' : 'The list of what is new, with sample prices';
  }

  // ---------- the slot: the start step, the answer to a request, the things that fit, or what is new. Never two cards ----------
  // By itself it opens only where you are editing: in a room, where it has room of its own. Above a room and in one it remembers
  // apart what the visitor did with it.
  let wide = roomy(), group = 'up', asked = false, kind = '', was = '', key = '', leaving = null; const want = { up: false, in: wide };
  function which(w) { if (body.classList.contains('plain')) return 'plain'; if (start.mode === 'step') return 'start'; if (w.away) return ''; if (link().card) return 'link'; if (lamp().card) return 'answer'; if (!want[group]) return ''; return w.piece && C.movable(w.piece) && !w.look ? 'fit' : 'list'; }
  function decide(w) {
    if (wide !== roomy()) { wide = roomy(); want.up = false; want.in = wide; }
    group = w.level === 'room' ? 'in' : 'up'; const now = `${start.mode}|${start.at}|${w.level}|${w.k}|${w.room?.id}|${!!w.piece}`; if (key && now !== key && !roomy() && !asked) want.up = want.in = false; if (now !== key) asked = false; key = now; // under 1024, going anywhere puts the rooms back
    was = kind; kind = which(w);
  }
  function slot() { // the change of card. Returns what to play once the page has been measured
    const over = sheet(); if (kind || !was) for (const c of cards) c.hidden = c.dataset.kind !== kind; body.classList.toggle('sheet-on', over && !!kind); body.classList.toggle('strip-on', !over && !!kind);
    if (kind === was) { if (kind) el.slot.hidden = false; return; } if (leaving) { leaving.cancel(); leaving = null; } const from = (d) => (over ? `translateY(${d}px)` : `translateX(${d}px)`);
    if (kind) { el.slot.hidden = false; el.slot.classList.remove('leaving'); el.slot.style.bottom = ''; el.slot.inert = false; if (!was) el.slot.querySelectorAll('.body').forEach((b) => { b.scrollTop = 0; }); return still ? null : () => el.slot.animate(was ? [{ opacity: .4 }, { opacity: 1 }] : [{ opacity: 0, transform: from(over ? 12 : 14) }, { opacity: 1, transform: 'none' }], { duration: was ? 160 : 360, easing: GLIDE }); }
    const gone = () => { el.slot.hidden = true; el.slot.inert = false; el.slot.classList.remove('leaving'); el.slot.style.bottom = ''; for (const c of cards) c.hidden = true; }; if (still || el.slot.hidden) { gone(); return; }
    el.slot.style.bottom = over ? el.dock.offsetHeight + (phone() ? 8 : 10) + 'px' : ''; el.slot.classList.add('leaving'); el.slot.inert = true; // out of the column, so the chips are back at once
    const a = leaving = el.slot.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: from(8) }], { duration: 160, easing: GLIDE, fill: 'forwards' }); a.onfinish = () => { if (leaving !== a) return; leaving = null; gone(); a.cancel(); };
  }
  // two of the same thing are one line. data-piece holds every one of them: each click goes to the next (home.js)
  const alike = (l, by) => { const m = new Map(); for (const i of l) { const key = i[by] ?? i.id, g = m.get(key); if (g) g.ids.push(i.id); else m.set(key, { ...i, ids: [i.id] }); } return [...m.values()]; }, ids = (i) => `data-piece="${esc(i.ids.map(encodeURIComponent).join(' '))}"`;
  function news(w) {
    const { house, room, rooms, k } = w, all = rooms.flatMap(fresh), size = (i) => `${i.w.toFixed(2)} × ${i.d.toFixed(2)} m`, sel = w.piece?.id, cur = (i) => (i.ids.includes(sel) ? 'aria-current="true"' : ''); let html;
    if (room) { // what you have, then what is new, each with its price. The sum is in the dock, once
      const mine = fresh(room), here = listed(room).filter((i) => !i.sku && !worth.typed(i)), added = here.filter((i) => i.added).length, rest = all.length - mine.length, some = room.items.some(C.movable), takes = C.furnishable(room);
      words($('#new-title'), `In the ${room.name.toLowerCase()}`); words($('#new-count'), tally(room));
      html = `<div class="inroom">${here.length ? `<div class="sub"><b>${w.look ? 'Already here' : 'Yours'}</b><span>${[here.length > added ? count(here.length - added, 'piece') : '', added ? `${added} added` : ''].filter(Boolean).join(' · ')}</span></div><div class="yours">${alike(here, 'name').map((i) => `<button ${ids(i)} ${cur(i)} title="${esc(i.name)}, ${size(i)}${i.ids.length > 1 ? '. Each click goes to the next one' : ''}">${esc(i.name)}${i.ids.length > 1 ? `<small>× ${i.ids.length}</small>` : ''}</button>`).join('')}</div>` : ''}`
        + (mine.length ? `<div class="sub"><b>New</b><span>${count(mine.length, 'piece')}</span></div><ul class="pieces">${alike(mine, 'sku').map((i) => `<li><button ${ids(i)} ${cur(i)}${i.ids.length > 1 ? ' title="Each click goes to the next one"' : ''}><span class="thumb">${worth.pic(i)}${i.ids.length > 1 ? `<i>${i.ids.length}</i>` : ''}</span><span class="n"><b>${esc(i.name)}</b><small>${i.ids.length > 1 ? `${i.ids.length} × ${worth(i)}` : `${size(i)} · ${worth(i)}`}</small></span></button></li>`).join('')}</ul><p class="fine">${worth.fine(mine)}</p>`
          : `<p class="empty${here.length ? ' ruled' : ''}">Nothing new here yet.${w.look ? '' : some ? ` Pick a piece and swap it${takes ? ', or tap Ask to change the room' : ''}.` : takes ? ' There is no piece here to swap. Tap Ask and say what you would like in this room.' : ''}</p>`)
        + (rest ? `<button class="wholelist" data-level="house" data-list><span>${count(rest, 'more new piece')} in other rooms</span>${NEXT}</button>` : '') + '</div>';
    } else {
      const fl = top(house).map(({ f, k }) => ({ f, k, rs: f.rooms.filter((r) => fresh(r).length) })).filter((o) => o.rs.length); words($('#new-title'), 'New pieces'); words($('#new-count'), all.length ? `${all.length} in ${count(fl.reduce((s, o) => s + o.rs.length, 0), 'room')}` : '');
      html = fl.map((o) => `<div class="fl${k == null || k === o.k ? '' : ' far'}"><button class="flname" data-floor="${o.k}">${esc(o.f.name)}</button><ul class="byroom">${o.rs.map((r) => `<li><button data-room="${esc(r.id)}" style="--c:${esc(w.dot(r))}"><i class="dot"></i><b>${esc(r.name)}</b><small>${fresh(r).length} new</small><span class="new">${money(C.spend(r))}${worth.incomplete(fresh(r)) ? ' + ?' : ''}</span></button></li>`).join('')}</ul></div>`).join('')
        || `<p class="empty">Nothing new yet.${w.look ? '' : ` ${rooms.some((r) => r.items.some(C.movable)) ? 'Go into a room, pick a piece and swap it, or ask for a change.' : 'There is no piece in this house to swap. Go into a room and ask for what you would like there.'} What it brings is listed here with its price.`}</p>`;
    }
    $('#new-foot').hidden = !all.length || !!room; words($('#new-foot b'), money(sum(rooms)) + (worth.incomplete(all) ? ' + ?' : '')); words($('#new-foot small'), worth.fine(all)); const box = $('#news'), at = room ? room.id : 'house'; if (set(box, html) && box._at !== at) box.scrollTop = 0; box._at = at;
  }

  // ---------- what the camera keeps free ----------
  // B: from the top of the chips, or of an open sheet, to the foot of the window. The lamp's line lies over the chips and changes nothing. It is
  // held through the start step and the build, so the camera moves only when the slot opens or closes or the window changes.
  let B = 164, low = 164, rows = 2, sized = ''; const strip = () => !!kind && !sheet(), edge = () => (kind && sheet() ? el.slot : el.chips).getBoundingClientRect().top; // low: B with no sheet, when there were this many rows
  const rowsOf = (h) => (innerHeight <= 560 ? 1 : Math.min(ROWS, h.floors.length));
  function measure(w) {
    const over = sheet() && kind, now = `${innerWidth}|${innerHeight}|${over}|${start.at}|${link().stage}`; if (((w.away || over) && sized && (w.away || now === sized)) || lamp().lifted) return; // lifted: a phone's keyboard is up, and everything rides over it
    sized = now; const b = Math.round(innerHeight - edge()); if (!over) { low = b; rows = rowsOf(w.house); } if (b !== B) { B = b; $('#os').style.setProperty('--B', b + 'px'); }
  }
  // A house that is being built is framed at once as it will stand: its own rows of chips below it, and the card beside it if that is open. One move, not two.
  const inset = () => { const h = start.coming, card = h ? want.up && roomy() : strip(), b = h ? low + (rowsOf(h) - rows) * (phone() ? 44 : 40) : B; return phone() ? { left: 0, right: 0, top: 50, bottom: b + 6 } : { left: 24, right: card ? (innerWidth <= 1100 ? 320 : 332) : 24, top: 46, bottom: b + 10 }; };

  // ---------- the bar rides the piece: only in frames the house draws, and once when its words or the slot change ----------
  let size = null, id = null, spot = '';
  function fit(of, pick) { // of: the piece's id, or null to let go. pick: a number that is new each time a piece is picked
    if (of !== undefined) { id = of && !start.mode && !link().card ? of : null; el.on.hidden = !id; if (!id) { size = null; spot = ''; el.bar._pick = 0; return; } }
    if (!id) return; const w = el.bar.offsetWidth, h = el.bar.offsetHeight;
    size = { w, h, left: 8, right: strip() ? innerWidth - 16 - el.slot.offsetWidth - 10 : innerWidth - 8, top: 52, bottom: Math.min(edge(), lamp().top, link().top) - 10, said: el.bubble.offsetWidth }; spot = ''; place();
    if (pick && el.bar._pick !== pick) { el.bar._pick = pick; if (!still) el.bar.animate([{ opacity: 0, scale: .92 }, { opacity: 1, scale: 1 }], { duration: 360, easing: POP }); }
  }
  function place() {
    if (!size || !id) return; const v = view(), i = v && item(v); if (!i) return; let at, ys;
    try { at = v.whereIs(id, 1); const R = Math.hypot(i.w, i.d) / 2; ys = []; for (let a = 0; a < 8; a++) for (const up of [0, 1]) ys.push(v.whereIs(id, up, Math.cos(a * Math.PI / 4) * R, Math.sin(a * Math.PI / 4) * R)[1]); } catch { return; }
    const p = C.barSpot({ x: at[0], y: at[1], y0: Math.min(...ys), y1: Math.max(...ys), ...size }), x = Math.round(p.x), y = Math.round(p.y), tip = Math.round(p.tip), now = `${x},${y},${tip},${p.under}`; if (now === spot) return; spot = now;
    el.bar.style.transform = `translate(${x}px, ${y}px)`; el.bar.style.setProperty('--tip', tip + 'px'); el.bar.classList.toggle('under', p.under); // the bubble keeps inside the window too
    if (size.said) el.bar.style.setProperty('--bx', Math.round(Math.max(8 + size.said / 2, Math.min(innerWidth - 8 - size.said / 2, x + size.w / 2)) - x) + 'px');
  }
  const item = (v) => { const r = C.findRoom(v.house, v.focus.room)?.room; return r && [...r.items, ...(r.fittings || [])].find((i) => i.id === id); };

  // ---------- the menus: which house, and, where the stack is one button, which floor ----------
  const menus = [[el.menu, '#which'], [el.floors, '#which-floor']], shown = () => menus.find(([m]) => !m.hidden);
  function menu(on, back, which = 0) { // back: the focus returns to what opened it
    const now = shown(); if (now) { const [m, by] = now, had = m.contains(document.activeElement), b = $(by); m.hidden = true; b?.setAttribute('aria-expanded', 'false'); if (back || had) b?.focus({ preventScroll: true }); }
    if (on) {
      const [m, by] = menus[which], b = $(by); m.hidden = false; b.setAttribute('aria-expanded', 'true');
      if (!phone()) { const d = el.dock.getBoundingClientRect(), r = b.getBoundingClientRect().right - (which ? 46 : 190); m.style.left = Math.max(8, Math.min(innerWidth - 324, r)) - d.left - 1 + 'px'; } else m.style.left = '';
      ($('[aria-checked="true"]', m) || $('button', m)).focus({ preventScroll: true });
    }
    if (on || now) quiet();
  }
  document.addEventListener('click', (e) => { if (shown() && !e.target.closest('#which, #which-floor')) menu(false); });
  for (const [m] of menus) m.addEventListener('keydown', (e) => { const l = [...m.querySelectorAll('button:not([hidden])')], n = l.indexOf(document.activeElement); if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); l[(n + (e.key === 'ArrowDown' ? 1 : l.length - 1)) % l.length].focus(); } else if (e.key === 'Tab') { e.preventDefault(); menu(false, true); } });
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && shown()) { e.preventDefault(); e.stopImmediatePropagation(); menu(false, true); } }, true);

  return {
    fit, place, inset, menu, get kind() { return kind; }, get sheetOpen() { return sheet() && !!kind && kind !== 'start'; }, get menuOpen() { return !!shown(); }, quiet: () => menu(false), press(b) { const which = b.id === 'which' ? 0 : 1; menu(menus[which][0].hidden, false, which); },
    toggle(on = !kind) { if (start.mode) return; if (kind === 'answer') lamp().dismiss(); if (kind === 'link') link().close(true); want[group] = on; draw(); }, list() { want.up = asked = true; }, // list(): the whole list is asked for, on the way up to the house
    paint(w) { decide(w); if (w.away) menu(false); stack(w); path(w); chips(w); sumUp(w); if (kind === 'list') news(w); }, // words only
    lay(w) { const play = slot(); centre(w); measure(w); play?.(); }, // then sizes
    plain() { kind = 'plain'; for (const c of cards) c.hidden = c.dataset.kind !== kind; el.slot.hidden = false; body.classList.add('plain', 'ready'); const name = document.createElement('span'); name.className = 'mark'; name.innerHTML = el.mark.innerHTML; el.mark.replaceWith(name); }, // and there the name is only a name: there is no house to go to
    say(text) { el.said.hidden = !text; words(el.said.firstChild, text); }, // the one quiet line over the chips
    arrive() { body.classList.add('ready'); if (!still) for (const x of [el.dock, el.slot, el.said, ...el.chips.querySelectorAll('.fname, .chip')]) x.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 360, easing: GLIDE }); },
  };
}
