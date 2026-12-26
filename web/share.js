// "Share this house": the button, its small card with the link, who else is here, and the page's one notice. Nobody has an account: a person is a
// name and a small face on their own colour, by the button and on the piece they have picked. Both can be changed in the card, and this browser remembers them.
import { FACES } from './live.js';
const $ = (s, el = document) => el.querySelector(s), still = matchMedia('(prefers-reduced-motion: reduce)').matches;

export function createShare({ live, at, view, dock, esc, C }) {
  const button = $('#share'), card = $('#sharecard'), link = $('#sharelink'), copy = $('#copy'), said = $('#share-said'), who = $('#who'), list = $('#people'), kinds = $('#sharekind'), told = $('#told'), tags = $('#others'); const came = /[?&]house=/.test(location.search); let open = false, state = '', kind = 'edit', made = '', retry = null, timer = 0, act = null, shown = '', copied = 0, epoch = 0, confirming = false;
  const text = $('#share-text'); // opens a chat that already knows this house (convex/chats.ts). Only for who can edit, as each link sent there is added to the house
  const replace = $('#replace-view'), startReplace = $('#replace-view-start'), confirmReplace = $('#replace-view-confirm'), cancelReplace = $('#replace-view-cancel'), goReplace = $('#replace-view-go');
  const replaceEdit = $('#replace-edit'), startEdit = $('#replace-edit-start'), readyEdit = $('#replace-edit-ready'), nextEdit = $('#replacement-edit-link'), copyEdit = $('#copy-edit-link'), openEdit = $('#open-edit-link'), cancelEdit = $('#cancel-edit-link'), finishEdit = $('#replace-edit-finish'), finishEditButton = $('#finish-edit-link'); let madeEdit = '';
  // A house gets a link of its own to have a shop's page read. Until someone asks for that link, or comes in by it, nothing has been shared
  const OWN = 'house-link-unshared', mem = (f) => { try { return f(); } catch { return null; } }; let given = ''; const share = () => { given = live.slug; mem(() => localStorage.getItem(OWN) === given && localStorage.removeItem(OWN)); }, shared = (people) => given === live.slug || people.length > 0 || (mem(() => localStorage.getItem(OWN)) ?? unshared) !== live.slug; let unshared = '';
  const say = (t, bad = false) => { said.textContent = t; said.classList.toggle('no', bad); };
  // Two links to one house: one can edit, one can only look. Whoever came by the second has only that one to give on
  const only = () => live.locked(at().house), address = () => (kind === 'look' && !only() ? made : live.link()), can = () => (only() || kind === 'look' ? 'look at this house, but not change it' : 'see this house and change it');
  const early = async (link) => { try { if (window.ClipboardItem && navigator.clipboard?.write) { await navigator.clipboard.write([new ClipboardItem({ 'text/plain': link.then((t) => new Blob([t], { type: 'text/plain' })) })]); return true; } } catch {} return false; }; // asked for while the press still counts, or Safari says no
  async function choose(to) {
    if (state === 'saving' || (to === kind && state === 'ready')) return; const turn = ++epoch; confirming = false; kind = to; if (to === 'edit') { state = 'ready'; paint(); return put(); }
    state = 'saving'; say('Making a link that can only look.'); paint(); const next = live.viewLink(), done = await early(next); try { const got = await next; if (!open || turn !== epoch) return; made = got; } catch (e) { if (!open || turn !== epoch) return; state = 'failed'; retry = () => choose('look'); say(e.said || 'The link could not be made. Check the connection and try again.', true); return paint(); }
    state = 'ready'; paint(); if (done) ok(); else put();
  }
  async function press(keyboard = false, me = false) { // me: opened to pick a name, so nothing is copied
    if (open) return shut(true); const turn = ++epoch; open = true; kind = 'edit'; confirming = false; madeEdit = ''; retry = null; if (only()) tell(null); // on a phone the notice would lie over the card
    card.hidden = false; button.setAttribute('aria-expanded', 'true'); if (keyboard) card.focus({ preventScroll: true }); dock.quiet(); if (live.slug && live.house === at().house) { share(); state = 'ready'; say(''); paint(); if (me) { myName.focus({ preventScroll: true }); return; } return put(); }
    state = 'saving'; say('Making a private link for this house.'); paint(); const next = live.ensure().then((s) => live.link(s)), done = await early(next);
    try { await next; } catch (e) { if (!open || turn !== epoch) return; state = 'failed'; say(e.said || 'The house could not be saved. Check the connection and try again.', true); return paint(); }
    if (!open || turn !== epoch) return; share(); state = 'ready'; paint(); if (done) ok(); else put();
  }
  const ok = () => { say(`Link copied. Whoever has it can ${can()}.`); copy.textContent = 'Copied'; clearTimeout(copied); copied = setTimeout(() => { copy.textContent = 'Copy'; }, 2400); };
  async function put() { try { await navigator.clipboard.writeText(address()); ok(); } catch { say(`Copy the link above. Whoever has it can ${can()}.`); if (open) { link.focus({ preventScroll: true }); link.select(); } } }
  async function copyCurrent() {
    if (state === 'failed') return retry ? retry() : (open = false, press());
    if (state !== 'ready') return;
    if (kind !== 'look' || only()) return put();
    const turn = ++epoch; state = 'saving'; confirming = false; say('Getting the current view-only link.'); paint();
    const next = live.viewLink(), done = await early(next);
    try { const got = await next; if (!open || turn !== epoch) return; made = got; } catch (e) { if (!open || turn !== epoch) return; state = 'failed'; retry = () => choose('look'); say(e.said || 'Could not get the current link. Check the connection and try again.', true); return paint(); }
    state = 'ready'; paint(); if (done) ok(); else put();
  }
  function shut(back) { if (!open) return; ++epoch; confirming = false; const had = card.contains(document.activeElement); open = false; card.hidden = true; button.setAttribute('aria-expanded', 'false'); if (back || had) button.focus({ preventScroll: true }); }
  button.addEventListener('click', (event) => press(event.detail === 0)); copy.addEventListener('click', copyCurrent);
  startReplace.addEventListener('click', () => { confirming = true; paint(); cancelReplace.focus({ preventScroll: true }); });
  cancelReplace.addEventListener('click', () => { confirming = false; paint(); startReplace.focus({ preventScroll: true }); });
  goReplace.addEventListener('click', async () => {
    if (!confirming || state !== 'ready' || only() || kind !== 'look') return;
    const turn = ++epoch; confirming = false; state = 'saving'; say('Replacing the view-only link.'); paint();
    try { const got = await live.resetViewLink(); if (!open || turn !== epoch) return; made = got; state = 'ready'; paint(); say('View-only link replaced. Copy the new link to share it.'); copy.focus({ preventScroll: true }); }
    catch (e) { if (!open || turn !== epoch) return; state = 'failed'; retry = () => choose('look'); say(e.said || 'Could not confirm whether the link was replaced. Get the current link and try again.', true); paint(); copy.focus({ preventScroll: true }); }
  });
  startEdit.addEventListener('click', async () => {
    if (state !== 'ready' || only() || kind !== 'edit' || live.pendingEdit) return;
    const turn = ++epoch; state = 'saving'; say('Making a replacement edit link.'); paint();
    try { const got = await live.prepareEditLink(); if (!open || turn !== epoch) return; madeEdit = got; state = 'ready'; paint(); say('Open the replacement link to finish. The old link still works.'); nextEdit.focus({ preventScroll: true }); nextEdit.select(); }
    catch (e) { if (!open || turn !== epoch) return; state = 'ready'; say(e.said || 'The replacement link could not be made. Try again.', true); paint(); }
  });
  copyEdit.addEventListener('click', async () => { try { await navigator.clipboard.writeText(madeEdit); say('Replacement link copied. Open it to finish.'); } catch { nextEdit.focus({ preventScroll: true }); nextEdit.select(); say('Copy the replacement link above, then open it.'); } });
  cancelEdit.addEventListener('click', async () => {
    if (state !== 'ready' || !madeEdit || only() || kind !== 'edit' || live.pendingEdit) return;
    const turn = ++epoch; state = 'saving'; say('Cancelling the replacement.'); paint();
    try { await live.cancelEditLink(); if (!open || turn !== epoch) return; madeEdit = ''; state = 'ready'; paint(); say('Replacement cancelled. The old edit link still works.'); startEdit.focus({ preventScroll: true }); }
    catch (e) { if (!open || turn !== epoch) return; state = 'ready'; paint(); say(e.said || 'Could not confirm cancellation. Try again.', true); }
  });
  finishEditButton.addEventListener('click', async () => {
    if (state !== 'ready' || !live.pendingEdit || only() || kind !== 'edit') return;
    const turn = ++epoch; state = 'saving'; say('Finishing the replacement.'); paint();
    try { await live.finishEditLink(); if (!open || turn !== epoch) return; state = 'ready'; paint(); say('Edit link replaced. The old edit link no longer opens this house.'); copy.focus({ preventScroll: true }); }
    catch (e) { if (!open || turn !== epoch) return; state = 'ready'; paint(); say(e.said || 'Could not confirm replacement. This link remains usable; try again.', true); (live.pendingEdit ? finishEditButton : copy).focus({ preventScroll: true }); }
  });
  kinds.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) choose(b.dataset.link); }); link.addEventListener('focus', () => link.select());
  document.addEventListener('pointerdown', (e) => { if (open && !e.target.closest('#sharecard, #share')) shut(false); }, true); addEventListener('keydown', (e) => { if (e.key === 'Escape' && open) { e.preventDefault(); e.stopImmediatePropagation(); shut(true); } }, true);

  // ---------- the notice: one line, and sometimes one thing to do about it ----------
  // one that waits for an answer (ms: 0) comes back after one that passes. tell(''): away with it. tell(null): away with one that passes
  let stays = null; function tell(words, more = {}) {
    const { ms = 5000, label = '', act: does = null } = more; if (words === null) return void (timer && again()); clearTimeout(timer); timer = 0; act = does; told.hidden = !words; if (!words) { stays = null; return; } if (!ms) stays = [words, more];
    $('span', told).textContent = words; const b = $('.btn', told); b.hidden = !label; b.textContent = label; $('.x', told).hidden = ms > 0; if (!still) told.animate([{ opacity: 0, transform: 'translateY(-6px)' }, { opacity: 1, transform: 'none' }], { duration: 220, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' }); if (ms) timer = setTimeout(again, ms);
  }
  const again = () => (stays ? tell(...stays) : tell(''));
  $('.btn', told).addEventListener('click', () => { const f = act; tell(''); f?.(); }); $('.x', told).addEventListener('click', () => tell(''));

  // ---------- who I am ----------
  const FACE = { mom: 'Red glasses', dad: 'Moustache', kevin: 'Headphones', grandma: 'Silver bun', sister: 'Big grin', roommate: 'Beanie', friend: 'Big earrings', cat: 'Cat' }, face = (o) => `<i class="${o.face ? 'face' : ''}" style="--c:${o.colour}${o.face ? `;background-image:url(faces/${o.face}.jpg)` : ''}"></i>`;
  const row = $('#me'), myName = $('#myname'), faces = $('#faces'); faces.innerHTML = FACES.map((f) => `<button type="button" data-face="${f}" aria-pressed="false" aria-label="${FACE[f]}" title="${FACE[f]}" style="background-image:url(faces/${f}.jpg)"></button>`).join('');
  const named = () => { const name = myName.value.replace(/\s+/g, ' ').trim(); if (name && name !== live.self?.name) live.iam({ name }); else if (!name && live.self) myName.value = live.self.name; };
  myName.addEventListener('change', named); myName.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); named(); myName.blur(); } }); myName.addEventListener('focus', () => myName.select());
  faces.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { for (const o of faces.children) o.setAttribute('aria-pressed', String(o === b)); live.iam({ face: b.dataset.face }); } });
  let met = false; function meet() { // once, to someone who came by a link that can edit and has not picked yet
    const me = live.self; if (met || !me || !came || live.picked || open || !told.hidden) return; met = true; tell(`You’re ${me.name} here.`, { ms: 9000, label: 'Pick your name and face', act: () => press(true, true) });
  }
  // ---------- who is here ----------
  const spot = (o) => { const f = o.roomId && C.findRoom(at().house, o.roomId), r = f && f.room, i = r && o.pieceId && r.items.find((i) => i.id === o.pieceId); return !r ? 'Looking at the whole house' : i ? `${r.name}, at the ${C.inWords(i.name)}` : r.name; }, where = (o) => (!o.looking ? spot(o) : `Only looking · ${C.findRoom(at().house, o.roomId)?.room.name || 'whole house'}`);
  function paint() {
    const w = at(), mine = !!live.slug && live.house === w.house, people = mine ? live.people() : [], on = mine && shared(people), look = only(); if (live.revoked && open) shut(false); button.disabled = !!live.revoked; $('.t', button).textContent = live.revoked ? 'Link expired' : look ? 'View only' : on ? 'Shared' : 'Share this house'; button.classList.toggle('on', on); button.setAttribute('aria-label', live.revoked ? 'This link no longer opens the house' : on ? `${look ? 'View-only' : 'Shared'} house${people.length ? `. ${people.map((o) => o.name).join(', ')} ${people.length === 1 ? 'is' : 'are'} here too` : ''}. Show the link` : 'Share this house');
    const html = people.slice(0, 3).map(face).join('') + (people.length ? `<b>${people.length === 1 ? esc(people[0].name) + (people[0].looking ? ' is looking' : ' is here') : `${people.length} others here`}</b>` : ''); if (who._h !== html) { who._h = html; who.innerHTML = html; }
    if (open) { $('b', card).textContent = look ? 'This link is view-only' : 'Share this house'; kinds.hidden = look || !(state === 'ready' || kind === 'look'); for (const b of kinds.children) b.setAttribute('aria-pressed', String(b.dataset.link === kind)); link.hidden = copy.hidden = state !== 'ready'; if (state === 'failed') { copy.hidden = false; copy.textContent = 'Try again'; } else if (copy.textContent === 'Try again') copy.textContent = 'Copy'; if (state === 'ready') link.value = address(); const bot = live.status.telegram; text.hidden = !bot || look || kind !== 'edit' || state !== 'ready'; if (!text.hidden) text.href = `https://t.me/${bot}?start=${live.slug}`; replace.hidden = look || kind !== 'look' || state !== 'ready'; startReplace.hidden = confirming; confirmReplace.hidden = !confirming; replaceEdit.hidden = look || kind !== 'edit' || state !== 'ready'; startEdit.hidden = !!madeEdit || live.pendingEdit; readyEdit.hidden = !madeEdit || live.pendingEdit; finishEdit.hidden = !live.pendingEdit; nextEdit.value = madeEdit; openEdit.href = madeEdit || '#'; const l = people.map((o) => `<li>${face(o)}<b>${esc(o.name)}</b><span>${esc(where(o))}</span></li>`).join(''); if (list._h !== l) { list._h = l; list.innerHTML = l; } }
    { const me = w.house === live.house ? live.self : null; row.hidden = !open || !me || state !== 'ready'; if (open && me) { if (document.activeElement !== myName) myName.value = me.name; for (const b of faces.children) b.setAttribute('aria-pressed', String(b.dataset.face === me.face)); } } if (w.house === live.house && !look) meet();
    // the piece someone else has picked, in this room: their name rides on it
    const here = w.level === 'room' && w.room ? people.filter((o) => o.roomId === w.room.id && o.pieceId && w.room.items.some((i) => i.id === o.pieceId)) : [], key = here.map((o) => o.visitor + o.name + o.face + o.pieceId + o.looking).join(); if (key !== shown) { shown = key; tags.innerHTML = here.map((o) => `<span class="other" data-id="${esc(o.pieceId)}">${face(o)}${esc(o.name)}${o.looking ? ', looking' : ''}</span>`).join(''); } place();
  }
  function place() { // in the house's own frames, and once when the names change
    if (!shown) return; const v = view(); for (const t of tags.children) { try { const [x, y] = v.whereIs(t.dataset.id, 1); t.style.transform = `translate(${Math.round(x)}px, ${Math.round(Math.max(60, y - 12))}px) translate(-50%, -100%)`; t.hidden = false; } catch { t.hidden = true; } }
  }
  return { paint, place, tell, made() { unshared = live.slug; mem(() => localStorage.setItem(OWN, live.slug)); }, // the house just got its link, for the server's sake
    get open() { return open; }, shut };
}
