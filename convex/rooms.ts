// Saving one room, safely with two people at work. Three gates: the save must build on the newest version, the price and size of anything
// from a shop come from our own records, and core.js, the same code the browser runs, must agree that it all fits.
import { mutation, type MutationCtx } from './_generated/server';
import { v } from 'convex/values';
import type { Doc } from './_generated/dataModel';
import { GONE, houseBySlug, isVisitor, no, roomIn } from './access';
import { CATALOG, Core, MOST_PIECES, cleanFittings, cleanItems, toRoom, type Piece } from './core';
import { slow } from './limits';
import { bySku } from './products';

const FLOORS = ['oak', 'walnut', 'ash', 'concrete', 'carpet', 'tile'];

// A piece with a sku is what our records say it is, whatever the browser sent. null: we don't know that sku.
async function genuine(ctx: MutationCtx, house: Doc<'houses'>, i: Piece): Promise<Piece | null> {
  if (!i.sku) return { ...i, price: 0 };
  const known = CATALOG.find((c) => c.sku === i.sku) ?? (await bySku(ctx, house, i.sku));
  return known && { ...i, type: known.type, name: known.name.slice(0, 60), w: known.w, d: known.d, h: Math.max(0.01, known.h), price: known.price };
}

export const save = mutation({
  args: { slug: v.string(), roomId: v.string(), items: v.any(), fittings: v.any(), wall: v.optional(v.string()), floor: v.optional(v.string()), baseVersion: v.number(), visitor: v.string() },
  handler: async (ctx, args) => {
    const house = await houseBySlug(ctx, args.slug); if (!house) return GONE;
    const row = await roomIn(ctx, house, args.roomId); if (!row) return no('missing', 'That room isn’t in this house.');
    if (!isVisitor(args.visitor) || !Array.isArray(args.items) || !Array.isArray(args.fittings) || JSON.stringify([args.items, args.fittings]).length > 200_000) return no('bad', 'That change couldn’t be read.');
    if (args.items.length > MOST_PIECES) return no('bad', `A room can hold ${MOST_PIECES} pieces.`);
    if ((args.wall && !/^#[0-9a-f]{6}$/i.test(args.wall)) || (args.floor && !FLOORS.includes(args.floor))) return no('bad', 'That colour or floor couldn’t be read.');
    if (args.baseVersion !== row.version) return no('stale', 'Someone else just changed this room. You’re seeing their version now.');
    const full = await slow(ctx, 'save', house._id); if (full) return full;

    const was = toRoom(row), items: Piece[] = [];
    for (const i of cleanItems(was, args.items)) { const g = await genuine(ctx, house, i); if (!g) return no('bad', `${i.name} isn’t from our catalog or a link in this house.`); items.push(g); }
    const built = (l: Piece[]) => JSON.stringify(l.filter((i) => i.type === 'fixture').map((i) => [i.id, i.x, i.z, i.rot, i.w, i.d, i.h]).sort());
    if (built(items) !== built(was.items)) return no('fit', 'What is built in stays where it is.');

    const next = { ...was, items, fittings: cleanFittings(args.fittings), wall: args.wall ?? was.wall, floor: args.floor ?? was.floor };
    const issue = Core.check(next, { baseline: was })[0];
    // Undo may bring back a scan whose pieces overlapped from the start, so a layout that is fine next to the first one is fine too
    if (issue && Core.check(next, { baseline: { ...was, items: row.first } }).length) return no('fit', `${issue.text}.`);
    await ctx.db.patch(row._id, { items, fittings: next.fittings, wall: next.wall, ground: next.floor, version: row.version + 1 });
    return { ok: true as const, version: row.version + 1 };
  },
});
