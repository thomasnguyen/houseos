// "Paste a sofa link": the field at the top of the page, and the card that answers it. A shop's page is read by the server; core.js says whether the
// piece fits; if it does it is tried in the room at once, and if it does not the page shows where and why. Nothing here is guessed: a size the page did
// not give is asked for. Everything that came from the shop's page is a stranger's text and is escaped.
import { set, sheet } from './dock.js';
const C = window.Core, $ = (s, el = document) => el.querySelector(s), tick = (ms) => new Promise((ok) => setTimeout(ok, ms)), LIMIT = 80; // seconds to read a page before we stop waiting
const word = (t) => (t === 'tv' ? 'TV' : t), a = (t) => (/^[aeiou]/.test(t) ? 'an ' : 'a ') + word(t), low = (r) => r.name.toLowerCase(), KINDS = C.TYPES.filter((t) => t !== 'fixture');
const OUT = '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 5H5v10h10v-3M11 4.5h4.5V9M15 5l-6 6"/></svg>';
export const price = (p) => { if (!p || p.price == null) return ''; try { return new Intl.NumberFormat('en-US', { style: 'currency', currency: p.currency, maximumFractionDigits: Number.isInteger(p.price) ? 0 : 2 }).format(p.price); } catch { return `${p.price} ${p.currency}`; } };
// what someone pasted → a https address, or null. A shop's name without the first part is fine
export function address(t) { t = String(t).trim(); const m = /https?:\/\/\S+/i.exec(t); t = m ? m[0] : t; if (!/^[a-z][a-z\d+.-]*:/i.test(t)) t = 'https://' + t; try { const u = new URL(t.replace(/^http:/i, 'https:')); return u.protocol === 'https:' && !u.username && !u.password && /^([a-z\d-]+\.)+[a-z]{2,}$/i.test(u.hostname) && u.href.length <= 2000 ? u.href : null; } catch { return null; } }

