// The shared house: the only file that talks to Convex (docs/build-break.md has the contract). It finds the address, loads the client, saves
// each room as it changes, brings in what other people change, says who is here, reads a shop's link and passes a request to Ask.
// With no address it stays off and the page works as it does without it. It draws nothing itself: it tells home.js, which draws.
const C = window.Core, wait = (ms) => new Promise((ok) => setTimeout(ok, ms)), guarded = (f) => { try { return f(); } catch { return null; } };
export const FACES = ['mom', 'dad', 'kevin', 'grandma', 'sister', 'roommate', 'friend', 'cat']; // web/faces/<name>.jpg, and the same list in convex/presence.ts
const BEAT = 10000, local = (h) => ['localhost', '127.0.0.1', '[::1]'].includes(h);
export const slugIn = (search) => { const s = new URLSearchParams(search).get('house') || ''; return /^[\w-]{16,100}$/.test(s) ? s : ''; }; // the workbench uses ?house=sample and ?house=mine for its own two
export const brokenIn = (search) => { const s = new URLSearchParams(search).get('house'); return s !== null && !/^(sample|mine)$/.test(s) && !slugIn(search); }; // a link to a house that lost its end on the way
const address = (u) => guarded(() => { const a = new URL(u); return a.protocol === 'https:' || (a.protocol === 'http:' && local(a.hostname)) ? a.origin : null; });
const later = (p, ms, why = 'slow') => Promise.race([p, wait(ms).then(() => { throw new Error(why); })]);
// A random id of our own, kept in this browser. It is a secret between this browser and the server: other people see another one.
const visitor = guarded(() => localStorage.getItem('house-visitor')) || (() => { const id = [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join(''); guarded(() => localStorage.setItem('house-visitor', id)); return id; })();

// draw(): the page again. now(): { house, view } in view. took(slug): the house in view has become the shared one. tell(words, more): the page's one notice.
// started(status, lib): the server answered for the first time. hush(words...): never let these reach an error report
export function createLive({ draw, now, took, tell, started = () => {}, hush = () => {} }) {
  let lib = null, client = null, status = null, joining = null, making = null, slug = '', house = null, view = () => null, rooms = new Map(), others = [], me = '', products = new Map(), stops = [], away = false, told = '', look = false, revoked = false, pendingEdit = false;
  const fn = (name) => name.split('.').reduce((a, k) => a[k], lib.anyApi), call = (kind, name, args) => client[kind](fn(name), args), watch = (name, args, cb, no) => { const stop = client.onUpdate(fn(name), args, cb, (e) => { console.warn(name, e.message); no?.(e); }); let on = true; return () => { if (on) { on = false; stop(); } }; }; // stopped once: the client throws at a second time

  // ---------- the way there ----------
  let looking = null, there = false, api = false; const locate = () => (looking ??= find().then((a) => { there = !!a; return a; })); // asked once, while the house loads, so the field for a link is there with the first picture
  async function find() {
    try { const r = await fetch('live.json', { cache: 'no-store' }), j = r.ok ? await r.json() : {}; api = j.api === true; const a = address(j.convexUrl); if (a) return a; } catch {}
    if (!/\.convex\.site$/.test(location.hostname)) return null; // served by Convex itself: it says where it is
    try { return address((await (await fetch('/api/health')).json()).convex); } catch { return null; }
  }
  const join = () => (joining ??= (async () => {
    const at = await locate(); if (!at) return false; lib = await import('./vendor/live.js'); client = new lib.ConvexClient(at); client.subscribeToConnectionState?.(connection);
    return true;
  })().catch((e) => { console.warn(e); joining = null; return false; }));
  async function start() { if (!await join() || status) return !!status; return new Promise((ok) => { watch('status.get', {}, (s) => { const first = !status; status = s || {}; if (first) { ok(true); started(status, lib); } draw(); }, () => ok(false)); }); }
  let down = 0; function connection(s) { // a blink says nothing; three seconds do, and only while there is something that is not saved
    const off = !s.isWebSocketConnected; if (off === away) return; away = off; clearTimeout(down); if (off) down = setTimeout(() => { if (away && slug) { told = 'off'; tell(look ? 'Not connected. What others change shows up when the connection is back.' : 'Not connected. What you change stays here, and is saved when the connection is back.', { ms: 0 }); } }, 3000); else { if (told === 'off') { told = ''; tell(''); tell('Connected again.', { ms: 2400 }); } poke(); }
  }

  // ---------- one house ----------
  const flat = (h) => ({ version: 2, name: h.name, floors: h.floors.map((f) => ({ id: f.id, name: f.name, rooms: f.rooms.map((r) => ({ ...C.clone(r), fittings: C.clone(r.fittings || []) })) })) });
  async function open(at) { // → a Core house, or null when there is none behind the link. Throws when nobody answers
    hush(at); if (!await later(join(), 9000)) throw new Error('off'); const first = await later(new Promise((ok, no) => { const stop = watch('houses.get', { slug: at }, (d) => { ok({ d, stop }); if (slug === at) heard(d); }, no); }), 12000);
    if (!first.d) { first.stop(); return null; } house = C.openHouse(first.d.house); attach(at, first.d.versions, house, first.stop, first.d.canEdit === false, first.d.pendingEdit === true); return house;
  }
  // Ceiling is shared room metadata, not part of furniture undo history.
  const holds = (r) => ({ ...C.holds(r), ceiling: r.ceiling ?? null });
  function attach(at, versions, h, stop, only = false, pending = false) { // only: this link is only for looking. The server refuses everything else by itself; the page just doesn't offer it
    leave(); slug = at; look = only; pendingEdit = pending; hush(at); house = h; view = () => now(at)?.view || null; rooms = new Map(C.roomsOf(h).map((r) => [r.id, { r, v: versions?.[r.id] ?? 0, base: holds(r), latest: null, on: false, more: false, refused: null, wait: -1 }])); stops.push(stop); follow();
  }
  function leave() { stops.splice(0).forEach((f) => f()); clearInterval(beating); others = []; me = ''; products = new Map(); slug = ''; look = false; revoked = false; pendingEdit = false; }
  // The house in view gets a link of its own, if it has none. Whatever needs the server asks for this first.
  async function ensure() {
    const n = now(); if (slug && n.house === house) { if (look || revoked) throw Object.assign(new Error('look'), { said: revoked ? 'This link no longer opens the house.' : 'This link is only for looking.' }); return slug; } if (making) return making;
    return (making = (async () => {
      if (!await later(start(), 12000)) throw new Error('off'); const h = n.house, sent = flat(h), was = C.roomsOf(sent).map((r) => holds(r)), made = await later(call('mutation', 'houses.create', { house: sent, visitor }), 15000); if (!made?.ok) throw Object.assign(new Error('refused'), { said: made?.message }); const at = made.slug; let first = null;
      const stop = watch('houses.get', { slug: at }, (d) => { if (slug === at) heard(d); else first = d; }); attach(at, {}, h, stop); C.roomsOf(sent).forEach((r, k) => { const rm = rooms.get(r.id); if (rm) { rm.base = was[k]; rm.v = -1; } }); // the first answer brings the versions
      if (first) heard(first); took(at, h); return at;
    })().finally(() => { making = null; }));
  }

  const link = (at = slug) => `${location.origin}${location.pathname}?house=${at}`, locked = (h) => (look || revoked) && !!slug && h === house;
  async function viewAddress(action) { const s = await ensure(), a = await later(call('mutation', action, { slug: s }), 15000); if (!a?.ok) throw Object.assign(new Error('refused'), { said: a?.message }); hush(a.viewSlug); return link(a.viewSlug); }
  const viewLink = () => viewAddress('houses.viewLink'), resetViewLink = () => viewAddress('houses.resetViewLink');
  async function prepareEditLink() { const s = await ensure(), a = await later(call('mutation', 'houses.prepareEditLink', { slug: s }), 15000); if (!a?.ok) throw Object.assign(new Error('refused'), { said: a?.message }); hush(a.editSlug); return link(a.editSlug); }
  async function cancelEditLink() { const s = await ensure(), a = await later(call('mutation', 'houses.cancelEditLink', { slug: s }), 15000); if (!a?.ok) throw Object.assign(new Error('refused'), { said: a?.message }); }
  async function finishEditLink() { const s = await ensure(), a = await later(call('mutation', 'houses.finishEditLink', { slug: s }), 15000); if (!a?.ok) throw Object.assign(new Error('refused'), { said: a?.message }); pendingEdit = false; draw(); }

  // ---------- each room: what is here, what the server has, and what to do about the difference ----------
  function heard(d) {
    if (!d) { if (!revoked) { revoked = true; tell(look ? 'This view-only link no longer opens the house. What you already saw remains here, but new changes will not appear.' : 'This edit link no longer opens the house. Unsaved changes remain in this window but cannot be saved. Ask for the new edit link.', { ms: 0 }); draw(); } return; } if (pendingEdit !== (d.pendingEdit === true)) { pendingEdit = d.pendingEdit === true; draw(); } let h; try { h = C.openHouse(d.house); } catch (e) { console.warn(e); return; }
    for (const r of C.roomsOf(h)) { const rm = rooms.get(r.id), v = d.versions?.[r.id]; if (!rm || !(v >= 0)) continue; if (rm.v < 0) rm.v = v; else if (v > rm.v) rm.latest = { v, state: holds(r) }; }
    poke();
  }
  const poke = () => { if (slug && !revoked) for (const rm of rooms.values()) run(rm); }; // called on every draw: a room that is as it was costs a comparison
  const engaged = (rm, asking) => !!hands()?.engaged(rm.r.id, asking), hands = () => view()?.arranger, dirty = (rm) => !C.sameRoom(rm.base, holds(rm.r));
  async function run(rm, asking = false) {
    if (rm.on) { rm.more = true; return rm.done; } if (!(rm.latest?.v > rm.v) && !dirty(rm)) return; rm.on = true; const at = slug;
    rm.done = (async () => { try { do { rm.more = false; await round(rm, asking); } while (rm.more && slug === at); } catch (e) { console.warn(e); setTimeout(poke, 4000); } finally { rm.on = false; } })(); return rm.done;
  }
  async function round(rm, asking) {
    if (engaged(rm, asking)) return; const { r } = rm; // in the hand, on trial or waiting for Ask: the next draw asks again
    if (rm.latest && rm.latest.v > rm.v) {
      const { v, state: theirs } = rm.latest, mine = holds(r), changed = !C.sameRoom(rm.base, mine); let { room: next, clashes } = C.merge(rm.base, mine, theirs), clash = clashes.length > 0;
      if (changed && !clash && C.check({ ...r, ...next }, { baseline: { ...r, ...theirs } }).length) { clash = true; next = theirs; } // each is fine alone, the two together are not
      if (!await adopt(r, next, mine, asking)) { rm.more = !engaged(rm, asking); return; } rm.v = v; rm.base = theirs; rm.refused = null;
      if (clash) tell(`${who(r.id)} changed the ${low(r)} at the same moment. Theirs is showing.`, { ms: 0, label: 'Use mine', act: () => insist(rm, mine) }); draw();
    }
    if (look || revoked || !dirty(rm) || rm.v < 0 || rm.wait === rm.v) return; const sent = holds(r); if (rm.refused && C.sameRoom(rm.refused, sent)) return;
    const a = await call('mutation', 'rooms.save', { slug, roomId: r.id, items: sent.items, fittings: sent.fittings, wall: sent.wall, floor: sent.floor, ceiling: sent.ceiling, baseVersion: rm.v, visitor });
    if (a?.ok) { rm.v = Math.max(rm.v, a.version); rm.base = sent; rm.refused = null; rm.more = true; return; }
    if (a?.kind === 'stale') { if (rm.latest?.v > rm.v) rm.more = true; else { rm.wait = rm.v; setTimeout(() => { if (rm.wait === rm.v) { rm.wait = -1; poke(); } }, 5000); } return; } // theirs is on its way to us
    rm.refused = sent; if (a?.kind === 'busy') { setTimeout(() => { rm.refused = null; poke(); }, 6000); return; }
    tell(`Your last change to the ${low(r)} is here but not saved. ${a?.message || 'The server refused it.'}`, { ms: 0, label: 'Go back to the saved room', act: async () => { await adopt(r, rm.base, holds(r)); draw(); } });
  }
  async function insist(rm, mine) { const { r } = rm, cur = holds(r); let next = C.merge(rm.base, mine, cur, 'mine').room; if (C.check({ ...r, ...next }, { baseline: { ...r, ...cur } }).length) next = mine; await adopt(r, next, cur); draw(); }
  // The room as it stands becomes `next`, played as a change and not as a jump. False: something moved meanwhile, look again.
  function pairs(from, to) { const left = new Set(from.items.map((i) => i.id)), came = to.items.filter((i) => !left.has(i.id)), kept = new Set(to.items.map((i) => i.id)), gone = from.items.filter((i) => !kept.has(i.id)), out = []; for (const i of came) { const k = gone.findIndex((o) => o.type === i.type && Math.hypot(o.x - i.x, o.z - i.z) < 1); if (k >= 0) out.push([gone.splice(k, 1)[0].id, i.id]); } return out; }
  async function adopt(r, next, cur, asking) {
    if (C.sameRoom(cur, next)) return true; const V = view(), ps = pairs(cur, next); if (!V?.arranger) { Object.assign(r, C.clone(next)); return true; }
    await V.prepare(r.id, next, ps); if (V.arranger.engaged(r.id, asking) || !C.sameRoom(holds(r), cur)) return false;
    V.arranger.moved(r.id, (was) => { const merged = C.merge(cur, was, next, 'mine').room; delete merged.ceiling; return merged; }); V.drawnAs(r.id); Object.assign(r, C.clone(next)); V.become(r.id, ps, { now: V !== now().view }); V.arranger.resync(r); return true;
  }
  const low = (r) => r.name.toLowerCase(), who = (id) => { const l = people().filter((o) => o.roomId === id && !o.looking); return l.length === 1 ? l[0].name : 'Someone else'; };

  // ---------- who else is here ----------
  // What this browser calls itself, kept here and sent with every beat: no account, and nothing is sent before there is a shared house
  const ME = 'house-me', kept = guarded(() => JSON.parse(localStorage.getItem(ME))) || {}, self = { ...(typeof kept.name === 'string' && kept.name.trim() ? { name: kept.name.trim().slice(0, 20) } : {}), ...(FACES.includes(kept.face) ? { face: kept.face } : {}) }; hush(self.name);
  async function iam(more) { Object.assign(self, more); hush(self.name); guarded(() => localStorage.setItem(ME, JSON.stringify(self))); await beat(); }
  let beating = 0, spot = '', soon = 0; const people = () => (me ? others.filter((o) => o.visitor !== me) : []); // until the server has said which one we are, nobody is shown
  async function beat() { if (!slug || document.hidden) return; const [roomId, pieceId] = spot.split('|'); try { const a = await call('mutation', 'presence.beat', { slug, visitor, ...(roomId ? { roomId } : {}), ...(pieceId ? { pieceId } : {}), ...self }); if (a?.visitor && a.visitor !== me) { me = a.visitor; draw(); } } catch (e) { console.warn(e.message); } }
  function follow() {
    beat(); beating = setInterval(beat, BEAT); const s = slug, clean = (l) => (Array.isArray(l) ? l : []).slice(0, 30).map((o) => ({ visitor: String(o.visitor), name: String(o.name || 'Someone').slice(0, 24), face: FACES.includes(o.face) ? o.face : null, colour: /^#[0-9a-f]{6}$/i.test(o.colour) ? o.colour : '#d6e8ff', roomId: o.roomId || null, pieceId: o.pieceId || null, looking: o.looking === true }));
    stops.push(watch('presence.list', { slug: s }, (l) => { const n = clean(l); if (JSON.stringify(n) !== JSON.stringify(others)) { others = n; draw(); } })); stops.push(watch('products.list', { slug: s }, (l) => { products = new Map((Array.isArray(l) ? l : []).map(product).filter(Boolean).map((p) => [p.sku, p])); draw(); }));
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { beat(); poke(); } });
  function here(roomId, pieceId) { const at = `${roomId || ''}|${pieceId || ''}`; if (at === spot) return; spot = at; if (!slug) return; clearTimeout(soon); soon = setTimeout(beat, 200); }

  // ---------- a piece from a shop's page. Everything in it came from a page we do not know ----------
  const text = (v, n) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n), len = (v) => (typeof v === 'number' && v > 0 && v <= 6 ? v : null);
  // three numbers the page gave without saying which is which, as they stand there
  const UNITS = { mm: .001, cm: .01, m: 1, in: .0254, ft: .3048 }, loose = (l) => (Array.isArray(l?.n) && l.n.length === 3 && l.n.every((v) => typeof v === 'number' && v > 0 && v < 1e4) ? { text: text(l.text, 80), n: l.n, unit: Object.hasOwn(UNITS, l.unit) ? l.unit : null } : null);
  function product(p) {
    if (!p || !/^link-[\w-]{1,80}$/.test(p.sku || '')) return null; const url = guarded(() => { const u = new URL(p.url); return u.protocol === 'https:' ? u.href : ''; }) || '', o = { sku: p.sku, name: text(p.name, 60) || 'A piece from a shop', type: C.TYPES.includes(p.type) && p.type !== 'fixture' ? p.type : null, loose: loose(p.loose), price: typeof p.price === 'number' && p.price >= 0 && isFinite(p.price) ? p.price : null, currency: /^[A-Z]{3}$/.test(p.currency || '') ? p.currency : 'USD', priceIssue: p.priceIssue === 'set' ? 'set' : null, w: len(p.w), d: len(p.d), h: len(p.h), color: /^#[0-9a-f]{6}$/i.test(p.color || '') ? p.color : '#b9aea4', url, shop: text(p.shop, 40) || (url && new URL(url).hostname.replace(/^www\./, '')), sizeFrom: p.sizeFrom === 'you' ? 'you' : 'page', readAt: typeof p.readAt === 'number' && p.readAt > 0 ? p.readAt : null, saved: p.saved === true }; hush(o.name, url); return o;
  }
  const whole = (p) => !!(p && p.type && p.w && p.d && p.h);
  // on({ status, message, product }) for every answer; returns { id, stop }. The server takes a type as the last word over the page's, so none is sent: what is picked is not what was pasted
  async function read(url, on) { const s = await ensure(); hush(url); const a = await later(call('mutation', 'products.read', { slug: s, url, visitor }), 15000); if (!a?.ok) throw Object.assign(new Error('refused'), { said: a?.message, kind: a?.kind }); return { id: a.productId, stop: watch('products.get', { slug: s, productId: a.productId }, (g) => { const p = product(g?.product ? { sku: 'link-' + a.productId, ...g.product } : null); on({ status: !g ? 'failed' : g.status === 'ready' && !whole(p) ? 'needs_size' : g.status, message: g?.message, product: p }); }, () => on({ status: 'failed' })) }; }
  const size = (id, o) => later(call('mutation', 'products.setSize', { slug, productId: id, ...o, visitor }), 15000);
  async function fit(id, roomId, pieceId) { const rm = rooms.get(roomId); if (!rm || !C.sameRoom(rm.base, rm.r)) return null; try { return await later(call('query', 'products.fit', { slug, productId: id, roomId, pieceId }), 6000); } catch { return null; } } // the server's own answer, on the room it holds

  // ---------- Ask and speaking to it ----------
  async function ask(r, request, selected, signal) { // → { json } or { off } or { said } or { fail }. The server answers about the room it holds, so that is brought up to date first
    hush(request); try { const s = await ensure(), rm = rooms.get(r.id); await run(rm, true); if (dirty(rm)) return { said: 'The room could not be saved first, so nothing was asked.' };
      const a = await later(call('mutation', 'asks.start', { slug: s, roomId: r.id, request, ...(selected ? { selected } : {}), visitor }), 15000); if (!a?.ok) return a?.kind === 'off' ? { off: true } : { said: a?.message || 'The server refused that.' }; if (signal.aborted) return {};
      return await new Promise((ok) => { const end = (v) => { stop(); ok(v); }, stop = watch('asks.get', { slug: s, askId: a.askId }, (g) => { if (g?.status === 'ready') setTimeout(() => end({ json: g.answer })); else if (!g || g.status === 'failed') setTimeout(() => end({ said: g?.message || 'The AI had a problem.' })); }, () => setTimeout(() => end({ fail: 'network' }))); signal.addEventListener('abort', () => end({ fail: 'timeout' }), { once: true }); });
    } catch (e) { return e.said ? { said: e.said } : { fail: 'network' }; }
  }
  async function voice() { const s = await ensure(); return later(call('action', 'voice.token', { slug: s, visitor }), 12000); }

  // ---------- what Ask remembers, and the houses of whoever signed in (keeps.js). `t` is the token WorkOS gave this browser ----------
  const act = (name, args) => later(call('action', name, args), 20000), memories = () => act('memory.show', { slug, visitor }), forget = () => act('memory.forget', { slug, visitor }), myHouses = (t) => act('accounts.list', { token: t }), keepHouse = (t) => act('accounts.keep', { slug, token: t }), dropHouse = (t, id) => act('accounts.remove', { id, token: t });

  return { memories, forget, myHouses, keepHouse, dropHouse, locate, get there() { return there; }, get api() { return api; }, start, open, ensure, poke, here, read, size, fit, ask, voice, get on() { return !!status; }, get status() { return status || {}; }, get slug() { return slug; }, get house() { return slug ? house : null; }, get off() { return away; }, iam, get self() { return (me && others.find((o) => o.visitor === me)) || null; }, get picked() { return !!(self.name || self.face); }, get revoked() { return revoked; }, get pendingEdit() { return pendingEdit; }, people, product: (sku) => products.get(sku) || null, products: () => [...products.values()].filter(whole), link, viewLink, resetViewLink, prepareEditLink, cancelEditLink, finishEditLink, locked, get saved() { return [...rooms.values()].every((rm) => !dirty(rm)); } };
}
