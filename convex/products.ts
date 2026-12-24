// Furniture from a link: paste a shop's page, and get a piece at its real size to try in a room.
// reading → ready, or needs_size (the page didn't say it all, so we ask), or failed. Firecrawl does the reading (firecrawl.ts), core.js the fitting.
import { internalMutation, mutation, query, type QueryCtx } from './_generated/server';
import { internal } from './_generated/api';
import { env } from './_generated/server';
import { v } from 'convex/values';
import type { Doc } from './_generated/dataModel';
import { GONE, houseBySlug, isVisitor, no, roomsIn } from './access';
import { Core, toHouse, type CatalogPiece } from './core';
import { slow, spend } from './limits';
import { cleanUrl } from './page.ts';
import { isType, plausible } from './sizes.ts';

const DAY = 86_400_000, GIVE_UP = 180_000, MOST = 60;
type Row = Doc<'products'>;
const sku = (p: Row) => `link-${p._id}`;
const show = (p: Row) => ({ sku: sku(p), name: p.name, type: p.type, price: p.price, currency: p.currency, w: p.w, d: p.d, h: p.h, color: p.color, url: p.url, shop: p.shop, sizeFrom: p.sizeFrom });
const NOT_HERE = no('missing', 'That link isn’t in this house.');

// A product of this house, and of no other
async function mine(ctx: QueryCtx, house: Doc<'houses'>, id: string) {
  const known = ctx.db.normalizeId('products', id), p = known && (await ctx.db.get(known));
  return p && p.houseId === house._id ? p : null;
}
const readyIn = async (ctx: QueryCtx, house: Doc<'houses'>) => (await ctx.db.query('products').withIndex('by_houseId_and_url', (q) => q.eq('houseId', house._id)).take(MOST)).filter((p) => p.status === 'ready').sort((a, b) => b.startedAt - a.startedAt);
// The way core.js wants it. Sums are in US dollars, so any other price counts as 0 there and is only shown.
const asCatalog = (p: Row): CatalogPiece => ({ sku: sku(p), name: p.name, type: p.type!, price: p.currency === 'USD' ? p.price ?? 0 : 0, w: p.w!, d: p.d!, h: p.h!, color: p.color, tags: ['from a link'] });
export const linkedCatalog = async (ctx: QueryCtx, house: Doc<'houses'>) => (await readyIn(ctx, house)).map(asCatalog);
export async function bySku(ctx: QueryCtx, house: Doc<'houses'>, s: string) {
  const p = s.startsWith('link-') ? await mine(ctx, house, s.slice(5)) : null;
  return p?.status === 'ready' ? asCatalog(p) : null;
}

export const read = mutation({
  args: { slug: v.string(), url: v.string(), type: v.optional(v.union(v.string(), v.null())), visitor: v.string() },
  handler: async (ctx, args) => {
    const house = await houseBySlug(ctx, args.slug); if (!house) return GONE;
    const link = cleanUrl(args.url), type = args.type ?? null;
    if (!isVisitor(args.visitor) || (type && !isType(type))) return no('bad', 'That couldn’t be read. Reload the page.');
    if (!link) return no('bad', 'Paste the full link of a shop’s page. It starts with https://');
    const now = Date.now(), fresh = (p: Row) => p.startedAt > now - DAY && p.status !== 'failed';
    const here = await ctx.db.query('products').withIndex('by_houseId_and_url', (q) => q.eq('houseId', house._id).eq('url', link.url)).order('desc').first();
    if (here && fresh(here)) return { ok: true as const, productId: here._id };
    const all = await ctx.db.query('products').withIndex('by_houseId_and_url', (q) => q.eq('houseId', house._id)).take(MOST);
    if (all.length === MOST && here?.status !== 'failed') return no('busy', `A house can hold ${MOST} links.`);

    // Another house had this page read today: take what the page said, never what a person there typed
    const twin = (await ctx.db.query('products').withIndex('by_url', (q) => q.eq('url', link.url)).order('desc').take(10)).find((p) => fresh(p) && p.status === 'ready' && p.sizeFrom === 'page' && (!type || p.type === type));
    if (twin) { const { _id, _creationTime, houseId, ...known } = twin; return { ok: true as const, productId: await ctx.db.insert('products', { ...known, houseId: house._id }) }; }

    if (!env.FIRECRAWL_API_KEY) return no('off', 'Reading links is off: no Firecrawl key is set.');
    const full = await spend(ctx, 'link', house._id); if (full) return full;
    const blank = { houseId: house._id, url: link.url, shop: link.shop, startedAt: now, status: 'reading' as const, name: '', type, price: null, currency: null, w: null, d: null, h: null, color: '#b9aea4', sizeFrom: null };
    let productId = here?._id; if (productId) await ctx.db.replace(productId, blank); else productId = await ctx.db.insert('products', blank);
    await ctx.scheduler.runAfter(0, internal.firecrawl.read, { productId, url: link.url, type });
    await ctx.scheduler.runAfter(GIVE_UP, internal.products.giveUp, { productId, startedAt: now });
    return { ok: true as const, productId };
  },
});