// three numbers someone copied from the shop's page, "228 x 95 x 83 cm" → the three boxes, in this order unless the text names them. They are shown before they are used
export function three(t) {
  const m = [...String(t).slice(0, 200).matchAll(/([a-z]*)[\s:]*(\d+(?:[.,]\d+)?)\s*(mm|cm|inches|inch|in\b|["”″])?\s*([wdhl]\b)?/gi)].map((x) => ({ v: parseFloat(x[2].replace(',', '.')), u: (x[3] || '').toLowerCase(), k: ((x[4] || '') || (/^(width|depth|height|w|d|h)$/i.test(x[1]) ? x[1] : '')).toLowerCase()[0] || '' })); if (m.length !== 3 || m.some((x) => !(x.v > 0))) return null;
  const named = ['w', 'd', 'h'].map((k) => m.find((x) => x.k === k)), l = named.every(Boolean) ? named : m.some((x) => x.k) ? null : m, u = m.map((x) => x.u).filter(Boolean).pop() || ''; if (!l) return null;
  return { v: l.map((x) => (u === 'mm' ? x.v / 10 : x.v)), unit: !u ? null : u === 'mm' || u === 'cm' ? 'cm' : 'in' };
}

export function createLink({ live, dock, at, draw, view, hands, esc, tell, clear, keys }) {
  const bar = $('#paste'), field = $('#url'), body = $('#link-body'), card = $('#linkcard'), title = $('#link-title'); let job = null, unit = 'cm'; try { unit = localStorage.getItem('unit') === 'in' ? 'in' : 'cm'; } catch {}
  // job: { url, id, stop, state: reading | size | which | fits | no | failed | locked, p: the product, room, old: the piece it would replace, v: core.js's verdict, step: the one step to undo }
  const now = (j) => job === j, busy = () => at().away || !view() || !!hands()?.held || !!view()?.held;

  async function ask(e) {
    e.preventDefault(); const url = address(field.value), w = at(); if (!field.value.trim()) return field.focus(); if (busy()) return tell('Wait until the room is finished, then try the link.', { ms: 4000 });
    close(true); clear(); tell(null); const j = job = { url, state: 'reading', want: w.piece && C.movable(w.piece) ? w.piece.id : null, from: w.room?.id || null, t0: Date.now() }; field.blur();
    if (!url) return fail(j, 'That isn’t a link.', 'Copy the address of the piece’s own page in the shop, and paste all of it.'); draw(); j.late = setTimeout(() => { if (now(j) && j.state === 'reading') { j.stop?.(); fail(j, 'The page took too long.', 'Try the link again, or type the size yourself.', !!j.id); } }, LIMIT * 1000);
    try { const r = await live.read(url, (g) => { if (now(j)) heard(j, g); }); if (!now(j)) return r.stop(); j.id = r.id; j.stop = r.stop; if (j.early) heard(j, j.early); } catch (e) { if (now(j)) fail(j, 'That page can’t be read right now.', e.said || 'The server can’t be reached. Check the connection and try again.'); }
  }
  function heard(j, g) {
    if (!j.id) { j.early = g; return; } if (g.product) j.p = g.product; if (j.state !== 'reading' && !(j.state === 'size' && j.sent)) return;
    if (g.status === 'reading') return; clearTimeout(j.late); if (g.status === 'ready') { j.got = j.sent; j.sent = j.fixing = false; return judge(j); } if (g.status === 'needs_size') { if (j.sent) return; j.note = String(g.message || '').slice(0, 160); return state(j, 'size'); }
    fail(j, 'That page couldn’t be read.', g.message || 'Some shops don’t let their pages be read.', true);
  }
  const state = (j, s) => { j.state = s; draw(); card.closest('#slot').scrollTop = 0; if (document.activeElement === document.body || document.activeElement === field) $(s === 'size' ? 'input' : 'button.main', body)?.focus({ preventScroll: true }); };
  const fail = (j, head, why, type = false) => { clearTimeout(j.late); Object.assign(j, { head, why, type: type && !!j.id }); state(j, 'failed'); };

  // ---------- which room, which piece, and does it fit ----------
  const like = (r, t) => r.items.filter((i) => i.type === t && C.movable(i));
  async function judge(j, where) { // where: { room } chosen by the visitor
    const w = at(), t = j.p.type, rooms = w.rooms; let r = where?.room || w.room; if (!r) { r = rooms.filter((r) => like(r, t).length).sort((a, b) => Math.abs(C.area(b.poly)) - Math.abs(C.area(a.poly)))[0]; if (!r) { j.rooms = rooms.filter(C.furnishable); return state(j, 'which'); } }
    j.room = r; j.going = true; if (view().focus.room !== r.id) view().focusRoom(r.id); const V = view(); while (V === view() && !V.resting()) await tick(30); if (!now(j) || V !== view() || V.focus.room !== r.id) { if (now(j)) close(true); return; } j.going = false;
    const all = like(r, t), free = all.filter((i) => !i.locked && !C.group(r, i.id).items.some((o) => o.locked)), it = j.it = C.asItem({ ...j.p, price: j.p.currency === 'USD' ? j.p.price || 0 : 0 }), one = free.find((i) => i.id === j.want); j.old = null; j.v = null;
    if (!all.length) { j.other = rooms.find((o) => o !== r && like(o, t).length) || null; j.spot = C.placeNew(r, it); return state(j, 'none'); } if (!free.length) { j.old = all[0]; return state(j, 'locked'); }
    const tried = (one ? [one] : free).map((i) => ({ old: i, v: C.tryHere(r, i.id, it) })), best = tried.find((o) => o.v.fits) || tried[0]; j.old = C.clone(best.old); j.v = best.v;
    if (best.v.fits) { const s = await live.fit(j.id, r.id, best.old.id); if (!now(j)) return; if (s && s.fits === false) { j.v = { ...best.v, fits: false, said: String(s.reason || '').slice(0, 160) }; } } // the server runs the same check on the room it holds. When they differ, no is no
    if (j.v.fits) return put(j, best.v.room, [[best.old.id, it.id]]); j.spot = C.placeNew(r, it, best.old.id); wrong(j);
  }
  const plain = (j) => { if (j.v.said) return j.v.said; const { room: r, v } = j, s = C.reason(C.findRoom(at().house, r.id).floor.rooms, r, v.why, v.at); return v.why.kind === 'wall' ? 'It would go through the wall.' : s.replace(/^That would/, 'It would').replace(/^That /, 'It '); };
  async function wrong(j) { // the thing itself where it would stand, and what it is in the way of
    j.reason = plain(j); hands().drop(); state(j, 'no'); const { v, room: r } = j; try { await view().wrong(r.id, { at: v.at, old: j.old.id, door: v.why?.kind === 'door' ? C.doorIn(r, v.at) : null, other: v.why?.kind === 'overlap' ? v.why.other : null }); } catch (e) { console.warn(e); } if (!now(j) || j.state !== 'no') view()?.right();
  }
  async function put(j, room, pairs) { // tried in the room at once, as one step to undo
    view().right(); const step = await hands().attempt(j.room, room, pairs, j.it.id); if (!now(j)) { return; } if (!step) return fail(j, 'The 3D shape didn’t load.', 'Nothing has changed. Check the connection and try again.'); j.step = step; state(j, 'fits');
  }

  // ---------- the card ----------
  const size = (o) => (unit === 'in' ? [o.w, o.d, o.h].map((v) => Math.round(v / .0254 * 10) / 10 + '″') : [o.w, o.d, o.h].map((v) => Math.round(v * 1000) / 10)), row = (o) => { const [w, d, h] = size(o); return `${w} × ${d}${unit === 'cm' ? ' cm' : ''}, ${h}${unit === 'cm' ? ' cm' : ''} high`; };
  const thing = (j) => { const p = j.p, m = price(p); return `<div class="thing"><b>${esc(p.name)}</b><p>${row(p)}</p><div class="buy">${m ? `<span class="new">${esc(m)}</span>` : '<span class="none">No price on the page</span>'}${p.url ? `<a href="${esc(p.url)}" target="_blank" rel="noopener noreferrer nofollow">${esc(p.shop || 'The shop')}${OUT}</a>` : ''}</div></div>`; };
  const fine = (j) => `<p class="fine">The shape is our nearest 3D model, stretched to the real size. ${j.p.sizeFrom === 'you' ? 'You typed the size.' : 'The size is from the shop’s page.'}${j.p.price != null && j.p.currency !== 'USD' ? ' The price is not in dollars, so it is not in any sum here.' : ''} <button class="inline" data-link="fix">Correct the size</button></p>`;
  const btn = (does, t, main) => `<button class="btn${main ? ' main' : ''}" data-link="${does}">${t}</button>`, two = (h) => `<div class="two">${h}</div>`, yours = (j) => (j.old.sku ? 'the' : 'your');
  function form(j) {
    const p = j.p || {}, v = (n) => (p[n] ? String(unit === 'in' ? Math.round(p[n] / .0254 * 10) / 10 : Math.round(p[n] * 1000) / 10) : ''), missing = ['w', 'd', 'h'].filter((n) => !p[n]).length;
    return `<form id="sizes" novalidate>${p.name ? `<p class="named">${esc(p.name)}</p>` : ''}<p class="lead">${j.fixing ? 'Measure it, or look for “dimensions” on the shop’s page.' : !missing && j.p ? 'We read its size, but not what kind of piece it is.' : `${esc(j.note || 'The page didn’t give a size we can trust.')} Type it here, or paste all three, like 228 x 95 x 83.`}</p>
      <div class="dims">${[['w', 'Width', 'side to side'], ['d', 'Depth', 'front to back'], ['h', 'Height', 'floor to top']].map(([n, t, s]) => `<label><span>${t}</span><input name="${n}" inputmode="decimal" autocomplete="off" value="${v(n)}" aria-label="${t}, ${s}"><small>${s}</small></label>`).join('')}</div>
      <div class="pair"><div class="unit" role="group" aria-label="Unit">${['cm', 'in'].map((u) => `<button type="button" data-unit="${u}" aria-pressed="${unit === u}">${u === 'in' ? 'inches' : 'cm'}</button>`).join('')}</div><label class="what"><span>It is</span><select name="type"><option value="">Choose</option>${KINDS.map((t) => `<option value="${t}"${p.type === t ? ' selected' : ''}>${a(t)}</option>`).join('')}</select></label></div>
      <p class="bad" role="alert" hidden></p><button class="btn main wide" type="submit">See if it fits</button></form>`;
  }
  function words(j) { // → [the card's title, its body]
    const t = j.p?.type && word(j.p.type), r = j.room && esc(low(j.room));
    if (j.state === 'reading') return ['Reading the page', `<div class="read"><p>${esc(new URL(j.url).hostname.replace(/^www\./, ''))}</p><i class="run" aria-hidden="true"></i><small>Looking for its name, price and size. It works on a private link we just made for this house.</small></div>`];
    if (j.state === 'size') return [j.fixing ? 'Correct the size' : j.p && j.p.w && j.p.d && j.p.h ? 'What is it?' : 'How big is it?', form(j)];
    if (j.state === 'which') return [`Where should ${esc(a(j.p.type))} go?`, `${thing(j)}<p class="lead">There is none in this house yet. Choose a room.</p><div class="rooms">${j.rooms.map((o) => `<button class="btn" data-link="room" data-id="${esc(o.id)}">${esc(o.name)}</button>`).join('')}</div>`];
    if (j.state === 'none') return [`No ${esc(t)} in the ${r} yet`, `${thing(j)}<p class="lead">${j.spot ? 'There is nothing to swap it with, but there is room for it.' : `There is no free spot in the ${r} that is big enough.`}</p>${two((j.spot ? btn('spot', 'Find a place for it', true) : '') + (j.other ? btn('other', `Try it in the ${esc(low(j.other))}`, !j.spot) : ''))}${fine(j)}`];
    if (j.state === 'locked') return [`The ${esc(t)} is locked`, `${thing(j)}<p class="lead">You asked for it to stay where it is. Unlock it to try this one in its place.</p>${two(btn('unlock', 'Unlock and try', true) + btn('close', 'Leave it'))}`];
    if (j.state === 'fits') return ['', `<div class="verdict yes"><strong>${j.v?.fits === false || !j.old ? 'Fits here' : 'Fits'}</strong><p>${j.old ? `${j.moved ? 'Tried in another spot, instead of' : 'Tried in place of'} ${yours(j)} ${esc(C.inWords(j.old.name))}.` : `Tried as a new piece in the ${r}.`}</p></div>${thing(j)}${two(btn('keep', 'Keep it', true) + btn('back', j.old ? `Put the ${esc(word(j.old.type))} back` : 'Take it out'))}${fine(j)}`];
    if (j.state === 'no') return ['', `<div class="verdict no"><strong>Doesn’t fit</strong><p>${esc(j.reason)}</p></div>${thing(j)}${two((j.spot ? btn('spot', 'Try another spot', true) : '') + btn('another', 'Try another link', !j.spot) + (j.spot ? btn('close', `Keep the ${esc(word(j.old.type))}`) : ''))}${j.spot ? '' : `<p class="lead after">Nowhere else in the ${r} is big enough either.</p>`}${fine(j)}`];
    return [esc(j.head), `<p class="lead">${esc(j.why)}</p>${two((j.type ? btn('type', 'Type the size', true) : '') + btn('another', 'Try another link', !j.type))}`];
  }
  function paint() {
    const w = at(), on = live.on && !w.away, can = !!live.status.firecrawl, k = w.piece && C.movable(w.piece) ? w.piece.type : 'sofa'; $('#top').hidden = !on; bar.hidden = !on; document.body.classList.toggle('live', on); if (!on) return;
    field.disabled = !can; field.placeholder = can ? (innerWidth <= 420 ? `Paste a ${word(k)} link. See if it fits.` : `Paste a ${word(k)} link. See if it fits your ${w.room ? 'room' : 'house'}.`).replace(/a (?=[aeiou])/, 'an ') : 'Reading shop links is off on this server'; bar.classList.toggle('off', !can); bar.classList.toggle('ready', !!field.value.trim());
    if (job) { const [head, html] = words(job); title.textContent = ''; title.innerHTML = head; card.classList.toggle('bare-head', !head); set(body, html); }
  }
  const back = { // the buttons
    async keep() { const j = job, p = j.p; hands().settleTrial(); close(true); field.value = ''; paint(); tell(`Kept. The ${low(j.room)} has the ${C.inWords(p.name)} now.`, { ms: 4000 }); },
    async back() { const j = job; if (!j.step) return; j.step = null; await hands().takeBack(); close(); },
    async spot() { const j = job, s = j.spot; if (!s || j.moving) return; j.moving = true; j.moved = !!j.old; j.it = s.at; await put(j, s.room, j.old ? [[j.old.id, s.at.id]] : []); j.moving = false; },
    other() { const j = job; j.want = null; judge(j, { room: j.other }); }, room(b) { const j = job, r = C.findRoom(at().house, b.dataset.id)?.room; if (r) judge(j, { room: r }); },
    unlock() { const j = job; for (const i of C.group(j.room, j.old.id).items) i.locked = false; judge(j); },
    another() { close(); field.value = ''; paint(); field.focus({ preventScroll: true }); }, type() { state(job, 'size'); $('input', body)?.focus({ preventScroll: true }); },
    async fix() { const j = job; view().right(); if (j.step) { j.step = null; await hands().takeBack(); if (!now(j)) return; } j.fixing = true; j.was = j.old?.id || j.want; state(j, 'size'); $('input', body)?.focus({ preventScroll: true }); }, close() { close(); },
  };
  async function sizes(f) {
    const j = job, say = (t) => { const e = $('.bad', f); e.textContent = t; e.hidden = false; }, k = unit === 'in' ? .0254 : .01, o = {}, type = f.type.value; for (const n of ['w', 'd', 'h']) { o[n] = Math.round(parseFloat(f[n].value.replace(',', '.')) * k * 1e4) / 1e4; if (!(o[n] > 0)) { say('Give all three as numbers.'); return f[n].focus(); } if (o[n] > 6) { say(`That is over 6 metres. Is it in ${unit === 'in' ? 'cm' : 'inches'}?`); return f[n].focus(); } }
    if (!type) { say('Say what it is, so we know what it would replace.'); return f.type.focus(); } const go = $('[type=submit]', f); go.textContent = 'Checking'; go.disabled = true; j.sent = true; j.got = false; j.want ??= j.was;
    try { const r = await live.size(j.id, { type, ...o }); if (!now(j)) return; if (!r?.ok) throw Object.assign(new Error('refused'), { said: r?.message }); j.p = { ...(j.p || { sku: 'link-' + j.id, name: `${word(type)[0].toUpperCase()}${word(type).slice(1)} from a shop`, price: null, currency: 'USD', color: '#b9aea4', url: j.url, shop: new URL(j.url).hostname.replace(/^www\./, '') }), type, ...o, sizeFrom: 'you' }; if (!j.got) { j.sent = j.fixing = false; judge(j); } }
    catch (e) { if (!now(j)) return; j.sent = false; go.disabled = false; go.textContent = 'See if it fits'; say(e.said || 'The server can’t be reached. Try again.'); }
  }
  function close(quiet) { const j = job; if (!j) return; job = null; clearTimeout(j.late); j.stop?.(); view()?.right?.(); if (j.step) hands()?.settleTrial(); if (!quiet) draw(); } // a piece that is being tried stays, as everywhere else

  // ---------- presses and keys ----------
  bar.addEventListener('submit', ask); field.addEventListener('input', () => bar.classList.toggle('ready', !!field.value.trim())); field.addEventListener('focus', () => field.select());
  field.addEventListener('paste', () => setTimeout(() => { if (address(field.value) && !busy()) bar.requestSubmit(); })); // a whole link was pasted: that is the question
  card.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b || !job) return; if (b.dataset.link) return void back[b.dataset.link](b); if (b.dataset.unit && b.dataset.unit !== unit) { const f = $('#sizes'), k = b.dataset.unit === 'in' ? 1 / 2.54 : 2.54; unit = b.dataset.unit; try { localStorage.setItem('unit', unit); } catch {} for (const n of ['w', 'd', 'h']) { const v = parseFloat(f[n].value.replace(',', '.')); if (v) f[n].value = Math.round(v * k * 10) / 10; } for (const o of f.querySelectorAll('[data-unit]')) o.setAttribute('aria-pressed', String(o.dataset.unit === unit)); } });
  card.addEventListener('focusin', (e) => keys(e.target.matches('.dims input'))); card.addEventListener('focusout', (e) => { if (!e.relatedTarget?.matches?.('.dims input')) setTimeout(() => { if (!card.contains(document.activeElement) || !document.activeElement.matches('.dims input')) keys(false); }); });
  card.addEventListener('paste', (e) => { const f = e.target.closest('#sizes'), t = f && e.target.matches('.dims input') && three(e.clipboardData.getData('text')); if (!t) return; e.preventDefault(); if (t.unit && t.unit !== unit) $(`[data-unit="${t.unit}"]`, f).click(); ['w', 'd', 'h'].forEach((n, k) => { f[n].value = Math.round(t.v[k] * 10) / 10; }); $('[type=submit]', f).focus({ preventScroll: true }); });
  card.addEventListener('submit', (e) => { e.preventDefault(); sizes(e.target); });
  addEventListener('keydown', (e) => { if (e.key !== 'Escape') return; if (e.target === field) { e.stopImmediatePropagation(); field.blur(); } else if (job && !dock.menuOpen && !view()?.held && $('#sharecard').hidden && $('#lampline').hidden) { e.preventDefault(); e.stopImmediatePropagation(); close(); } }, true);

  return {
    get card() { return !!job; }, get stage() { return job?.state || ''; }, paint, close,
    // before anything is drawn: the visitor went somewhere else, or the step was undone
    heed() { const w = at(), j = job; if (!j) return; if (w.away || (j.room && !j.going && ['fits', 'no', 'none', 'locked', 'size'].includes(j.state) && (w.room?.id !== j.room.id || !C.findRoom(w.house, j.room.id)))) return close(true); if (j.step && hands()?.trial !== j.step && ['fits'].includes(j.state)) { j.step = null; close(true); } },
    changed(roomId) { const j = job; if (j && j.state === 'no' && j.room.id === roomId) { view().right(); j.old && j.room.items.some((i) => i.id === j.old.id) ? judge(j) : (j.want = null, judge(j)); } }, // someone else moved something meanwhile
    focus() { field.focus({ preventScroll: true }); if (innerWidth < 1024) bar.scrollIntoView?.({ block: 'nearest' }); bar.classList.remove('ping'); void bar.offsetWidth; bar.classList.add('ping'); }, tried: (id) => job?.state === 'fits' && job.it.id === id,
  };
}
