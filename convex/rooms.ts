// Saving one room, safely with two people at work. Three gates: the save must build on the newest version, the price and size of anything
// from a shop come from our own records, and core.js, the same code the browser runs, must agree that it all fits.
import { mutation, type MutationCtx } from './_generated/server';
import { v } from 'convex/values';
import type { Doc } from './_generated/dataModel';
import { CATALOG, refusal, toRoom, type Piece } from './core';
import { HOUSE_NOT_FOUND, houseBySlug, isVisitor, refuse, roomIn, tooLong } from './utils/access';
import { MOST_PIECES, asKnown, cleanFittings, cleanItems } from './utils/clean';
import { takeFreeTurn } from './utils/limits';
import { bySku } from './utils/links';

const FLOORS = ['oak', 'walnut', 'ash', 'concrete', 'carpet', 'tile'];

// The piece as our records have it: the catalog, or a link in this house. null: we don't know that sku.
async function genuine(ctx: MutationCtx, house: Doc<'houses'>, i: Piece): Promise<Piece | null> {
  if (!i.sku) return { ...i, price: 0 };
  const known = CATALOG.find((c) => c.sku === i.sku) ?? (await bySku(ctx, house, i.sku)); return known && asKnown(i, known);
}

export const save = mutation({
  args: { slug: v.string(), roomId: v.string(), items: v.any(), fittings: v.any(), wall: v.optional(v.string()), floor: v.optional(v.string()), baseVersion: v.number(), visitor: v.string() },
  handler: async (ctx, args) => {
    const house = await houseBySlug(ctx, args.slug); if (!house) return HOUSE_NOT_FOUND;
    const row = await roomIn(ctx, house, args.roomId); if (!row) return refuse('missing', 'That room isn’t in this house.');
    if (!isVisitor(args.visitor) || !Array.isArray(args.items) || !Array.isArray(args.fittings) || tooLong([args.items, args.fittings], 200_000)) return refuse('bad', 'That change couldn’t be read.');
    if (args.items.length > MOST_PIECES) return refuse('bad', `A room can hold ${MOST_PIECES} pieces.`);
    if ((args.wall && !/^#[0-9a-f]{6}$/i.test(args.wall)) || (args.floor && !FLOORS.includes(args.floor))) return refuse('bad', 'That colour or floor couldn’t be read.');
    if (args.baseVersion !== row.version) return refuse('stale', 'Someone else just changed this room. You’re seeing their version now.');
    const full = await takeFreeTurn(ctx, 'save', house._id); if (full) return full;

    const was = toRoom(row), items: Piece[] = [];
    for (const i of cleanItems(was, args.items)) {
      const known = await genuine(ctx, house, i), own = i.mine && (await genuine(ctx, house, i.mine.item)); // `mine`: the person's own piece that this one took the place of
      if (!known || (i.mine && !own)) return refuse('bad', `${(known ? i.mine!.item : i).name} isn’t from our catalog or a link in this house.`);
      items.push(own ? { ...known, mine: { item: own, at: i.mine!.at } } : known);
    }
    const next = { ...was, items, fittings: cleanFittings(args.fittings), wall: args.wall || was.wall, floor: args.floor || was.floor }, why = refusal(next, was, row.first);
    if (why) return refuse('fit', why);
    await ctx.db.patch(row._id, { items, fittings: next.fittings, wall: next.wall, ground: next.floor, version: row.version + 1 });
    return { ok: true as const, version: row.version + 1 };
  },
});
