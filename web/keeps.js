// One card, for two things that are kept: what Ask remembers about this household (Supermemory), and "My houses", for whoever signed in (WorkOS).
// Neither is there without its key on the server, and nothing here is needed to use a house.
const $ = (s, el = document) => el.querySelector(s), guarded = (f) => { try { return f(); } catch { return null; } };

export function createKeeps({ live, at, start, dock, esc, hush = () => {}, other = () => {} }) {
  const card = $('#keepcard'), line = $('#lmem'), entry = $('#my-houses'); let open = '', epoch = 0, said = '', bad = false, busy = false, memories = null, asking = false, houses = null, signed = false;
  const account = () => import('./account.js'), mine = () => !!live.slug && live.house === at().house, BROKE = 'That didn’t work. Check the connection and try again.';
  const button = (does, words, more = '') => `<button class="btn${more}" data-keep="${does}"${busy ? ' disabled' : ''}>${words}</button>`;

  function memory() {
    const list = memories?.length ? `<ul>${memories.map((m) => `<li><span class="mem">${esc(m)}</span></li>`).join('')}</ul>` : memories ? '<p>Nothing yet. Tell Ask something that stays true, like “We have a cat, so no glass tables”. It takes a moment to show up here.</p>' : '';
    return `<b>What Ask remembers</b><p>Supermemory, another company, keeps the requests typed or spoken to Ask in this house, and picks out what may help next time. Everyone who can edit this house shares them.</p>${list}${asking ? `<p><b>Clear all of it?</b> The requests and everything learned from them are deleted. It can’t be undone.</p><div class="two">${button('no', 'Keep')}${button('forget', 'Clear', ' main')}</div>` : memories?.length ? `<div class="two">${button('clear', 'Clear what it remembers')}</div>` : ''}`;
  }
  function account_() {
    if (!signed) return `<b>My houses</b><p>Sign in to find your houses again on another device. Every link works without it, as before.</p><div class="two">${button('in', 'Sign in', ' main')}</div><p class="small">WorkOS handles the sign-in. HouseOS stores your WorkOS id and the houses you keep, not your name or email address.</p>`;
    const here = mine() ? houses?.find((h) => h.slug === live.slug) : null, look = at().look;
    const list = houses?.length ? `<ul>${houses.map((h) => `<li>${!h.slug ? '<span class="mem">A house whose edit link was replaced</span>' : h === here ? `<span class="mem"><b>${esc(h.name)}</b> · open now</span>` : `<a class="mem" href="${esc(`${location.pathname}?house=${encodeURIComponent(h.slug)}`)}">${esc(h.name)}</a>`}<button class="btn" data-keep="drop" data-id="${esc(h.id)}" aria-label="Remove ${esc(h.name || 'this house')} from my houses"${busy ? ' disabled' : ''}>Remove</button></li>`).join('')}</ul>` : houses ? '<p>No houses kept yet.</p>' : '';
    return `<b>My houses</b>${list}${look ? '<p>This link can only look, so this house can’t be kept with it.</p>' : houses && !here ? `<p>Keeping a house saves its edit link in your account.</p>` : ''}<div class="two">${button('out', 'Sign out')}${!look && houses && !here ? button('keep', 'Keep this house', ' main') : ''}</div>`;
  }
  function paint() {
    const on = !!live.status.memory && !at().look, can = !!live.status.workos; line.hidden = !on; entry.hidden = !can; if (!open) return; if ((open === 'memory' && !on) || (open === 'houses' && !can)) return shut();
    const html = `${open === 'memory' ? memory() : account_()}<p class="${bad ? 'no' : ''}" id="keep-said" role="status">${esc(said)}</p><button class="x" data-keep="close" aria-label="Close"><svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5.5 5.5l9 9M14.5 5.5l-9 9"/></svg></button>`;
    if (card._h === html) return; const had = card.contains(document.activeElement), was = document.activeElement?.dataset?.keep; card._h = html; card.innerHTML = html; if (had) (($(`[data-keep="${was}"]:not(:disabled)`, card)) || card).focus({ preventScroll: true });
  }
  const say = (words = '', no = false) => { said = words; bad = no; paint(); };
  // One thing at a time, and an answer that comes after the card was closed is not shown
  async function run(words, f) { if (busy) return; const turn = ++epoch; busy = true; say(words); try { await f(() => turn === epoch && !!open); } catch (e) { console.warn(e.message); if (turn === epoch) { said = e.said || BROKE; bad = true; } } finally { if (turn === epoch) { busy = false; paint(); } } }
  const answer = (a) => { if (a?.ok) return a; if (a?.kind === 'account') { signed = false; houses = null; account().then((m) => m.mark(false)); } throw Object.assign(new Error('refused'), { said: a?.message }); };

  function show(what) { if (open === what) return shut(true); other(); open = what; ++epoch; busy = asking = false; said = ''; bad = false; memories = houses = null; card._h = ''; card.hidden = false; card.setAttribute('aria-label', what === 'memory' ? 'What Ask remembers' : 'My houses'); paint(); card.focus({ preventScroll: true }); if (what === 'memory') load(); else visit(); }
  function shut(back) { if (!open) return; ++epoch; busy = false; const had = card.contains(document.activeElement), by = $(open === 'memory' ? '#orb' : '#which'); open = ''; card.hidden = true; if (back || had) by?.focus({ preventScroll: true }); }
  const load = () => (mine() ? run('Looking.', async (still) => { const a = answer(await live.memories()); if (still()) { memories = a.memories; hush(...memories); said = ''; } }) : (memories = [], paint()));
  const token = async () => { const t = await (await account()).token(live.status.workos); signed = !!t; if (!t) houses = null; return t; };
  const visit = () => run('', async (still) => { signed = guarded(() => localStorage.getItem('houseos-signed-in')) === '1'; if (!signed) return; say('Opening your houses.'); const t = await token(); if (!t) { said = 'You were signed out.'; return; } const a = answer(await live.myHouses(t)); hush(...a.houses.map((h) => h.slug)); if (still()) { houses = a.houses; said = ''; } });

  const DOES = {
    close: () => shut(true), clear: () => { asking = true; say(); $('[data-keep="no"]', card)?.focus({ preventScroll: true }); }, no: () => { asking = false; say(); $('[data-keep="clear"]', card)?.focus({ preventScroll: true }); },
    forget: () => run('Clearing.', async (still) => { asking = false; const a = await live.forget(); if (!still()) return; memories = a?.ok || a?.kind === 'failed' ? [] : memories; answer(a); said = 'Cleared. Ask starts afresh.'; }),
    in: () => run('Opening WorkOS.', async () => { if (start.changed) await live.ensure(); await (await account()).signIn(live.status.workos); }), // the page is left for a moment: what was changed in a house without a link is saved first, and is there again afterwards
    out: () => run('Signing out.', async () => { await (await account()).signOut(live.status.workos); signed = false; houses = null; said = 'Signed out. Your links still work.'; }),
    keep: () => run('Keeping this house.', async (still) => { await live.ensure(); const t = await token(); if (!t) return; answer(await live.keepHouse(t)); const a = answer(await live.myHouses(t)); if (still()) { houses = a.houses; said = 'Kept. Sign in on another device to open it there.'; } }),
    drop: (b) => run('Removing it.', async (still) => { const t = await token(); if (!t) return; answer(await live.dropHouse(t, b.dataset.id)); if (still()) { houses = houses.filter((h) => h.id !== b.dataset.id); said = 'Removed from your account. The house and its links are still there.'; } }),
  };
  card.addEventListener('click', (e) => { const b = e.target.closest('[data-keep]'); if (b && (!busy || b.dataset.keep === 'close')) DOES[b.dataset.keep](b); });
  $('button', line).addEventListener('click', () => show('memory')); entry.addEventListener('click', () => { dock.quiet(); show('houses'); });
  document.addEventListener('pointerdown', (e) => { if (open && !e.target.closest('#keepcard, #lmem, #my-houses')) shut(); }, true); addEventListener('keydown', (e) => { if (e.key === 'Escape' && open) { e.preventDefault(); e.stopImmediatePropagation(); shut(true); } }, true);
  addEventListener('pageshow', (e) => { if (e.persisted) { ++epoch; busy = false; say(); } }); // back from WorkOS without signing in
  return { paint, shut, get open() { return !!open; }, returned() { if (guarded(() => sessionStorage.getItem('houseos-show-houses')) && live.status.workos) { guarded(() => sessionStorage.removeItem('houseos-show-houses')); show('houses'); } } };
}
