// Stands in for Convex in played tools: one house server in this process, shared by every page it is given to, that follows the contract in
// docs/build-break.md and lets core.js decide. No request leaves this computer. What is shown from here is not a live result: the shops,
// the speech and the AI's answer are made up or saved. tools/play-share.mjs --real plays the same flow against a real local Convex.
import { createRequire } from 'node:module'
import { readFileSync } from 'node:fs'
import { savedAnswer } from './ask-stub.mjs'
import { sentFitting, sentHouse, sentPiece } from '../convex/utils/shapes.ts'
import { wrongWith } from '../test/validate.mjs'
import { LOOK_ONLY, PUBLIC } from '../test/functions.mjs'
// What the page sends has to pass the same checks as on the real Convex. When it doesn't, the played tool fails
function checkSent(name, args) {
  const wrong = name === 'houses.create' ? wrongWith(sentHouse, args.house, 'house')
    : name === 'rooms.save' ? [...args.items.map((i) => wrongWith(sentPiece, i, 'piece')), ...args.fittings.map((f) => wrongWith(sentFitting, f, 'fitting'))].find(Boolean) : null
  if (wrong) { process.exitCode = 1; console.error(`the page sent something Convex refuses, ${name}: ${wrong}`); setTimeout(() => process.exit(1), 100); throw new Error(wrong) }
}
const need = createRequire(import.meta.url), C = need('../web/core.js'), Ask = need('../ask.js'), catalog = C.loadCatalog(JSON.parse(readFileSync(new URL('../web/catalog.json', import.meta.url), 'utf8'))), wait = (ms) => new Promise((r) => setTimeout(r, ms)), id = () => [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('')
const PAGE = `class ConvexClient { constructor() { window.__subs = new Map(); window.__push = (n, v) => window.__subs.get(n)?.(v); this.n = 0; window.__convex = this; this.state = []; window.__fake('hello', '', {}, 0); }
  subscribeToConnectionState(f) { this.state.push(f); return () => {}; } online(on) { this.cut = !on; for (const f of this.state) f({ isWebSocketConnected: on }); if (on) for (const f of (this.held || []).splice(0)) f(); }
  onUpdate(name, args, cb, no) { const n = ++this.n; window.__subs.set(n, cb); window.__fake('sub', String(name), args, n).catch((e) => no?.(e)); const stop = () => { if (!window.__subs.has(n)) throw new Error('stopped twice'); window.__subs.delete(n); window.__fake('unsub', '', {}, n).catch(() => {}); }; stop.unsubscribe = stop; return stop; }
  async mutation(name, args) { if (this.cut) await new Promise((ok) => (this.held ??= []).push(ok)); return window.__fake('call', String(name), JSON.parse(JSON.stringify(args)), 0); } action(n, a) { return this.mutation(n, a); } query(n, a) { return this.mutation(n, a); } async close() {} }
const anyApi = new Proxy({}, { get: (_, a) => new Proxy({}, { get: (_, b) => a + '.' + String(b) }) }); window.__sentry = { sent: [] };
const init = (o) => { window.__sentry.options = o; }, captureException = (e) => { const o = window.__sentry.options, ev = o?.beforeSend?.({ event_id: 'x', exception: { values: [{ type: e.name, value: e.message, stacktrace: { frames: [{ filename: location.href, function: 'f', lineno: 1 }] } }] }, request: { url: location.href }, breadcrumbs: [{ message: location.href }] }); if (ev) window.__sentry.sent.push(ev); };
export { ConvexClient, anyApi, init, captureException };`

export const SHOP = { // what the made-up shop's pages say
  fits: { name: 'Three-seat sofa, dark green', type: 'sofa', price: 799, currency: 'USD', w: 2.28, d: .95, h: .83, color: '#4f7257', shop: 'shop.example' },
  huge: { name: 'Grand corner sofa, grey', type: 'sofa', price: 2499, currency: 'USD', w: 3.4, d: 1.6, h: .85, color: '#7f868c', shop: 'shop.example' },
  bare: { name: 'Sofa with no size <b>on</b> its page', type: 'sofa', price: null, currency: 'USD', w: null, d: null, h: null, color: '#b0603a', shop: 'shop.example' },
  loose: { name: 'Linen sofa, sand', type: 'sofa', price: 1150, currency: 'USD', w: null, d: null, h: null, color: '#c9b79a', shop: 'shop.example', loose: { text: '95 x 228 x 83 cm', n: [95, 228, 83], unit: 'cm' } }, // numbers, and not which is which
  nounit: { name: 'Low sofa', type: 'sofa', price: 640, currency: 'USD', w: null, d: null, h: null, color: '#8a8f7a', shop: 'shop.example', loose: { text: '78 x 35 x 31', n: [78, 35, 31], unit: null } },
  crowns: { name: 'Soffa, blå', type: 'sofa', price: 4995, currency: 'SEK', w: 1.8, d: .88, h: .8, color: '#5f7ea3', shop: 'butik.example' },
  table: { name: 'Long oak table for ten', type: 'dining table', price: 1290, currency: 'USD', w: 3, d: 1, h: .75, color: '#b98a5a', shop: 'shop.example' },
  table240: { name: 'Oak table for eight', type: 'dining table', price: 990, currency: 'USD', w: 2.4, d: 1, h: .75, color: '#b98a5a', shop: 'shop.example' },
  bed: { name: 'Upholstered double bed', type: 'bed', price: 890, currency: 'USD', w: 1.8, d: 2.4, h: 1.1, color: '#8a8f7a', shop: 'shop.example' },
  saved: { name: 'Three-seat sofa, dark green', type: 'sofa', price: 799, currency: 'USD', w: 2.28, d: .95, h: .83, color: '#4f7257', shop: 'shop.example', saved: true }, // an example whose page could not be read today
  noprice: { name: 'Sofa with unconfirmed price', type: 'sofa', price: null, currency: null, w: 2.28, d: .95, h: .83, color: '#4f7257', shop: 'shop.example' },
  negative: { name: 'Sofa with a negative amount', type: 'sofa', price: -99, currency: 'USD', w: 2.28, d: .95, h: .83, color: '#4f7257', shop: 'shop.example' },
  currencyconflict: { name: 'Sofa with conflicting currencies', type: 'sofa', price: 899, priceText: 'USD £899.00', currency: 'USD', w: 2.28, d: .95, h: .83, color: '#4f7257', shop: 'shop.example' },
  ambiguousprices: { name: 'Sofa with ambiguous sale prices', type: 'sofa', price: 899, priceText: 'Sale $899.00\n\n$1,099.00', currency: 'USD', w: 2.28, d: .95, h: .83, color: '#4f7257', shop: 'shop.example' },
  euro: { name: 'Sofa priced in euros', type: 'sofa', price: 899, priceText: '€899.00', currency: 'EUR', w: 2.28, d: .95, h: .83, color: '#4f7257', shop: 'shop.example' },
  unknowncurrency: { name: 'Sofa with unsupported currency', type: 'sofa', price: 899, priceText: 'COP $899.00', currency: 'USD', w: 2.28, d: .95, h: .83, color: '#4f7257', shop: 'shop.example' },
  desk: { name: 'Oak desk', type: 'desk', price: 340, currency: 'USD', w: 1.3, d: .65, h: .74, color: '#c79a68', shop: 'shop.example' },
}
// answer: the name of a saved conversation, or a function of the room that gives the model's reply
export function fakeConvex({ status = {}, slow = 500, answer = 'Movie nights under $1,500', voice, examples = null } = {}) {
  const houses = new Map(), views = new Map(), pending = new Map(), pages = new Set(), log = [], on = { firecrawl: true, ask: false, assemblyai: false, sentryDsn: null, ...status }, no = (kind, message) => ({ ok: false, kind, message }); let products = 0
  const people = [['Maple', '#e07a5f'], ['Juniper', '#6fb98f'], ['Indigo', '#7b7fe0']], room = (h, r) => C.roomsOf(h.house).find((o) => o.id === r), item = (p) => C.asItem({ ...p, price: p.currency === 'USD' ? p.price || 0 : 0 })
  const does = {
    'status.get': () => on, 'houses.create': ({ house }) => { const slug = id(), h = C.normaliseHouse(house); C.roomsOf(h).forEach((r) => { const was = C.roomsOf(house).find((o) => o.id === r.id); r.fittings = was.fittings; r.items = was.items }); houses.set(slug, { house: C.clone(h), versions: Object.fromEntries(C.roomsOf(h).map((r) => [r.id, 1])), people: new Map(), products: new Map(), asks: new Map() }); return { ok: true, slug } },
    'houses.get': ({ slug }, looking, replacement) => { const h = houses.get(slug); return h ? { name: h.house.name, house: h.house, versions: h.versions, canEdit: !looking, ...(replacement ? { pendingEdit: true } : {}) } : null },
    'houses.viewLink': ({ slug }) => { const h = houses.get(slug); if (!h.viewSlug) views.set((h.viewSlug = id()), slug); return { ok: true, viewSlug: h.viewSlug } },
    'houses.resetViewLink': ({ slug }) => { const h = houses.get(slug); views.delete(h.viewSlug); views.set((h.viewSlug = id()), slug); return { ok: true, viewSlug: h.viewSlug } },
    'houses.prepareEditLink': ({ slug }) => { const h = houses.get(slug); if (!h.pendingEditSlug) pending.set((h.pendingEditSlug = id()), slug); return { ok: true, editSlug: h.pendingEditSlug } },
    'houses.cancelEditLink': ({ slug }, _looking, replacement) => { const h = houses.get(slug); if (replacement) return no('bad', 'Use the current edit link to cancel.'); pending.delete(h.pendingEditSlug); delete h.pendingEditSlug; return { ok: true } },
    'houses.finishEditLink': ({ slug }, _looking, replacement) => { const h = houses.get(slug); if (!replacement) return h.pendingEditSlug ? no('bad', 'Open the replacement edit link first.') : { ok: true }; houses.delete(slug); houses.set(replacement, h); pending.delete(replacement); delete h.pendingEditSlug; for (const [k, v] of views) if (v === slug) views.set(k, replacement); return { ok: true } },
    'rooms.save': ({ slug, roomId, items, fittings, wall, floor, baseVersion }) => { const h = houses.get(slug), r = room(h, roomId); if (baseVersion !== h.versions[roomId]) return no('stale', 'Someone else just changed this room.'); const next = { ...r, items, fittings, wall: wall ?? r.wall, floor: floor ?? r.floor }, bad = C.check(next, { baseline: r })[0]; if (bad) return no('fit', bad.text + '.'); for (const i of items) if (/^link-/.test(i.sku || '') && !h.products.has(i.sku.slice(5))) return no('bad', 'Unknown piece.'); Object.assign(r, C.clone({ items, fittings, wall: next.wall, floor: next.floor })); return { ok: true, version: ++h.versions[roomId] } },
    'presence.beat': ({ slug, visitor: browser, roomId, pieceId }, looking = false) => { const h = houses.get(slug), visitor = looking ? 'looking ' + browser : browser, p = h.people.get(visitor) || { visitor: id().slice(0, 12), name: people[h.people.size % 3][0], colour: people[h.people.size % 3][1] }; h.people.set(visitor, { ...p, roomId: roomId || null, pieceId: pieceId || null, looking }); return { ok: true, visitor: p.visitor } },
    'presence.list': ({ slug }) => [...(houses.get(slug)?.people.values() || [])],
    'products.read': ({ slug, url, type }) => { const h = houses.get(slug), n = String(++products), what = SHOP[url.split('/').pop()]; h.products.set(n, { status: 'reading' }); setTimeout(() => { h.products.set(n, !what ? { status: 'failed', message: 'That page couldn’t be read.' } : { status: what.w ? 'ready' : 'needs_size', product: { ...what, ...(type ? { type } : {}), url, shop: new URL(url).hostname.replace(/^www\./, ''), sku: 'link-' + n, sizeFrom: 'page', readAt: new Date(2026, 11, 23, 20).getTime() } }); push() }, slow); return { ok: true, productId: n } },
    'products.get': ({ slug, productId }) => houses.get(slug).products.get(productId) || null, 'products.list': ({ slug }) => [...houses.get(slug).products.values()].filter((p) => p.status === 'ready').map((p) => p.product),
    'products.setSize': ({ slug, productId, type, w, d, h }) => { const l = houses.get(slug).products, p = l.get(productId); if (!['ready', 'needs_size'].includes(p?.status)) return no('bad', 'The page is still being read.'); l.set(productId, { status: 'ready', product: { name: 'Sofa from a link', price: null, currency: 'USD', color: '#b9aea4', url: 'https://shop.example/x', shop: 'shop.example', sku: 'link-' + productId, ...p.product, loose: undefined, type, w, d, h, sizeFrom: 'you' } }); return { ok: true } },
    'products.fit': ({ slug, productId, roomId, pieceId }) => { const h = houses.get(slug), r = room(h, roomId), v = C.tryHere(r, pieceId, item(h.products.get(productId).product)); return { fits: v.fits, reason: v.why ? C.reason(C.findRoom(h.house, roomId).floor.rooms, r, v.why, v.at) : null } },
    'asks.start': ({ slug, roomId, request, selected }) => { const h = houses.get(slug), n = id(), { fittings, ...r } = C.clone(room(h, roomId)); h.asks.set(n, { status: 'thinking' }); (typeof answer === 'function' ? Ask.ask({ room: r, request, selected, catalog, send: async () => JSON.stringify(answer(r)) }).then((a) => ({ ...a, seconds: 1 })) : savedAnswer({ room: r, request, selected }, answer)).then(async (a) => { await wait(slow); h.asks.set(n, { status: 'ready', answer: a }); push() }, () => { h.asks.set(n, { status: 'failed', message: 'The AI had a problem. Try again.' }); push() }); return { ok: true, askId: n } },
    'asks.get': ({ slug, askId }) => houses.get(slug).asks.get(askId), 'voice.token': () => voice || no('off', 'Speaking is off on this server.'),
  }
  function push() { for (const p of pages) for (const [n, s] of p.subs) { let v; try { v = does[s.name](s.args) } catch { continue } const j = JSON.stringify(v); if (j === s.last) continue; s.last = j; p.page.evaluate(([n, v]) => window.__push?.(n, v), [n, v]).catch(() => {}) } }
  // A view-only link opens the same house, and test/functions.mjs says what it may call. The server's own refusal, in the shape that function gives it
  const refused = { ok: false, kind: 'look', message: LOOK_ONLY }, shape = { 'products.get': { status: 'failed', message: LOOK_ONLY }, 'asks.get': { status: 'failed', message: LOOK_ONLY }, 'products.fit': { fits: false, reason: LOOK_ONLY } };
  for (const [name, f] of Object.entries(does)) does[name] = (args = {}) => { const view = views.get(args.slug), replacement = pending.get(args.slug), slug = view || replacement; if (!slug && args.slug && !houses.has(args.slug)) return name === 'houses.get' ? null : /\.(list)$/.test(name) ? [] : no('missing', 'No house was found behind this link.'); return !slug ? f(args) : view && PUBLIC[name].use === 'edit' ? shape[name] || refused : f({ ...args, slug }, !!view, replacement ? args.slug : null) }
  return { houses, views, log, on, push, room: (slug, name) => C.roomsOf(houses.get(slug).house).find((r) => r.name === name), does,
    async give(page) { const me = { page, subs: new Map() }; pages.add(me); page.on('close', () => pages.delete(me));
      await page.exposeFunction('__fake', async (kind, name, args, n) => { if (kind === 'hello') return void me.subs.clear(); if (kind === 'sub') { me.subs.set(n, { name, args }); setTimeout(push, 5); return } if (kind === 'unsub') return void me.subs.delete(n); log.push({ name, args }); checkSent(name, args); const v = await does[name](args); setTimeout(push, 5); return v })
      await page.route('**/live.json', (r) => r.fulfill({ json: { convexUrl: 'http://127.0.0.1:9', api: true } })); if (examples) await page.route('**/examples.json', (r) => r.fulfill({ json: examples })); await page.route('**/vendor/live.js', (r) => r.fulfill({ contentType: 'text/javascript', body: PAGE })) } }
}