const size = v.union(v.number(), v.null()), words = v.union(v.string(), v.null());
export const finish = internalMutation({
  args: { productId: v.id('products'), message: words, found: v.union(v.null(), v.object({ name: v.string(), type: words, price: size, currency: words, w: size, d: size, h: size, color: v.string() })) },
  handler: async (ctx, { productId, message, found }) => {
    const p = await ctx.db.get(productId); if (p?.status !== 'reading') return;
    if (!found) return void (await ctx.db.patch(productId, { status: 'failed', message: message ?? 'That page couldn’t be read.' }));
    const missing = [!found.type && 'what kind of piece it is', !found.w && 'how wide it is', !found.d && 'how deep it is', !found.h && 'how high it is'].filter(Boolean);
    await ctx.db.patch(productId, missing.length ? { ...found, status: 'needs_size', message: `We couldn’t tell from the page ${missing.join(', ').replace(/, ([^,]*)$/, ' or $1')}.` } : { ...found, status: 'ready', sizeFrom: 'page' });
  },
});
// If the reading died without a word, say so instead of waiting for ever
export const giveUp = internalMutation({
  args: { productId: v.id('products'), startedAt: v.number() },
  handler: async (ctx, { productId, startedAt }) => {
    const p = await ctx.db.get(productId);
    if (p?.status === 'reading' && p.startedAt === startedAt) await ctx.db.patch(productId, { status: 'failed', message: 'The shop’s page took too long to open. Try again.' });
  },
});

export const get = query({
  args: { slug: v.string(), productId: v.string() },
  handler: async (ctx, args) => {
    const house = await houseBySlug(ctx, args.slug), p = house && (await mine(ctx, house, args.productId));
    if (!p) return { status: 'failed' as const, message: NOT_HERE.message };
    return { status: p.status, ...(p.message ? { message: p.message } : {}), ...(p.status === 'ready' || p.status === 'needs_size' ? { product: show(p) } : {}) };
  },
});

export const setSize = mutation({
  args: { slug: v.string(), productId: v.string(), type: v.string(), w: v.number(), d: v.number(), h: v.number(), visitor: v.string() },
  handler: async (ctx, { slug, productId, type, w, d, h, visitor }) => {
    const house = await houseBySlug(ctx, slug); if (!house) return GONE;
    const p = await mine(ctx, house, productId); if (!p) return NOT_HERE;
    if (!isVisitor(visitor) || !isType(type)) return no('bad', 'Choose what kind of piece it is.');
    if (p.status !== 'needs_size' && p.status !== 'ready') return no('bad', 'The page is still being read.');
    const odd = ([['w', w, 'wide'], ['d', d, 'deep'], ['h', h, 'high']] as const).find(([side, n]) => !plausible(type, side, n));
    if (odd) return no('bad', `${odd[1]} m ${odd[2]} doesn’t look right for a ${type === 'tv' ? 'TV' : type}. Sizes are in metres.`);
    if (p.status === 'ready' && (await roomsIn(ctx, house)).some((r) => r.items.some((i) => i.sku === sku(p)))) return no('bad', 'This piece stands in a room. Take it out before you change its size.');
    const full = await slow(ctx, 'save', house._id); if (full) return full;
    await ctx.db.patch(p._id, { type, w, d, h, status: 'ready', sizeFrom: 'you', message: undefined });
    return { ok: true as const };
  },
});

export const list = query({
  args: { slug: v.string() },
  handler: async (ctx, { slug }) => { const house = await houseBySlug(ctx, slug); return house ? (await readyIn(ctx, house)).map(show) : []; },
});

// Would it fit in place of the piece that stands there now? Same angle, back on the same line, nudged a little if it has to be.
export const fit = query({
  args: { slug: v.string(), productId: v.string(), roomId: v.string(), pieceId: v.string() },
  handler: async (ctx, args): Promise<{ fits: boolean; reason: string | null }> => {
    const house = await houseBySlug(ctx, args.slug); if (!house) return { fits: false, reason: GONE.message };
    const p = await mine(ctx, house, args.productId), rooms = Core.roomsOf(toHouse(house, await roomsIn(ctx, house))), room = rooms.find((r) => r.id === args.roomId), old = room?.items.find((i) => i.id === args.pieceId);
    if (p?.status !== 'ready') return { fits: false, reason: 'We don’t know the size of this piece yet.' };
    if (!room || !old || old.type === 'fixture') return { fits: false, reason: 'Pick a piece for it to replace.' };
    const piece = Core.asItem(asCatalog(p), { id: 'new' }), spot = Core.inSpot(room, old.id, piece);
    if (spot) { const why = Core.swapPiece(room, old.id, spot).why; return why ? { fits: false, reason: Core.reason(rooms, room, why, spot) } : { fits: true, reason: null }; }
    const back = (old.d - piece.d) / 2, there = { ...piece, rot: old.rot, x: old.x - Math.sin(old.rot) * back, z: old.z - Math.cos(old.rot) * back }; // where it would stand, to say what is in the way
    const why = Core.newIssues(room, there, room.items.filter((i) => i.id !== old.id), old)[0];
    return { fits: false, reason: why ? Core.reason(rooms, room, why, there) : 'There isn’t enough room here.' };
  },
});
