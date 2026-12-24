// Furniture from a link: paste a shop's page, and get a piece at its real size to try in a room.
// reading → ready, or needs_size (the page didn't say it all, so we ask), or failed. Firecrawl does the reading (firecrawl.ts), page.ts decides
// what of it is believed, and web/core.js, through core.ts, says whether the piece fits.
import { env, mutation, query, type MutationCtx, type QueryCtx } from './_generated/server';
import { internal } from './_generated/api';
import { v } from 'convex/values';
import type { Doc, Id } from './_generated/dataModel';
import { fitInPlaceOf, toHouse } from './core';
import { HOUSE_NOT_FOUND, houseBySlug, isVisitor, refuse, roomsIn } from './utils/access';
import { cleanUrl } from './utils/address.ts';
import { asRow, isExample, isSaved, keptFor } from './utils/examples.ts';
import { takeExampleTurn, takeFreeTurn, takePaidTurn } from './utils/limits';
import { MOST_LINKS, asCatalog, inUse, linkIn, linksIn, readyIn, skuOf, type Product } from './utils/links';
import { isType, oddSize } from './utils/pieces.ts';

const DAY = 86_400_000;
const GIVE_UP = 180_000; // ms
const READING = 90_000; // ms. A reading that started longer ago has died
const LINK_NOT_HERE = refuse('missing', 'That link isn’t in this house.');

export const read = mutation({
  args: {
    slug: v.string(),
    url: v.string(),
    type: v.optional(v.union(v.string(), v.null())), // what the person says it is, which beats the page
    visitor: v.string(),
  },
  handler: async (ctx, args) => {
    const house = await houseBySlug(ctx, args.slug);
    if (!house) return HOUSE_NOT_FOUND;
    const type = args.type ?? null;
    if (!isVisitor(args.visitor) || (type && !isType(type))) {
      return refuse('bad', 'That couldn’t be read. Reload the page.');
    }
    const link = cleanUrl(args.url);
    if (!link) return refuse('bad', 'Paste the full link of a shop’s page. It starts with https://');

    const now = Date.now();
    const before = await lastReading(ctx, house, link.url);
    if (before && isFresh(before, now)) return { ok: true as const, productId: before._id };

    // A ready one may stand in a room, so a new reading never writes over it
    const replaced = before && before.status !== 'ready' ? before._id : null;
    const links = await linksIn(ctx, house);
    if (!replaced && isFull(links) && !links.some(hasFailed)) {
      return refuse('busy', `A house can hold ${MOST_LINKS} links.`);
    }

    // Another house had this page read today, or is having it read now. Using that costs nothing, so no limit applies
    const twin = await readElsewhere(ctx, link.url, type, now);
    if (twin) {
      const { _id, _creationTime, houseId, ...facts } = twin;
      const productId = await store(ctx, house, facts, replaced);
      if (twin.status === 'reading') await giveUpLater(ctx, productId, twin.startedAt);
      return { ok: true as const, productId };
    }

    const refusal = await mayRead(ctx, house, link.url);
    if (refusal) {
      const kept = keptFor(link.url, type, now);
      if (!kept) return refusal;
      if (before && isSaved(before)) return { ok: true as const, productId: before._id };
      return { ok: true as const, productId: await store(ctx, house, asRow(kept), replaced) };
    }
    const unread = { ...UNREAD, url: link.url, shop: link.shop, type, startedAt: now };
    const productId = await store(ctx, house, unread, replaced);
    await ctx.scheduler.runAfter(0, internal.firecrawl.read, { productId, url: link.url, type });
    await giveUpLater(ctx, productId, now);
    return { ok: true as const, productId };
  },
});

const UNREAD = {
  status: 'reading' as const,
  name: '',
  price: null,
  currency: null,
  w: null,
  d: null,
  h: null,
  color: '#b9aea4',
  sizeFrom: null,
};

// May this page be read live now? null: yes, and the turn is taken.
async function mayRead(ctx: MutationCtx, house: Doc<'houses'>, url: string) {
  if (!env.FIRECRAWL_API_KEY) return refuse('off', 'Reading links is off: no Firecrawl key is set.');
  return isExample(url) ? takeExampleTurn(ctx, url) : takePaidTurn(ctx, 'link', house._id);
}

const giveUpLater = (ctx: MutationCtx, productId: Id<'products'>, startedAt: number) =>
  ctx.scheduler.runAfter(GIVE_UP, internal.firecrawl.giveUp, { productId, startedAt });

// Newest first
function lastReading(ctx: QueryCtx, house: Doc<'houses'>, url: string) {
  return ctx.db
    .query('products')
    .withIndex('by_houseId_and_url', (q) => q.eq('houseId', house._id).eq('url', url))
    .order('desc')
    .first();
}

// May this reading be given again? A saved one never stands in for a live one, however recent it is.
function isFresh(p: Product, now: number) {
  if (p.status === 'failed' || isSaved(p)) return false;
  return p.startedAt > now - (p.status === 'reading' ? READING : DAY);
}

