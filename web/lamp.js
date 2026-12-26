// The lamp: a pendant lamp over the word Ask, in the middle of the dock (docs/design/07-ask.md). Press it, say what you want, and the room changes
// where it stands: the wait, each change with its reason, the answer, before and after, and one undo for all of it.
// core.js decides what may land, house.js plays it, arrange.js keeps it as one step. Nothing in here runs while nothing is asked.
import { set, sheet } from './dock.js';
import { can as hears, listen } from './voice.js';
const C = window.Core, $ = (s, el = document) => el.querySelector(s), body = document.body, still = matchMedia('(prefers-reduced-motion: reduce)').matches, finger = matchMedia('(pointer: coarse)');
const ico = (d, w = 1.7) => `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
const HOME = ico('M3.5 9.4 10 3.8l6.5 5.6v6.1a1 1 0 0 1-1 1h-11a1 1 0 0 1-1-1z'), TURN = ico('M15.5 9.5a5.5 5.5 0 1 1-1.9-4.2M15.5 3v3.4h-3.4'), MOVE = ico('M10 3v14M3 10h14M10 3 7.5 5.5M10 3l2.5 2.5M10 17l-2.5-2.5M10 17l2.5-2.5M3 10l2.5-2.5M3 10l2.5 2.5M17 10l-2.5-2.5M17 10l-2.5 2.5', 1.5), OUT = ico('M5 10h10', 1.7);
const tick = (ms) => new Promise((ok) => setTimeout(ok, ms)), low = (r) => r.name.toLowerCase(), NUM = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine'];
const LIMIT = 75, FLOORS = { oak: '#b98a5a', walnut: '#6d4a33', ash: '#cbb392', concrete: '#8f8f8d', carpet: '#a89c8d', tile: '#c9c5bd' }; // LIMIT, in seconds: what server.js allows itself (ASK_MS), and what the line says
const TRIES = { // with an AI on the server. Without one the examples are planTries() in core.js, each tried in that room first
  house: ['Cosier for movie nights, under $1,500', 'Swap the sofa for something smaller', 'Calmer colours in the main bedroom'], living: ['Cosier for movie nights, under $1,500', 'Swap the sofa for something smaller', 'More light for reading'], room: ['Make this room cosier, under $1,500', 'Swap one piece for something smaller', 'More light for reading'], piece: (n) => [`Swap the ${n} for something smaller`, `Something warmer than this ${n}`, `Turn the ${n} to face the window`] };
const AGAIN = 'Nothing has changed. Send it again, or let the built-in planner try.', FAILS = { // each says what happened, and no more than is known
  timeout: ['That took too long.', `The AI did not answer in time. ${AGAIN}`], // fail() puts the seconds in when the whole time went by
  offline: ['The AI can’t be reached right now.', `The server got no answer from it. ${AGAIN}`],
  network: ['The server can’t be reached.', 'Check the internet connection and try again. Nothing has changed.'],
  key: ['The AI didn’t accept the server’s key.', 'That is for whoever runs this page to put right. Nothing has changed, and the built-in planner still works.'],
  busy: ['The AI is busy.', 'Try again in a moment. Nothing has changed.'],
  ai_error: ['The AI had a problem.', AGAIN], server: ['The server had a problem.', AGAIN],
  bad_answer: ['The AI’s answer could not be used.', AGAIN], unread: ['The answer could not be read.', AGAIN],
  bad_request: ['That could not be sent.', 'Nothing has changed.'],
  load: ['A new piece did not load.', 'Check the connection and send it again. Nothing has changed.'],
  said: ['', 'Nothing has changed.'], // the server's own sentence goes first
}, CODES = ['timeout', 'offline', 'key', 'busy', 'ai_error', 'server', 'bad_answer', 'bad_request']; // CODES: what server.js can say went wrong

// a pendant lamp, on, and its light falls on the word. A picture: it moves only by CSS, and only while it works
function mark() {
  return `<svg class="pendant" viewBox="0 0 72 72" aria-hidden="true"><defs>
    <linearGradient id="pd-beam" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffd596" stop-opacity=".62"/><stop offset=".5" stop-color="#ffb866" stop-opacity=".24"/><stop offset="1" stop-color="#ffb866" stop-opacity="0"/></linearGradient>
    <radialGradient id="pd-halo"><stop offset="0" stop-color="#ffd596" stop-opacity=".6"/><stop offset="1" stop-color="#ffc070" stop-opacity="0"/></radialGradient>
    <linearGradient id="pd-shade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#c98f52"/><stop offset=".55" stop-color="#f6cf94"/><stop offset="1" stop-color="#fff0cf"/></linearGradient>
    <linearGradient id="pd-moon" x1="12%" y1="8%" x2="62%" y2="66%"><stop offset="0" stop-color="#8fb0ff" stop-opacity=".7"/><stop offset=".45" stop-color="#8fb0ff" stop-opacity=".08"/><stop offset="1" stop-color="#8fb0ff" stop-opacity="0"/></linearGradient>
    <clipPath id="pd-clip"><circle cx="36" cy="36" r="39.6"/></clipPath><filter id="pd-soft" color-interpolation-filters="sRGB"><feGaussianBlur stdDeviation="1.4"/></filter></defs>
    <circle cx="36" cy="36" r="39.5" fill="none" stroke="url(#pd-moon)" stroke-width="1.1"/>
    <g clip-path="url(#pd-clip)"><path class="beam" d="M27.5 22h17L70 78H2z" fill="url(#pd-beam)" filter="url(#pd-soft)"/><circle class="halo" cx="36" cy="24" r="17" fill="url(#pd-halo)"/>
      <path d="M36-4.5V11" stroke="#f4ead9" stroke-opacity=".55" stroke-width="1.4"/><path class="shade" d="M34.2 10.2h3.6v2.6h-3.6zM25.5 22.6a10.5 11 0 0 1 21 0z" fill="url(#pd-shade)"/>
      <ellipse class="bulb" cx="36" cy="22.8" rx="7.2" ry="2.3" fill="#fffaf0"/></g>
  </svg><b class="word" aria-hidden="true">Ask</b><svg class="ring" viewBox="0 0 88 88" aria-hidden="true"><circle class="rest" cx="44" cy="44" r="42"/><circle id="clock" cx="44" cy="44" r="42" pathLength="75" stroke-dasharray="0 75"/></svg>`;
}

// the word on a helper's tag (hands.js)
const WORD = (t) => (t === 'tv' ? 'TV' : t === 'nightstand' ? 'Side table' : t[0].toUpperCase() + t.slice(1));

// draw(calm): home.js draws the page. at(): what is in view. view(), hands(): the house in view, and arrange.js for it
export function createLamp({ cue = () => {}, hush = () => {}, start, dock, at, draw, view, hands, catalog, worth, live, money, esc, count, other = () => {} }) {
  const orb = $('#orb'), dockEl = $('#dock'), line = $('#lampline'), say = $('#say'), go = $('#go'), stopEl = $('#stop'), run = $('#lrun'), onward = $('#lmore'), scope = $('#scope'), alt = $('#lalt'), box = $('#lbox'), sec = $('#lsec'), card = $('#anscard'), bodyEl = $('#ans-body'); orb.innerHTML = mark(); const ring = $('#clock');
  let state = 'rest', scoped = '', chosen = null, picking = false, told = '', kept = null, req = null, waiting = null, answer = null, lit = null, kb = 0, crew = null;
  // The changes are set down by helpers out of the lamp (hands.js). Fetched when someone turns to the lamp, so the first picture never waits for it; with less motion, never. Without it the changes land one at a time
  let crewed = null; const team = () => (still ? null : crewed ??= import('./hands.js').then((m) => { crew = m.createHands({ orb, within: $('#os'), floor: () => line.getBoundingClientRect().top || innerHeight }); }).catch((e) => { console.warn(e); crewed = null; }));
  // state: rest | ask | working | ready | landing | answered | fail. chosen: a room picked instead of the one a request goes to when it names none. picking: those rooms are on the line. told: what the line says until the words change.
  // kept: the room a stopped or failed request was for, while its words are the same. req: the request that is out or landing. waiting: one whose answer is in and not seen yet
  const the = (r) => `the ${low(r)}`, piece = (r, id) => (id && r.items.find((i) => i.id === id && C.movable(i))) || null;

  // ---------- what the words will act on, and the one thing to say about it before they are sent ----------
  function aim() {
    const w = at(), text = say.value.trim(), here = w.room, can = here && C.furnishable(here); if (kept && (kept.text !== text || kept.house !== w.house)) kept = null; if (kept) return { w, text, room: kept.room, note: '', ask: false, piece: piece(kept.room, kept.selected) };
    const m = text ? C.mentions(w.house, text, here) : { can: [], skip: [] }, gone = text && !m.can.length && !m.skip.length ? C.absentRoom(w.house, text) : null, it = w.piece && C.movable(w.piece) ? w.piece : null; let room = null, note = '', ask = false, guess = false;
    if (m.can.length) { room = m.can[0]; if (m.can.length > 1) note = `One room at a time for now. This will change ${the(room)}; ask again for ${the(m.can[1])}.`; else if (m.skip.length) note = `Makeovers skip ${the(m.skip[0])}, so only ${the(room)} will change.`; else if (here && room !== here) note = `This will change ${the(room)}, not the room you are in.`; }
    else if (m.skip.length) note = m.skip[0] === here ? `Makeovers skip ${the(here)}. Name another room, or pick a piece here and swap it.` : `Makeovers skip ${the(m.skip[0])}. You can still pick a piece there and swap it.`;
    else if (gone) note = `This house has no ${gone}.`;
    else if (can && !picking && (!chosen || chosen === here)) room = here;
    else { // nobody has to say which: the room in view, or else the living room, or else the largest. The line says where it goes, and its name, or "Another room", opens the others
      guess = true; room = chosen || (can && here) || C.defaultRoom(w.house, here ? null : w.floor); if (!room) note = 'There is no room here that a makeover can change.'; else if (picking) { ask = true; note = 'Which room? One at a time for now.'; } else if (here) note = can ? `This will change ${the(room)}, not the room you are in.` : `Makeovers skip ${the(here)}, so this goes to ${the(room)}.`;
    }
    if (room && room === here && it && text && !note) note = `“This” and “it” mean the ${C.inWords(it.name)}.`;
    if (room && text && !note) { const n = room.items.filter((i) => i.locked && C.movable({ ...i, locked: false })).length; if (n) note = n === 1 ? 'The locked piece stays where it is.' : `The ${n} locked pieces stay where they are.`; }
    return { w, text, room, note, ask, named: m.can.length > 0, guess: guess && !!room, piece: room && room === here ? it : null };
  }
  const about = () => (req || waiting ? { w: at(), text: (req || waiting).text, room: (req || waiting).room, piece: piece((req || waiting).room, (req || waiting).selected) } : answer && state === 'answered' ? { w: at(), text: '', room: answer.room, piece: null } : aim());

  // ---------- the line ----------
  function render() {
    if (state === 'rest') return; const a = about(), r = a.room, w = a.w; const html = r ? `<i class="dot"></i><span class="t">${esc(a.piece ? a.piece.name.split(',')[0] : a.guess && !chosen ? `In ${the(r)}` : r.name)}${a.piece ? `<span class="of"> · ${esc(r.name)}</span>` : ''}</span>` : w.room ? `<span class="t">${esc(w.room.name)}</span>` : `${HOME}<span class="t">${esc(w.floor ? w.floor.name : 'Whole house')}</span>`;
    if (html !== scoped) { const first = !scoped; scoped = html; scope.classList.toggle('none', !r); scope.innerHTML = html; if (r) scope.style.setProperty('--c', w.dot(r)); scope.classList.remove('pop'); if (!first && !still) { void scope.offsetWidth; scope.classList.add('pop'); } }
    scope.disabled = !['ask', 'fail'].includes(state) || !!hear || !r || a.named || a.ask || w.rooms.filter(C.furnishable).length < 2; scope.title = scope.disabled ? '' : 'Change another room'; if (state !== 'ask' && state !== 'fail') return tall();
    const long = a.piece ? `Ask for a change to the ${C.inWords(a.piece.name)}` : r ? `Ask for a change in ${the(r)}` : 'Ask for a change in a room'; say.placeholder = long.length > 44 ? 'Ask for a change' : long; go.setAttribute('aria-disabled', String(!a.text || !r)); if (state === 'fail') return tall(); const other = a.guess && (a.text || a.note) && !a.ask ? '<button class="eg" data-lamp="rooms">Another room</button>' : ''; if (told) { set(run, told + (hear ? '' : other)); return tall(); }
    const eg = a.text || a.note || !known ? [] : !known.ai ? tries(r, a.piece) : a.piece ? TRIES.piece(C.inWords(a.piece.name)) : a.guess ? (start.dressed && /living/i.test(r.name) ? TRIES.house : start.tries(r)) : r ? (/living/i.test(r.name) ? TRIES.living : TRIES.room) : start.tries(), rooms = a.ask ? [...(w.floor ? w.floor.rooms : []), ...w.rooms.filter((r) => !w.floor || !w.floor.rooms.includes(r))].filter(C.furnishable) : [];
    const fresh = set(run, (eg.length && !known.ai && live.on ? '<span class="lnote short">AI is off here. The planner can:</span>' : '') + (a.note ? `<p class="lnote${a.ask ? ' short' : ''}" role="status">${esc(a.note).replace('Which room?', '<b>Which room?</b>')}</p>` : '') + rooms.map((r, n) => `<button class="eg rm" data-eg="${n}" data-pickroom="${esc(r.id)}" tabindex="-1" style="--c:${esc(w.dot(r))}"><i class="dot"></i>${esc(r.name)}</button>`).join('') + eg.map((t, n) => `<button class="eg" data-eg="${n}" ${n ? 'tabindex="-1"' : ''}>${esc(t)}</button>`).join('')
      + other + (a.text && !a.note ? '<span class="lkeys" aria-hidden="true"><kbd>↵</kbd>send<kbd>⇧↵</kbd>new line<kbd>esc</kbd>close</span>' : '')); line.classList.toggle('rooms', a.ask); $('#lhow').textContent = rooms.length ? 'Press Tab to go through the rooms.' : eg.length ? 'Press the up arrow for the examples.' : other ? `This goes to ${the(r)}. Press Shift and Tab to pick another room.` : ''; if (fresh) run.scrollLeft = 0; tall();
  }
  // Without an AI: requests the built-in planner carries out here. Worked out once for a room as it stands, because each is tried first
  let tried = { key: '', list: [] }; function tries(room, it) {
    if (!room) return []; const key = JSON.stringify([it?.id, room.id, room.items.map((i) => [i.id, i.x, i.z, i.rot, i.locked])]); if (key !== tried.key) tried = { key, list: C.planTries(room, catalog(), { selected: it?.id }) }; return tried.list;
  }
  // Examples and rooms that do not fit on the line: it fades where there is more, an arrow goes there, and the wheel, a drag and the arrow keys do too
  const past = () => run.scrollWidth - run.clientWidth, slides = () => past() > 2 && getComputedStyle(run).overflowX !== 'visible';
  function edge() { const can = !!$('.eg', run) && slides(), l = can && run.scrollLeft > 2, r = can && run.scrollLeft < past() - 2; run.classList.toggle('more-l', l); run.classList.toggle('more-r', r); onward.hidden = !can; onward.classList.toggle('back', can && !r); onward.setAttribute('aria-label', can && !r ? 'Back to the first' : 'Show more'); }
  const slideTo = (x) => run.scrollTo({ left: x, behavior: still ? 'auto' : 'smooth' }); run.addEventListener('scroll', edge, { passive: true }); onward.addEventListener('click', () => slideTo(onward.classList.contains('back') ? 0 : run.scrollLeft + run.clientWidth * .7));
  run.addEventListener('wheel', (e) => { if (!$('.eg', run) || !slides() || e.ctrlKey) return; e.preventDefault(); run.scrollLeft += (Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY) * (e.deltaMode ? 16 : 1); }, { passive: false });
  let drag = null; run.addEventListener('pointerdown', (e) => { drag = e.pointerType === 'mouse' && e.button === 0 && slides() ? { x: e.clientX, at: run.scrollLeft, far: false } : null; });
  addEventListener('pointermove', (e) => { if (!drag) return; if (!e.buttons) { drag = null; return; } const d = e.clientX - drag.x; if (Math.abs(d) > 5) drag.far = true; if (drag.far) run.scrollLeft = drag.at - d; });
  run.addEventListener('click', (e) => { if (drag?.far) { e.preventDefault(); e.stopPropagation(); } drag = null; }, true); // a drag that ends on an example does not choose it
  run.addEventListener('focusin', (e) => { if (e.target.matches('.eg') && slides()) run.scrollLeft = Math.max(0, e.target.offsetLeft - run.offsetLeft - 36); });
  const tall = () => { line.classList.toggle('tall', line.classList.contains('rooms') || ($('.lnote:not(.short)', run)?.textContent.length || 0) > ($('[data-lamp=rooms]', run) ? 0 : 56)); edge(); }; // at 720 and under a long sentence, or the list of rooms, takes a row of its own
  function grow() { say.style.height = '20px'; const n = Math.max(1, Math.round((say.scrollHeight - 28) / 20)); say.style.height = Math.min(3, say.value ? n : 1) * 20 + 'px'; say.style.overflowY = n > 3 ? 'auto' : 'hidden'; dock.fit(); }
  const note = (html, more = '') => { set(run, `<p class="lnote" role="status">${html}</p>${more}`); tall(); };
  // Send turns into Stop where it stands, and back: the one fades over the other while the room for it grows
  function trade(to, from) { if (still || from.hidden) return; const w = from.offsetWidth, was = from.cloneNode(true); for (const e of [was, ...was.querySelectorAll('[id]')]) e.removeAttribute('id'); was.className += ' leaving'; was.setAttribute('aria-hidden', 'true'); was.tabIndex = -1; from.hidden = true; to.hidden = false; box.append(was); const wide = to.offsetWidth; to.classList.add('growing'); to.animate([{ opacity: 0, width: w + 'px' }, { opacity: 1, width: wide + 'px' }], { duration: 160, easing: 'cubic-bezier(.16, 1, .3, 1)' }).finished.finally(() => to.classList.remove('growing')); was.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 160, easing: 'cubic-bezier(.16, 1, .3, 1)' }).finished.finally(() => was.remove()); }
  function mode(next) {
    const had = line.contains(document.activeElement); state = next; const on = next !== 'rest', talk = ['ask', 'fail', 'working'].includes(next); if (on) other(); line.hidden = !on; body.classList.toggle('lamp-on', on); dockEl.classList.toggle('lit', on); dockEl.classList.toggle('warm', !on && !!waiting); orb.setAttribute('aria-expanded', String(on)); orb.classList.toggle('working', next === 'working');
    line.classList.remove('fail', 'ready', 'rooms', 'tall'); if (next === 'fail' || next === 'ready') line.classList.add(next); box.hidden = !talk; alt.hidden = next !== 'landing' && next !== 'answered'; say.readOnly = next === 'working'; if (next === 'working') trade(stopEl, go); else if (talk) trade(go, stopEl); go.hidden = next === 'working'; stopEl.hidden = next !== 'working'; if (next !== 'ask') deaf(); $('#mic').hidden = !speaks() || next === 'working'; mic.classList.toggle('mute', mute()); mic.title = mute() ? 'Speaking is off here' : 'Speak. Your speech goes to AssemblyAI'; if (!hear) mic.setAttribute('aria-label', mute() ? 'Speaking is off here' : 'Speak instead of typing. Speech goes to AssemblyAI'); sec.hidden = next !== 'working' && next !== 'landing'; if (next !== 'ask') told = '';
    if (!on) { scoped = ''; ring.setAttribute('stroke-dasharray', '0 75'); } keys(talk); label(); dock.fit(); if (had && document.activeElement === body && on) line.focus?.({ preventScroll: true });
  }
  const name = (a) => (a.piece ? `Ask for a change to the ${C.inWords(a.piece.name)}` : a.room ? `Ask for a change in ${the(a.room)}` : 'Ask for a change');
  function label() { orb.setAttribute('aria-label', state === 'working' ? 'Ask: working. Show what was asked' : waiting ? `Ask: the ${low(waiting.room)} is ready` : name(at().house ? aim() : {})); }
  const uncover = () => { const over = dock.sheetOpen && dock.kind !== 'answer'; if (over) dock.toggle(false); return over; }; // under 1024 the list and the things that fit lie where the line opens: one sheet at a time, and the one asked for last
  function open() {
    if (state !== 'rest' || start.busy || at().look || !view() || view().held) return; uncover(); if (waiting) return ready(); { const here = at().room; if (kept && here !== kept.room && here && C.furnishable(here)) kept = null; } health(); team(); mode('ask'); cue('ask'); render(); grow(); say.focus({ preventScroll: true }); try { localStorage.setItem('showroom-asked', '1'); } catch {} draw(true);
  }
  function close(back) { if (state === 'rest' || state === 'working' || state === 'landing') return; if (state === 'answered') return dismiss(back); mode('rest'); chosen = null; picking = false; if (back) rest(); draw(true); } // the words stay for the next time
  const rest = () => { orb.classList.add('soft'); orb.focus({ preventScroll: true }); }; // the focus comes back to the lamp, and shows once the keyboard is used
  orb.addEventListener('pointerenter', () => { if (at().house) health(); team(); }); // so the examples are there when the line opens
  for (const e of ['blur', 'keydown']) orb.addEventListener(e, () => orb.classList.remove('soft'));

  // A phone's keyboard lies over the page: the line and the dock ride above it. Listened to only while there are words to write.
  const vv = window.visualViewport, lift = () => { const up = Math.round(document.documentElement.clientHeight - vv.height - vv.offsetTop), now = up > 80 ? up : 0; if (now === kb) return; kb = now; $('#os').style.setProperty('--kb', kb + 'px'); $('#os').classList.toggle('kb-up', kb > 0); dock.fit(); };
  let hearing = false; function keys(on) { if (!vv || on === hearing) return; hearing = on; for (const e of ['resize', 'scroll']) vv[on ? 'addEventListener' : 'removeEventListener'](e, lift); if (!on && kb) { kb = 0; $('#os').style.setProperty('--kb', '0px'); $('#os').classList.remove('kb-up'); } }

  // ---------- asking ----------
  let known = null, asked = null, round = 0; const health = (mine = round) => (asked ??= live.locate().then(() => (live.status.ask ? { claude: true, live: true } : live.api ? fetch('/api/health').then((r) => (r.ok ? r.json() : { claude: false })) : { claude: false })).then((h) => { const found = { ai: !!h.claude, backup: !!h.backup, live: !!h.live }; if (mine === round) { known = found; if (state === 'ask') render(); } return found; }, () => { if (mine === round) asked = null; return { ai: true, backup: false }; })); // is there an AI on the server, and a second one behind it? No answer at all: the request will say so itself
  // Send and Enter always do something: the request goes, or the line says why it does not
  const unsent = (a) => (req || waiting ? 'One request at a time.' : !a.text ? 'Type or say what to change first.' : !a.room ? a.note || 'There is no room here that a makeover can change.' : hands().busy ? 'The room is still changing. Try again in a moment.' : '');
  function refuse(why) { deaf(); const mine = told = says(`<b>Not sent.</b> ${esc(why)}`); render(); say.focus({ preventScroll: true }); setTimeout(() => { if (told === mine) { told = ''; render(); } }, 6000); }
  async function send(plan = false) {
    if (state === 'working') { if (req) { req.hint = performance.now() + 4000; clock(req); } return; } const a = aim(), r = a.room, V = view(), H = hands(), no = unsent(a); if (no) return refuse(no); deaf(); plan ||= known?.ai === false; dismiss(); kept = chosen = null; picking = false; H.hold(r.id, true);
    const me = req = { text: a.text, room: r, house: a.w.house, V, H, before: C.holds(r), selected: a.piece ? a.piece.id : null, t0: performance.now(), ctl: new AbortController(), timer: 0 }, away = V.focus.room !== r.id;
    if (!plan) {
      mode('working'); render(); grow(); clock(me); me.timer = setInterval(() => clock(me), 1000); if (finger.matches) stopEl.focus({ preventScroll: true }); else say.focus({ preventScroll: true });
      if (away) V.focusRoom(r.id); else { me.cam = stand(V); V.breathe(r.id); draw(true); } ahead(me);
      const got = await fetchAnswer(me); if (req !== me) return; clearInterval(me.timer); me.told = true; if (got.fail) { V.glow(r.id, 1, 220); await me.scout?.home(320); return req === me && fail(me, got.fail, got.why); } plan = !!got.plan; me.ans = got.ans; // the lamp goes out only when its hand is home
    } else if (away) V.focusRoom(r.id);
    if (plan) { me.by = true; me.ans = C.planAnswer(r, me.text, catalog(), me.selected); mode('landing'); render(); opening(me); draw(true); }
    if (V.focus.room !== r.id) { await me.scout?.home(520, true); if (req !== me) return; } if (V.focus.room === r.id) show(me); else { waiting = me; req = null; H.hold(r.id, false); V.glow(r.id, 1, 220); ready(); cue('ready'); }
  }
  // While it waits, one of the lamp's hands goes to the room the request is about and rests on each piece that went with it: the picked one first, then the largest (hands.js). With less motion, none
  let hand = null; const metres = (n) => n.toFixed(2);
  async function ahead(me) {
    const { room: r, V } = me; if (still) return; await team(); await hand?.home(320); if (req !== me || me.told || state !== 'working' || !crew) return; const on = r.items.filter(C.movable).sort((a, b) => (b.id === me.selected) - (a.id === me.selected) || b.w * b.d - a.w * a.d);
    me.scout = hand = crew.scout({ V, room: r, pieces: on.map((i) => ({ id: i.id, name: i.name.split(',')[0], size: `${metres(i.w)} × ${metres(i.d)} m` })), rest: { name: r.name, size: `${Math.abs(C.area(r.poly)).toFixed(1)} m²` } });
  }
  async function fetchAnswer(me) {
    const { room: r, house } = me; if (!(await health()).ai) return { plan: true }; if (req !== me) return {};
    if (known?.live) { const o = await live.ask(r, me.text, me.selected, me.ctl.signal); if (o.off) return { plan: true }; if (o.said) return { fail: 'said', why: o.said }; if (o.fail) return { fail: me.late ? 'timeout' : o.fail }; if (req !== me) return {}; me.before = C.holds(r); try { const ans = C.takeAnswer(r, o.json, [...catalog(), ...live.products()], me.text); return ans ? { ans } : { fail: 'bad_answer' }; } catch (e) { console.warn(e); return { fail: 'bad_answer' }; } } // live.ask saved the room first, and took in what others had changed
    const sent = { ...C.clone(r), items: C.clone(r.items).map(({ mine, ...i }) => i) }; delete sent.fittings; // what stands in the room now, with every move, swap and lock. The lamps on tables are ours, not the room's
    let res, raw; try {
      res = await fetch('/api/ask', { method: 'POST', headers: { 'content-type': 'application/json' }, signal: me.ctl.signal, body: JSON.stringify({ room: sent, request: me.text, selected: me.selected, budget: null, house: C.roomsOf(house).filter((o) => o !== r).map((o) => o.name).join(', ') }) }); raw = await res.text();
    } catch { return { fail: me.late ? 'timeout' : 'network' }; } // only the way to the server is in here: what the answer says cannot look like a lost connection
    let j = null; try { j = JSON.parse(raw); } catch {} if (!res.ok) { const code = j && j.code; return code === 'off' ? { plan: true } : { fail: CODES.includes(code) ? code : res.status === 504 ? 'timeout' : 'server', why: j && j.error }; } if (!j) return { fail: 'unread' };
    try { const ans = C.takeAnswer(r, j, catalog(), me.text); return ans ? { ans } : { fail: 'bad_answer' }; } catch (e) { console.warn(e); return { fail: 'bad_answer' }; }
  }
  const went = (n) => (!n ? '' : n === 1 ? 'One piece and its size went with it. ' : `${n} pieces and their sizes went with it. `); // what was sent, not what is being done
  function clock(me) { // the only thing that ticks, and only while a request is out
    const t = Math.floor((performance.now() - me.t0) / 1000), n = esc(low(me.room)), busy = me.hint > performance.now(); if (t >= LIMIT) { me.late = true; me.ctl.abort(); } sec.textContent = t ? `${Math.min(LIMIT, t)} s` : ''; ring.setAttribute('stroke-dasharray', `${Math.min(LIMIT, t)} 75`);
    note(busy ? '<b>One request at a time.</b> Press Stop first to send another.' : t < 30 ? `<b>Working on the ${n}.</b> ${went(me.before.items.length)}Most answers take under 40 seconds.` : t < 38 ? `<b>Still working on the ${n}.</b> This one is slower than most. Stop keeps the room as it is.` : `<b>Still working on the ${n}.</b> ${known?.backup ? 'A slow answer is handed to a faster backup model. ' : ''}It stops by itself at ${LIMIT} seconds.`);
  }
  function over(me) { me.V.kindle(me.room.id, true); clearInterval(me.timer); me.ctl.abort(); if (req === me) req = null; if (waiting === me) waiting = null; me.H.hold(null); } // nothing of it is left: the room can be touched again
  function stop() { const me = req; if (me && state === 'working') unasked(me); }
  function unasked(me) { me.scout?.home(320); over(me); me.V.glow(me.room.id, 1, 220); kept = me; mode('ask'); told = '<p class="lnote" role="status"><b>Stopped.</b> Nothing has changed.</p>'; render(); grow(); say.focus({ preventScroll: true }); draw(true); }
  function fail(me, code, why) {
    const [head, words] = FAILS[code], rest = code === 'timeout' && performance.now() - me.t0 > (LIMIT - 1) * 1000 ? words.replace('in time', `in ${LIMIT} seconds`) : words; over(me); me.V.glow(me.room.id, 1, 220); kept = me; mode('fail'); cue('no'); render(); grow();
    set(run, `<p class="lnote" role="alert"><span class="no">${esc(head)}</span> ${(code === 'bad_request' || code === 'said') && why ? esc(String(why).replace(/\s+/g, ' ').trim().slice(0, 160).replace(/([^.!?])$/, '$1.')) + ' ' : ''}${esc(rest)}</p><button class="btn alt" data-lamp="plan">Use the built-in planner</button>`); tall(); say.focus({ preventScroll: true }); draw(true);
  }
  function ready() { // the answer came while the visitor was somewhere else: nothing lands unseen
    const me = waiting, n = me.ans.changes.length, r = esc(low(me.room)); mode('ready'); render(); note(n ? `<b>The ${r} is ready.</b> ${n === 1 ? 'One change is' : `${NUM[n] || n} changes are`} waiting for you there.` : `<b>Nothing changed in the ${r}.</b> The answer says why.`, '<button class="btn main" data-lamp="show">Show me</button>'); draw(true);
  }

  // ---------- the changes land ----------
  const unpriced = (c) => ['add', 'swap', 'remove'].includes(c.kind) && [c.from, c.to].some(worth.unknown), price = (c) => (unpriced(c) ? '<span class="cost">Price not included</span>' : c.price > 0 ? `<span class="new">+${money(c.price)}</span>` : c.price < 0 ? `<span class="cost">−${money(-c.price)}</span>` : ''), pic = (c) => (c.sku ? `<span class="thumb">${worth.pic({ sku: c.sku, id: c.id })}</span>` : c.kind === 'wall' || c.kind === 'floor' ? `<span class="thumb swatch" style="--c:${esc(c.kind === 'wall' ? c.to : FLOORS[c.to] || '#888')}"></span>` : `<span class="thumb glyph">${c.kind === 'turn' ? TURN : c.kind === 'remove' ? OUT : MOVE}</span>`);
  const caption = (html) => { alt.innerHTML = `<div class="cap${still ? '' : ' in'}">${html}</div>`; }, all = (me) => me.ans.changes.length;
  function pairs(cs) { const out = []; for (const c of cs) if (c.kind === 'swap') { const p = out.find((p) => p[1] === c.from.id); if (p) p[1] = c.to.id; else out.push([c.from.id, c.to.id]); } return out; }
  const HALT = '<button class="btn" data-lamp="halt">Stop</button>', changing = (me) => (me.crewed ? '<b>Changing the room.</b>' : '<b>Changing the room.</b> One piece at a time.');
  function opening(me) { const n = all(me); sec.textContent = `0 of ${n}`; me.crewed ??= !still; note(changing(me), still || !n ? '' : HALT); caption(`<p><b>${count(n, 'change')}</b>${me.crewed ? (n > 1 ? 'All at once, and the lamps come back up last.' : 'The lamps come back up last.') : me.ans.changes.some((c) => c.kind === 'swap') ? 'The old piece goes, the new one lands, and the lamps come back up last.' : 'One at a time, and the lamps come back up last.'}</p>`); }
  async function show(me) { // the visitor is in the room, or on the way into it
    req = me; waiting = null; const { V, H, room: r, ans } = me, n = all(me); H.drop(); H.hold(r.id, true); answer = { room: r, request: me.text, ans, by: me.by, V, H, upTo: 0, fresh: -1 };
    const back = me.scout?.home(520, true); if (!n) { await back; while (!V.resting()) await tick(30); if (req !== me) return; over(me); V.glow(r.id, 1, 600); answer.sheet = true; mode('rest'); cue('ready'); draw(); focus(); return; }
    me.steps = [...new Set(ans.changes.map((c) => c.step))].map((s) => ans.changes.filter((c) => c.step === s)); me.next = 0; me.put = []; me.halted = false; me.crewed = null; const stopped = new Promise((ok) => { me.halt = () => { me.halted = true; ok(); }; }), off = () => { if (req !== me) return true; if (me.halted) { halted(me); return true; } return false; }; // next: the step whose turn it is. put: what has landed
    mode('landing'); render(); opening(me); draw(); const crewIn = team(); while (V.moving()) await tick(30); if (off()) return;
    const every = new Map(ans.changes.filter((c) => c.to && c.to.id).map((c) => [c.to.id, c.to])); for (const i of ans.room.items) every.set(i.id, i); // also a piece that comes and goes again
    let bad = null; const load = V.prepare(r.id, { ...ans.room, items: [...every.values()] }, pairs(ans.changes)).then(() => { if (req === me) me.in = true; }, (e) => { console.warn(e); bad = e; throw e; }), broke = () => { if (req === me) { answer = null; fail(me, 'load'); } }; load.catch(() => {});
    await back; if (off()) return; V.glow(r.id, still ? .42 : .35, 500); // the scout is home first, and the pieces load meanwhile. 35: the bottom of the breath the room has had while it waited
    if (!crew && crewIn) await Promise.race([crewIn, tick(2500), stopped]); if (off()) return;
    if (crew) {
      if (me.cam) await home(V, me.cam); if (off()) return; let how = ''; try { how = await carry(me, load); } catch (e) { if (bad) return broke(); console.warn(e); } if (req !== me) return; if (how === 'home') return settle(me); if (off()) return; // 'late': its models are slow. The normal way, when they are in. '': the helpers failed, not the change: the same way, from the step they had come to
    }
    if (!still) { me.crewed = false; if (!me.next) opening(me); } try { await Promise.race([Promise.all([load, still || me.next ? 0 : tick(900)]), stopped]); } catch { return broke(); } if (off()) return;
    if (me.cam && !still && !crew) await home(V, me.cam); if (off()) return;
    const gap = me.steps.length > 5 ? Math.max(760, Math.min(1000, 8000 / me.steps.length)) : 1400;
    if (still) { me.steps = [me.steps.flat()]; lay(me); } else while (me.next < me.steps.length) { const c = me.steps[me.next][0]; if (lay(me)) caption(`${pic(c)}<p><b>${esc(c.name.split(',')[0])}</b>${esc(c.reason)}</p>${price(c)}`); draw(true); await Promise.race([tick(gap), stopped]); if (off()) return; }
    return settle(me);
  }
  async function settle(me) { // the lamps come back up, then the new ones one by one, and all of it is one step
    const { V, room: r } = me; answer.fresh = -1; V.glow(r.id, 1, 600); const wakes = V.kindle(r.id); for (const ms of wakes) cue('lamp', null, ms / 1000); if (!still) await tick(Math.max(600, ...wakes.map((ms) => ms + 600))); if (req !== me) return; const n = all(me); if (!n) { over(me); answer.sheet = true; mode('rest'); draw(); return focus(); } // nothing landed after all, and the answer says why
    done(me); cue('done', null, still ? n * APART + .1 : 0); mode(sheet() ? 'answered' : 'rest'); draw(); focus();
  }
  // The helpers' clock says when; what lands, and in which order, is the answer's own: one step at a time, and core.js has passed the room after every one
  function carry(me, ready) {
    const { V, room: r, ans } = me, busy = new Map(), base = (room, id) => { const g = id && C.group(room, id); return g && g.base.id !== id ? g.base.h : 0; };
    // the word on each tag: what it changes. Two of a kind take the last two words of their names, Floor lamp and Reading lamp, if that tells them apart and is short
    const plain = me.steps.map(([c]) => (c.kind === 'wall' ? 'Walls' : c.kind === 'floor' ? 'Floor' : WORD((c.to || c.from).type))), full = me.steps.map(([c], k) => { const w = (c.to?.name || c.from?.name || '').split(',')[0].trim().split(/\s+/).slice(-2).join(' '); return w ? w[0].toUpperCase() + w.slice(1).toLowerCase() : plain[k]; });
    const word = (k) => { const like = plain.map((w, n) => n).filter((n) => plain[n] === plain[k]); return like.length > 1 && like.every((n) => full[n].length <= 14) && new Set(like.map((n) => full[n])).size === like.length ? full[k] : plain[k]; };
    const jobs = me.steps.map(([c], k) => ({ kind: c.kind === 'turn' ? 'move' : c.kind, word: word(k), heavy: !['wall', 'floor'].includes(c.kind) && (c.to || c.from).type !== 'rug' && (c.to || c.from).w * (c.to || c.from).d > 1, pic: (c.to || c.from)?.sku ? worth.pic({ sku: (c.to || c.from).sku, id: c.id }) : pic(c), colour: c.kind === 'wall' ? c.to : c.kind === 'floor' ? FLOORS[c.to] || '#888' : '', id: c.id, from: c.from, to: c.to, lift: base(ans.room, c.id), was: base(r, c.from?.id) }));
    return crew.play({ V, room: r, jobs, ready, land(k, stroke) {
      const cs = me.steps[k], now = performance.now(), again = cs.some((c) => now - (busy.get(c.from?.id) || -1e4) < 1000); for (const c of cs) if (c.id) busy.set(c.id, now); // a piece that changes twice in a row has to be down before it goes again
      const ok = lay(me, { over: !again, drop: true, dark: true, brush: cs[0].kind === 'wall' ? stroke : null }); draw(true); return ok;
    } });
  }
  // The next step lands, or is left out: after one that failed, each later one is checked again, because it was planned for a room with that change in it. The rest goes on, and the answer says only what happened
  function lay(me, how = {}) {
    const { V, room: r } = me, cs = me.steps[me.next++], was = C.holds(r); let why = '';
    try {
      if (me.missed && (cs.some((c) => c.from?.id && !r.items.some((i) => i.id === c.from.id)) || C.check({ ...r, ...C.holds(C.landChanges(r, cs)) }, { baseline: r }).length)) why = 'It needed a change that did not land.'; else land(me, cs, how);
    } catch (e) { console.warn(e); why = 'It could not be put in the room.'; if (!C.sameRoom(C.holds(r), was)) { V.drawnAs(r.id); Object.assign(r, C.clone(was)); } try { V.become(r.id, pairs(cs).map(([a, b]) => [b, a]), { now: true }); } catch (e) { console.warn(e); } }
    if (why) { me.missed = true; without(me, cs, why, `${me.ans.reply.replace(/ Not all of it could be done\.$/, '')} Not all of it could be done.`); cue('no'); } else me.put.push(...cs);
    answer.fresh = why ? -1 : answer.upTo; answer.upTo = me.put.length; sec.textContent = `${answer.upTo} of ${all(me)}`; if (me.next >= me.steps.length && $('[data-lamp=halt]', run)) note(changing(me)); return !why;
  }
  function without(me, cs, why, reply) { const { ans } = me, left = ans.changes.filter((c) => !cs.includes(c)), paid = left.reduce((s, c) => s + (c.price || 0), 0); me.ans = answer.ans = { ...ans, reply, changes: left, refused: [...ans.refused, ...cs.map((c) => ({ name: c.name, why }))], total: { ...ans.total, bought: paid, after: C.spend(me.before) + paid } }; }
  function halt() { const me = req; if (!me || state !== 'landing' || me.halted || !me.halt) return; me.halt(); crew?.recall(); } // Stop, while it lands: what has landed stays, and is one step
  function halted(me) { if (!me.put.length) { answer = null; return unasked(me); } const rest = me.steps.slice(me.next).flat(); if (rest.length) without(me, rest, 'You stopped before this one.', 'You stopped it partway. What had landed stays.'); return settle(me); }
  const APART = .24; // seconds between the sounds of changes that land together or right after each other: each is heard as one
  function land(me, cs, how = {}) { const { V, room: r } = me; V.drawnAs(r.id); Object.assign(r, C.holds(C.landChanges(r, cs))); V.become(r.id, pairs(cs), how); if (!how.now) for (const c of cs) { const now = performance.now() / 1000; me.heard = Math.max(now, (me.heard || 0) + APART); cue('change', c, me.heard - now); } }
  function done(me) { const { H, room: r } = me; if (answer) answer.upTo = all(me); const step = H.whole({ room: r.id, before: me.before, after: C.holds(r), pairs: pairs(me.put) }); if (answer) { answer.step = step; answer.kept = keeps(); } over(me); }
  function finish() { // the visitor leaves while it lands: the rest of it at once. If its models are not in yet, it waits
    crew?.fade(); const me = req; if (!me.in) { req = null; answer = null; waiting = me; me.H.hold(me.room.id, false); mode('ready'); ready(); return; } if (!me.missed) me.steps = [...me.steps.slice(0, me.next), me.steps.slice(me.next).flat()].filter((l) => l.length); while (me.next < me.steps.length) lay(me, { now: true }); if (me.put.length) done(me); else over(me); answer = null; mode('rest');
  }
  const stand = (V) => ({ az: V.view.az, el: V.view.el, zoom: V.view.dist / V.view.fit });
  async function home(V, was) { // the camera back to where it stood when the request was sent, if it was turned since
    const v = V.view, da = ((was.az - v.az) % 360 + 540) % 360 - 180, a = { az: v.az, el: v.el, z: v.dist / v.fit }; if (Math.abs(da) < .5 && Math.abs(was.el - a.el) < .5 && Math.abs(was.zoom - a.z) < .01) return;
    await new Promise((ok) => V.tween(600, (u) => { v.az = a.az + da * u; v.el = a.el + (was.el - a.el) * u; v.dist = v.fit * (a.z + (was.zoom - a.z) * u); }, { done: ok })); V.steer(false);
  }
  const keeps = () => { try { localStorage.setItem('showroom-asked', '1'); return true; } catch { return false; } };
  function focus() { if (document.activeElement !== body && document.activeElement !== orb) return; if (sheet() && answer) $(answer.sheet ? '[data-ans="again"]' : '[data-ans="sheet"]', answer.sheet ? card : alt)?.focus({ preventScroll: true }); else rest(); }

  // ---------- the answer: a card in the slot; where the slot is a sheet, two rows by the lamp first ----------
  const paid = (ans) => ans.changes.some((c) => c.price), incomplete = (ans) => ans.changes.some(unpriced), roomIncomplete = (ans) => worth.incomplete([...(ans.room?.items || []), ...ans.changes.flatMap((c) => [c.from, c.to])]), signed = (n) => (n < 0 ? '−' : '') + money(Math.abs(n));
  function drawAnswer() {
    const { ans, room: r, ...a } = answer, n = ans.changes.length, done = a.upTo >= n, T = ans.total; $('.x', card).hidden = state === 'landing'; $('#ans-title').textContent = a.undone ? `The ${low(r)} is as it was` : !n ? `Nothing changed in the ${low(r)}` : `${done && a.step ? 'Changed' : 'Changing'} the ${low(r)}`;
    set($('#ans-sec'), a.undone ? '' : a.before ? '<span class="tagged">Before</span>' : !n || a.step ? (ans.seconds ? `${ans.seconds} s` : '') : `${a.upTo} of ${n}`);
    const row = (c, k) => { const live = c.id && (c.to || c.from), at = `${pic(c)}<span class="n"><b>${esc(c.name)}</b><small>${esc(c.reason)}</small>${c.kind === 'swap' ? `<em>In for the ${esc(C.inWords(c.from.name))}</em>` : ''}</span>${price(c)}`; return `<li${a.fresh >= 0 && k >= a.fresh ? ` class="in" style="--i:${k - a.fresh}"` : ''}>${live && c.kind !== 'remove' ? `<button data-row="${k}" data-ans="show" title="Show it in the room">${at}</button>` : `<div class="row-is">${at}</div>`}</li>`; };
    const sums = !n ? '' : incomplete(ans) ? '<div class="sumrow second"><span>Some changed prices are not included in US dollar totals.</span></div>' : paid(ans) ? `<div class="sumrow"><span>This request</span><b>${signed(T.bought)}</b>${T.limit != null ? `<i>of ${money(T.limit)}</i>` : ''}</div>${T.limit ? `<div class="meter"><i style="--of:${Math.max(0, Math.min(1, T.bought / T.limit)).toFixed(3)}"></i></div>` : ''}<div class="sumrow second"><span>New in this room</span><b>${money(T.after)}${roomIncomplete(ans) ? ' + ?' : ''}</b><i>was ${money(T.before)}${roomIncomplete(ans) ? ' + ?' : ''}</i></div><small>${roomIncomplete(ans) ? 'Some shop prices are not included in US dollar totals. ' : ''}Sample catalog, prices are made up.</small>` : `<div class="sumrow second"><span>Nothing was bought</span></div>${roomIncomplete(ans) ? '<small>Some shop prices are not included in US dollar totals.</small>' : ''}`, all = a.step || !n;
    set(bodyEl, `${a.by ? '<p class="by">From the built-in planner, which follows simple rules. It may miss what you asked for.</p>' : ''}<p class="quote">${esc(a.request)}</p>${a.undone ? '<p class="reply">Everything this request changed is back where it stood, and the pieces it brought are gone.</p>' : `<p class="reply">${esc(ans.reply)}</p>`}`
      + (!a.undone && a.upTo ? `<ul class="pieces chg">${ans.changes.slice(0, a.upTo).map(row).join('')}</ul>` : '') + (!a.undone && all && ans.refused.length ? `<div class="notdone"><b>Not done</b>${ans.refused.map((x) => `<p>${x.name ? `<b>${esc(x.name)}.</b> ` : ''}${esc(x.why)}</p>`).join('')}</div>` : '')
      + (!a.undone && all && n ? `<div class="ans-sums inbody">${sums}</div>` : ''));
    const foot = $('#ans-foot'), two = (h) => `<div class="two${a.undone || !n ? ' alone' : ''}">${h}</div>`; foot.hidden = !all;
    set(foot, a.undone ? two('<button class="btn" data-ans="redo">Do it again</button><button class="btn main" data-ans="again">Ask another way</button>') : !n ? two('<button class="btn main" data-ans="again">Ask another way</button>')
      : `<div class="ans-sums">${sums}</div>${a.kept === false ? '<small class="kept">This browser is not keeping changes. They last until this page closes.</small>' : ''}` + two(`<button class="btn" data-ans="before" aria-pressed="${!!a.before}">${a.before ? 'Show after' : 'Show before'}</button><button class="btn main" data-ans="undo">Undo all</button>`));
  }
  function short() { // the room is seen whole, so the answer stays with the lamp
    const { ans, undone, before } = answer, T = ans.total; note(undone ? '<b>Undone.</b> The room is as it was.' : before ? '<b>Before.</b> Nothing is undone.' : `<b>${count(ans.changes.length, 'change')}${answer.by ? ' by the built-in planner' : ''}.</b> ${incomplete(ans) ? 'Some changed prices are not included in US dollar totals.' : paid(ans) ? `${signed(T.bought)} ${T.limit != null ? 'of ' + money(T.limit) : 'new'} · ${roomIncomplete(ans) ? 'Room total incomplete' : 'Sample prices'}` : `Nothing bought.${roomIncomplete(ans) ? ' Room total incomplete.' : ''}`}`);
    set(alt, `<div class="lways">${undone ? '<button class="btn wide" data-ans="redo">Do it again</button><button class="btn main wide" data-ans="again">Ask another way</button>' : `<button class="btn wide" data-ans="sheet">What changed</button><button class="btn wide" data-ans="before" aria-pressed="${!!before}">${before ? 'Show after' : 'Show before'}</button><button class="btn main wide" data-ans="undo">Undo all</button>`}</div>`);
  }
  const more = () => bodyEl.classList.toggle('more', bodyEl.scrollHeight - bodyEl.scrollTop > bodyEl.clientHeight + 6); bodyEl.addEventListener('scroll', more, { passive: true });
  // The room before, or after again. A look, not a state: the step to undo stays what it was, and anything the visitor does next comes back to after first.
  function peek(on, now = false) { const a = answer, r = a.room, s = a.step; a.V.drawnAs(r.id); Object.assign(r, C.clone(on ? s.before : s.after)); a.before = on; a.V.become(r.id, on ? s.pairs.map(([x, y]) => [y, x]) : s.pairs, { now }); }
  function look(id) { if (!answer || !answer.before) return id || null; const { room: r, step } = answer; peek(false, true); if (!id) return null; const now = r.items.find((i) => i.id === id) || (r.fittings || []).find((i) => i.id === id) ? id : step.pairs.find((p) => p[0] === id)?.[1]; return now || null; } // id: a piece pressed in the room before; what stands for it now
  function dismiss(back) { const a = answer; if (!a || state === 'landing') return; look(); answer = null; if (state === 'answered') mode('rest'); if (back) rest(); if (back !== undefined) draw(); }
  function again() { const text = answer.request; dismiss(); kept = null; say.value = text; state = 'rest'; open(); say.select(); }
  const carded = () => !!answer && (sheet() ? !!answer.sheet : !answer.folded); // is the answer a card now, or the line by the lamp? The card's ✕ puts it there, with Undo all and the way back
  const does = {
    close() { if (answer.ans.changes.length && carded()) { answer.sheet = false; answer.folded = true; mode('answered'); draw(); $('[data-ans="sheet"], [data-ans="redo"]', alt)?.focus({ preventScroll: true }); } else dismiss(true); }, sheet() { answer.sheet = true; answer.folded = false; if (!sheet()) mode('rest'); draw(); $('.x', card).focus({ preventScroll: true }); }, again,
    show(b) { const c = answer.ans.changes[+b.dataset.row], id = answer.before && c.from ? c.from.id : c.id; if (answer.room.items.some((i) => i.id === id)) answer.V.flash(id); },
    before() { peek(!answer.before); draw(); }, undo: () => answer.H.act('undo'), redo: () => answer.H.act('redo'),
  };

  // ---------- speaking (voice.js). The words land where typed ones do. When the sentence is over they are sent by themselves, after a moment to stop it ----------
  // Never sent by itself: no words, only an um, or words that a lost connection, a long silence or the minute's end cut short. Those stay in the line, to be sent by hand
  const mic = $('#mic'), SOON = 1200, LATER = 3500, OPEN = /(,|\b(and|or|but|with|then|so|like|um|uh|er|hmm))[.…\s]*$/i, bare = (w) => w.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim(), real = (w) => bare(w).split(' ').some((x) => x && !/^(um|uh|er|hmm)$/.test(x)); // LATER: when the words end as if there were more to come
  const says = (t) => `<p class="lnote" role="status">${t}</p>`, CHECK = says('<b>Check the words, then send.</b> You can change them first.'), LISTENING = says('<b>Listening.</b> Your speech goes to AssemblyAI, which turns it into words. It is sent when you stop talking.');
  let hear = null, due = null; const speaks = () => live.on && hears(), mute = () => !live.status.assemblyai;
  const lull = () => { if (!due) return; clearTimeout(due.timer); due = null; go.classList.remove('counting'); }; // the countdown, off
  const idle = () => { mic.classList.remove('on', 'hot'); mic.setAttribute('aria-pressed', 'false'); mic.setAttribute('aria-label', 'Speak instead of typing. Speech goes to AssemblyAI'); };
  function hold() { if (!due) return; deaf(); told = CHECK; render(); say.focus({ preventScroll: true }); } // it is not sent by itself after all: the words stay
  function heard(w, final) { // the sentence is over: it goes in a moment. Any new word starts the wait again
    if (due && due.words === bare(w)) return; lull(); if (!final || !real(w)) { told = LISTENING; mic.classList.add('hot'); return render(); }
    const ms = OPEN.test(w) ? LATER : SOON; mic.classList.remove('hot'); go.style.setProperty('--due', ms + 'ms'); go.classList.add('counting'); due = { words: bare(w), timer: setTimeout(() => { lull(); send(); }, ms) }; told = says('<b>Heard.</b> Sending in a moment. Change the words, or press Hold, to keep it here.') + '<button class="eg" data-lamp="hold">Hold</button>'; render();
  }
  function speak() {
    if (mute()) { if (state === 'fail') mode('ask'); told = says('<b>Speaking is off here.</b> You can type instead.'); render(); return say.focus({ preventScroll: true }); }
    if (due) return hold(); if (hear) { if (!hear.finish) { hear.finish = true; told = says('<b>One moment.</b> The last words are on their way.'); mic.classList.remove('hot'); render(); hear.stop(); } return; } // pressed again while it listens: that is all, send it
    const had = say.value.trim(), put = (w) => { say.value = [had, w].filter(Boolean).join(' ').slice(0, 600); render(); grow(); label(); }; if (state === 'fail') mode('ask'); told = says('<b>One moment.</b> Your speech goes to AssemblyAI, which turns it into words.'); mic.classList.add('on'); mic.setAttribute('aria-pressed', 'true'); mic.setAttribute('aria-label', 'Stop listening and send'); render();
    hush(true); const me = hear = listen({ token: () => live.voice(), ready: () => { if (hear !== me || me.finish) return; told = LISTENING; mic.classList.add('hot'); render(); }, on: (w, final) => { if (hear !== me) return; put(w); if (!me.finish) heard(w, final); },
      ended: (why, w, whole) => { if (hear !== me) return; lull(); hear = null; hush(false); idle(); if (state !== 'ask') return; if (w) put(w); if (me.finish && whole && !why && real(w)) { told = ''; return send(); } told = why ? says(`<span class="no">${esc(why)}</span>`) : w ? CHECK : ''; render(); if (w || why) say.focus({ preventScroll: true }); } });
  }
  const deaf = () => { lull(); const h = hear; if (h) { hear = null; h.drop(); hush(false); idle(); told = ''; } }; mic.addEventListener('click', (e) => { speak(); if (hear && e.detail && !finger.matches) say.focus({ preventScroll: true }); }); say.addEventListener('pointerdown', hold); addEventListener('pagehide', deaf); document.addEventListener('visibilitychange', () => { if (document.hidden) { if (due) hold(); else deaf(); } });

  // ---------- keys and presses ----------
  orb.addEventListener('click', () => { if (state === 'rest') return open(); const hid = uncover(); if (state === 'working') (stopEl.contains(document.activeElement) ? stopEl : say).focus({ preventScroll: true }); else if (!hid) close(true); });
  say.addEventListener('input', () => { const was = !!due; deaf(); if (state === 'fail') mode('ask'); told = was && say.value.trim() ? CHECK : ''; if (!say.value.trim()) { chosen = null; picking = false; } render(); grow(); label(); });
  for (const el of [line, card]) el.addEventListener('click', (e) => {
    const b = e.target.closest('button'), d = b?.dataset; if (!b) return; if (d.pickroom) { chosen = C.findRoom(at().house, d.pickroom)?.room || null; picking = false; say.focus(); render(); label(); } else if (d.eg) { deaf(); say.value = b.textContent; told = ''; say.focus(); render(); grow(); label(); } else if (d.ans) { if (answer && !hands().busy) does[d.ans](b); }
    else if (d.lamp === 'rooms' || b === scope) { if (state === 'fail') mode('ask'); if (kept) { chosen = kept.room; kept = null; } picking = true; told = ''; render(); if (e.detail) say.focus({ preventScroll: true }); else $('.rm', run)?.focus({ preventScroll: true }); }
    else if (d.lamp === 'halt') halt(); else if (d.lamp === 'hold') hold(); else if (d.lamp === 'plan') send(true); else if (d.lamp === 'show') { const me = waiting; if (!me) return; if (view().focus.room === me.room.id) show(me); else { mode('rest'); view().focusRoom(me.room.id); } } else if (b === go) send(); else if (b === stopEl) stop();
  });
  line.addEventListener('pointerdown', (e) => { if (e.target.closest('.eg')) e.preventDefault(); }); // a press on an example leaves the caret where it is
  let spent = false; document.addEventListener('pointerdown', (e) => { spent = false; if (['ask', 'fail', 'ready', 'answered'].includes(state) && !e.target.closest('#lampline, #orb') && !(state === 'answered' && e.target.closest('#hist, #slot'))) { spent = true; close(); } }, true); // a press anywhere else closes it. On empty ground that is all it does: it does not leave the room too
  // Some phone keyboards tell no key for Enter, only that a new line is coming: that sends too, unless Shift is down or a word is still being composed
  let shift = false; say.addEventListener('beforeinput', (e) => { if (!['insertLineBreak', 'insertParagraph'].includes(e.inputType) || shift || e.isComposing) return; e.preventDefault(); send(); });
  addEventListener('keyup', (e) => { shift = e.shiftKey; }, true); addEventListener('keydown', (e) => {
    shift = e.shiftKey; const typing = e.target === say, eg = e.target.matches?.('.eg') && line.contains(e.target); if (e.isComposing || e.keyCode === 229) return; // 229: an input method has the key, also just after it is done
    if (e.key === '/' && !at().look && !e.target.matches?.('textarea, input') && !e.metaKey && !e.ctrlKey && !e.altKey && state === 'rest' && !start.busy) { e.preventDefault(); open(); }
    else if (e.key === 'Escape' && due) { e.preventDefault(); e.stopImmediatePropagation(); hold(); }
    else if (e.key === 'Escape' && state !== 'rest') { if ((state === 'working' || state === 'landing') && (view()?.held || hands()?.selected)) return; if (state === 'answered' && carded()) { e.preventDefault(); e.stopImmediatePropagation(); return does.close(); } e.preventDefault(); e.stopImmediatePropagation(); close(true); } // one thing at a time: a picked piece stays picked. Stopping is a button, never an accident
    else if (e.key === 'Escape' && carded() && !hands()?.selected && !view()?.held && !dock.menuOpen) { e.preventDefault(); e.stopImmediatePropagation(); does.close(); } // the card first, then the room
    else if (typing && e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); if (!e.repeat) send(); }
    else if (typing && e.key === 'ArrowUp' && (!say.value || (line.classList.contains('rooms') && !say.value.includes('\n')))) { const b = $('.eg', run); if (b) { e.preventDefault(); b.focus(); } }
    else if (e.key === 'Tab' && line.classList.contains('rooms') && ((typing && !e.shiftKey) || eg)) { // the rooms stand before the words on the page, and are asked for after them: words, each room, Send
      const l = [...run.querySelectorAll('.rm')], to = typing ? l[0] : l[l.indexOf(e.target) + (e.shiftKey ? -1 : 1)] || (e.shiftKey ? say : go); if (to) { e.preventDefault(); to.focus(); } }
    else if (eg && ['ArrowLeft', 'ArrowRight', 'ArrowDown', 'ArrowUp'].includes(e.key)) { e.preventDefault(); const l = [...run.querySelectorAll('.eg')], n = l.indexOf(e.target); (e.key === 'ArrowDown' ? say : e.key === 'ArrowUp' ? e.target : l[n + (e.key === 'ArrowRight' ? 1 : -1)] || say).focus(); }
  }, true);

  // ---------- what the rest of the page asks ----------
  function reset() { crew?.fade(); const me = req || waiting; if (me) { if (state === 'landing' && me.in) { finish(); me.V.level(me.room.id, 1); } else { over(me); me.V.calm(); me.V.level(me.room.id, 1); } } if (answer) { look(); answer = null; } chosen = kept = null; picking = false; if (state !== 'rest') mode('rest'); else dockEl.classList.remove('warm'); }
  return {
    relive() { round++; asked = null; known = null; /* a check still on its way is out of date */ if (state === 'ask') { mode('ask'); health(); } },
    ears: { peeking: () => !!answer?.before, look, spent: () => spent, stepped(s, way) { if (answer && answer.step === s) { answer.undone = way === 'undo'; answer.before = false; answer.fresh = -1; requestAnimationFrame(() => { if (answer?.undone && document.activeElement === body) $(`[data-ans="again"]`, carded() ? card : alt)?.focus({ preventScroll: true }); }); } else dismiss(); } }, // for arrange.js
    keys: (on) => { if (state === 'rest') keys(on); }, get card() { return carded(); }, // keys: a field in a sheet has the phone's keyboard up
    get top() { return state === 'rest' ? 1e9 : $('#bottom').getBoundingClientRect().bottom - parseFloat(getComputedStyle(line).bottom) - line.offsetHeight; }, get lifted() { return kb > 0; }, dismiss() { dismiss(); }, shut() { close(); },
    // before anything is drawn: is what the lamp holds still about what is in view?
    heed() {
      const w = at(); if (w.away || (lit && lit !== w.house)) { reset(); lit = w.house; return; } lit = w.house;
      if (answer && answer.step && (w.piece || w.room !== answer.room)) dismiss(); else if (answer && !answer.ans.changes.length && !req && (w.piece || w.room !== answer.room)) dismiss();
      if (answer && answer.step) { if (state === 'answered' && !sheet() && !answer.folded) mode('rest'); else if (state === 'rest' && !carded()) mode('answered'); }
    },
    paint() { if (answer) { drawAnswer(); if (state === 'answered') short(); } },
    after() { const h = dockEl.offsetHeight; if (lit && dockEl._h !== h) { dockEl._h = h; $('#os').style.setProperty('--dock-h', h + 'px'); } render(); label(); if (answer && !card.hidden) more(); },
    hint(level) { if (answer?.before) return 'This is the room before. Nothing is undone.'; if (level !== 'room' && !sheet()) return ''; try { return localStorage.getItem('showroom-asked') ? '' : `Tap Ask to change ${level === 'room' && C.furnishable(at().room) ? 'this' : 'a'} room`; } catch { return ''; } }, get open() { return state !== 'rest'; },
    // the camera sets off (starting), or is there
    travel(f, starting) {
      const me = req || waiting; if (starting) { if (state === 'landing' && me && f.room !== me.room.id) finish(); if (answer && f.room !== answer.room.id) { look(); } if (state === 'ask' || state === 'fail') { mode('rest'); chosen = null; picking = false; } return; }
      if (!me || me.V !== view()) return; if (waiting && f.room === me.room.id && me.H) show(me); else if (state === 'working') { if (f.level !== 'room' || f.room === me.room.id) me.V.breathe(me.room.id, performance.now() - me.t0); if (f.room === me.room.id) me.cam ??= stand(me.V); }
    },
  };
}
