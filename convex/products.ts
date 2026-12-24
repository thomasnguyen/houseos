// Furniture from a link: paste a shop's page, and get a piece at its real size to try in a room.
// reading → ready, or needs_size (the page didn't say it all, so we ask), or failed. Firecrawl does the reading (firecrawl.ts), page.ts decides
// what of it is believed, and web/core.js, through core.ts, says whether the piece fits.
import { env, mutation, query } from './_generated/server';
import { internal } from './_generated/api';
import { v } from 'convex/values';
import { fitInPlaceOf, toHouse } from './core';
import { cleanUrl } from './utils/address.ts';
import { keptFor } from './utils/examples';
import { HOUSE_NOT_FOUND, houseBySlug, isVisitor, refuse, roomsIn } from './utils/access';
import { takeFreeTurn, takePaidTurn } from './utils/limits';
import { MOST_LINKS, asCatalog, inUse, linkIn, linksIn, readyIn, skuOf, type Product } from './utils/links';
import { isType, oddSize } from './utils/pieces.ts';

const DAY = 86_400_000, GIVE_UP = 180_000;
const NOT_HERE = refuse('missing', 'That link isn’t in this house.');
const show = (p: Product) => ({
  sku: skuOf(p), name: p.name, type: p.type, price: p.price, currency: p.currency, w: p.w, d: p.d, h: p.h, color: p.color, url: p.url, shop: p.shop, sizeFrom: p.sizeFrom, readAt: p.startedAt,
  ...(p.status === 'needs_size' && p.loose ? { loose: p.loose } : {}),
});

export const read = mutation({
  args: { slug: v.string(), url: v.string(), type: v.optional(v.union(v.string(), v.null())), visitor: v.string() },
  handler: async (ctx, args) => {
    const house = await houseBySlug(ctx, args.slug); if (!house) return HOUSE_NOT_FOUND;
    const link = cleanUrl(args.url), type = args.type ?? null;
    if (!isVisitor(args.visitor) || (type && !isType(type))) return refuse('bad', 'That couldn’t be read. Reload the page.');
    if (!link) return refuse('bad', 'Paste the full link of a shop’s page. It starts with https://');

    const now = Date.now(), kept = keptFor(link.url, type, now), fresh = (p: Product) => (p.startedAt > now - DAY || (p.startedAt === kept?.readAt && p.status === 'ready')) && p.status !== 'failed';
    const here = await ctx.db.query('products').withIndex('by_houseId_and_url', (q) => q.eq('houseId', house._id).eq('url', link.url)).order('desc').first();
    if (here && fresh(here)) return { ok: true as const, productId: here._id };
    const again = here && here.status !== 'ready' ? here._id : null; // a ready one may stand in a room, so a new reading never writes over it
    if (!again && (await linksIn(ctx, house)).length === MOST_LINKS) return refuse('busy', `A house can hold ${MOST_LINKS} links.`);
    const keep = async (row: Omit<Product, '_id' | '_creationTime'>) => { if (!again) return ctx.db.insert('products', row); await ctx.db.replace(again, row); return again; };

    // An example from the first screen: the dated reading we keep of it. Neither a key nor a turn is needed
    if (kept) { const { readAt, ...known } = kept; return { ok: true as const, productId: await keep({ ...known, houseId: house._id, startedAt: readAt, status: 'ready', sizeFrom: 'page' }) }; }

    // Another house had this page read today: take what the page said, never what a person there typed. It costs nothing, so no limit applies
    const said = (status: 'ready' | 'needs_size', from: 'page' | null) => ctx.db.query('products').withIndex('by_url', (q) => q.eq('url', link.url).eq('status', status).eq('sizeFrom', from)).order('desc').take(10);
    const twin = [...(await said('ready', 'page')), ...(await said('needs_size', null))].find((p) => fresh(p) && (!type || p.type === type));
    if (twin) { const { _id, _creationTime, ...known } = twin; return { ok: true as const, productId: await keep({ ...known, houseId: house._id }) }; }

    if (!env.FIRECRAWL_API_KEY) return refuse('off', 'Reading links is off: no Firecrawl key is set.');
    const full = await takePaidTurn(ctx, 'link', house._id); if (full) return full;
    const productId = await keep({ houseId: house._id, url: link.url, shop: link.shop, startedAt: now, status: 'reading', name: '', type, price: null, currency: null, w: null, d: null, h: null, color: '#b9aea4', sizeFrom: null });
    await ctx.scheduler.runAfter(0, internal.firecrawl.read, { productId, url: link.url, type });
    await ctx.scheduler.runAfter(GIVE_UP, internal.firecrawl.giveUp, { productId, startedAt: now });
    return { ok: true as const, productId };
  },
});

// Would it fit in place of the piece that stands there now?
export const fit = query({
  args: { slug: v.string(), productId: v.string(), roomId: v.string(), pieceId: v.string() },
  handler: async (ctx, args) => {
    const house = await houseBySlug(ctx, args.slug); if (!house) return { fits: false, reason: HOUSE_NOT_FOUND.message };
    const p = await linkIn(ctx, house, args.productId); if (p?.status !== 'ready') return { fits: false, reason: 'We don’t know the size of this piece yet.' };
    const { floors } = toHouse(house, await roomsIn(ctx, house)), floor = floors.find((f) => f.rooms.some((r) => r.id === args.roomId)); // only this floor's rooms: the one below lies in the same place on the plan
    return fitInPlaceOf(floor?.rooms ?? [], args.roomId, args.pieceId, asCatalog(p));
  },
});

export const get = query({
  args: { slug: v.string(), productId: v.string() },
  handler: async (ctx, args) => {
    const house = await houseBySlug(ctx, args.slug), p = house && (await linkIn(ctx, house, args.productId));
    if (!p) return { status: 'failed' as const, message: NOT_HERE.message };
    return { status: p.status, ...(p.message ? { message: p.message } : {}), ...(p.status === 'ready' || p.status === 'needs_size' ? { product: show(p) } : {}) };
  },
});

export const list = query({
  args: { slug: v.string() },
  handler: async (ctx, { slug }) => { const house = await houseBySlug(ctx, slug); return house ? (await readyIn(ctx, house)).map(show) : []; },
});

// The person says how big it is. It is marked as theirs from then on.
export const setSize = mutation({
  args: { slug: v.string(), productId: v.string(), type: v.string(), w: v.number(), d: v.number(), h: v.number(), visitor: v.string() },
  handler: async (ctx, { slug, productId, type, w, d, h, visitor }) => {
    const house = await houseBySlug(ctx, slug); if (!house) return HOUSE_NOT_FOUND;
    const p = await linkIn(ctx, house, productId); if (!p) return NOT_HERE;
    if (!isVisitor(visitor) || !isType(type)) return refuse('bad', 'Choose what kind of piece it is.');
    if (p.status !== 'needs_size' && p.status !== 'ready') return refuse('bad', 'The page is still being read.');
    const odd = oddSize(type, w, d, h); if (odd) return refuse('bad', odd);
    if (p.status === 'ready' && (await inUse(ctx, house, p))) return refuse('bad', 'This piece stands in a room. Take it out before you change its size.');
    const full = await takeFreeTurn(ctx, 'save', house._id); if (full) return full;
    await ctx.db.patch(p._id, { type, w, d, h, status: 'ready', sizeFrom: 'you', message: undefined, loose: undefined });
    return { ok: true as const };
  },
});