// Today's reading of this page for another house, or the one going on there now, whose answer firecrawl.finish gives to both. Only what the
// page said, never what a person there typed.
async function readElsewhere(ctx: QueryCtx, url: string, type: string | null, now: number) {
  const readings = (status: 'ready' | 'needs_size' | 'reading', sizeFrom: 'page' | null) =>
    ctx.db
      .query('products')
      .withIndex('by_url', (q) => q.eq('url', url).eq('status', status).eq('sizeFrom', sizeFrom))
      .order('desc')
      .take(10);
  const done = [...(await readings('ready', 'page')), ...(await readings('needs_size', null))];
  const same = done.find((p) => isFresh(p, now) && (!type || p.type === type));
  if (same) return same;
  const going = await readings('reading', null);
  return going.find((p) => isFresh(p, now) && p.type === type); // what the person says it is changes the answer
}

const isFull = (links: Product[]) => links.length >= MOST_LINKS;
const hasFailed = (p: Product) => p.status === 'failed';

// A new row, or the new contents of the one it replaces. In a full house a page that couldn't be read makes room for a new row.
async function store(
  ctx: MutationCtx,
  house: Doc<'houses'>,
  facts: Omit<Product, '_id' | '_creationTime' | 'houseId'>,
  replaced: Id<'products'> | null,
) {
  const row = { ...facts, houseId: house._id };
  if (replaced) {
    await ctx.db.replace(replaced, row);
    return replaced;
  }
  const links = await linksIn(ctx, house);
  const failed = isFull(links) && links.find(hasFailed);
  if (failed) await ctx.db.delete(failed._id);
  return ctx.db.insert('products', row);
}

export const get = query({
  args: { slug: v.string(), productId: v.string() },
  handler: async (ctx, args) => {
    const house = await houseBySlug(ctx, args.slug);
    const product = house && (await linkIn(ctx, house, args.productId));
    if (!product) return { status: 'failed' as const, message: LINK_NOT_HERE.message };
    const { status, message } = product;
    const hasFacts = status === 'ready' || status === 'needs_size';
    return { status, ...(message ? { message } : {}), ...(hasFacts ? { product: forPage(product) } : {}) };
  },
});

export const list = query({
  args: { slug: v.string() },
  handler: async (ctx, { slug }) => {
    const house = await houseBySlug(ctx, slug);
    return house ? (await readyIn(ctx, house)).map(forPage) : [];
  },
});

function forPage(p: Product) {
  const { name, type, price, currency, w, d, h, color, url, shop, sizeFrom, startedAt: readAt } = p;
  const saved = isSaved(p); // an example's saved reading, not a live one
  const facts = {
    saved,
    sku: skuOf(p),
    name,
    type,
    price,
    currency,
    w,
    d,
    h,
    color,
    url,
    shop,
    sizeFrom,
    readAt,
  };
  return p.status === 'needs_size' && p.loose ? { ...facts, loose: p.loose } : facts;
}

// Would it fit in place of the piece that stands there now?
export const fit = query({
  args: { slug: v.string(), productId: v.string(), roomId: v.string(), pieceId: v.string() },
  handler: async (ctx, args) => {
    const house = await houseBySlug(ctx, args.slug);
    if (!house) return { fits: false, reason: HOUSE_NOT_FOUND.message };
    const product = await linkIn(ctx, house, args.productId);
    if (product?.status !== 'ready') {
      return { fits: false, reason: 'We don’t know the size of this piece yet.' };
    }
    // Only this floor's rooms: the one below lies in the same place on the plan
    const { floors } = toHouse(house, await roomsIn(ctx, house));
    const floor = floors.find((f) => f.rooms.some((r) => r.id === args.roomId));
    return fitInPlaceOf(floor?.rooms ?? [], args.roomId, args.pieceId, asCatalog(product));
  },
});

// The person says how big it is, in metres. It is marked as theirs from then on.
export const setSize = mutation({
  args: {
    slug: v.string(),
    productId: v.string(),
    type: v.string(),
    w: v.number(),
    d: v.number(),
    h: v.number(),
    visitor: v.string(),
  },
  handler: async (ctx, { slug, productId, type, w, d, h, visitor }) => {
    const house = await houseBySlug(ctx, slug);
    if (!house) return HOUSE_NOT_FOUND;
    const product = await linkIn(ctx, house, productId);
    if (!product) return LINK_NOT_HERE;
    if (!isVisitor(visitor) || !isType(type)) return refuse('bad', 'Choose what kind of piece it is.');
    if (product.status !== 'needs_size' && product.status !== 'ready') {
      return refuse('bad', 'The page is still being read.');
    }
    const odd = oddSize(type, w, d, h);
    if (odd) return refuse('bad', odd);
    if (product.status === 'ready' && (await inUse(ctx, house, product))) {
      return refuse('bad', 'This piece stands in a room. Take it out before you change its size.');
    }
    const busy = await takeFreeTurn(ctx, 'save', house._id);
    if (busy) return busy;

    const typed = { type, w, d, h, sizeFrom: 'you' as const };
    await ctx.db.patch(product._id, { ...typed, status: 'ready', message: undefined, loose: undefined });
    return { ok: true as const };
  },
});
