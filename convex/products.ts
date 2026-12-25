// Furniture from a link: paste a shop's page, and get a piece at its real size to try in a room.
// reading → ready, or needs_size (the page didn't say it all, so we ask), or failed. Firecrawl does the reading (firecrawl.ts), utils/page.ts decides
// what of it is believed, and web/core.js, through utils/core.ts, says whether the piece fits.
import { env, mutation, query, type MutationCtx } from './_generated/server';
import { internal } from './_generated/api';
import { v } from 'convex/values';
import type { Doc, Id } from './_generated/dataModel';
import { fitInPlaceOf, toHouse } from './utils/core';
import { houseToEdit, houseToLook, isVisitor, refuse, roomsIn } from './utils/access';
import { cleanUrl } from './utils/address.ts';
import { asRow, isExample, isSaved, keptFor } from './utils/examples.ts';
import { takeExampleTurn, takeFreeTurn, takePaidTurn } from './utils/limits';
import { MOST_LINKS, asCatalog, inUse, linkIn, readyIn, skuOf, type Product } from './utils/links';
import { isType, oddSize } from './utils/pieces.ts';
import { hasSpace, isFresh, lastReading, readElsewhere, store } from './utils/readings';

const GIVE_UP = 180_000; // ms
const LINK_NOT_HERE = refuse('missing', 'That link isn’t in this house.');

export const read = mutation({
  args: {
    slug: v.string(),
    url: v.string(),
    type: v.optional(v.union(v.string(), v.null())), // what the person says it is, which beats the page
    visitor: v.string(),
  },
  handler: async (ctx, args) => {
    const { house, refusal: noEntry } = await houseToEdit(ctx, args.slug);
    if (!house) return noEntry;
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
    if (!replaced && !(await hasSpace(ctx, house))) {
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

export const get = query({
  args: { slug: v.string(), productId: v.string() },
  handler: async (ctx, args) => {
    const { house, refusal } = await houseToEdit(ctx, args.slug);
    if (!house) return { status: 'failed' as const, message: refusal.message };
    const product = await linkIn(ctx, house, args.productId);
    if (!product) return { status: 'failed' as const, message: LINK_NOT_HERE.message };
    const { status, message } = product;
    const hasFacts = status === 'ready' || status === 'needs_size';
    return { status, ...(message ? { message } : {}), ...(hasFacts ? { product: forPage(product) } : {}) };
  },
});

export const list = query({
  args: { slug: v.string() },
  handler: async (ctx, { slug }) => {
    const found = await houseToLook(ctx, slug);
    return found ? (await readyIn(ctx, found.house)).map(forPage) : [];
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
    ...(p.priceIssue ? { priceIssue: p.priceIssue } : {}),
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
    const { house, refusal } = await houseToEdit(ctx, args.slug);
    if (!house) return { fits: false, reason: refusal.message };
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
    const { house, refusal } = await houseToEdit(ctx, slug);
    if (!house) return refusal;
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
