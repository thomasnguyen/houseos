// Saving one room, safely with two people at work. Three gates: the save must build on the newest version, the price and size of anything
// from a shop come from our own records, and core.js, the same code the browser runs, must agree that it all fits.
import { mutation, type MutationCtx } from './_generated/server';
import { v } from 'convex/values';
import type { Doc } from './_generated/dataModel';
import { CATALOG, refusal, toRoom, type Piece } from './utils/core';
import { houseToEdit, isVisitor, refuse, roomIn, tooLong } from './utils/access';
import { MOST_PIECES, asKnown, cleanFittings, cleanItems, isColour } from './utils/clean';
import { takeFreeTurn } from './utils/limits';
import { bySku } from './utils/links';
import { sentFitting, sentPiece } from './utils/shapes.ts';

const FLOORS = ['oak', 'walnut', 'ash', 'concrete', 'carpet', 'tile'];
const BIGGEST = 200_000; // characters of JSON

export const save = mutation({
  args: {
    slug: v.string(),
    roomId: v.string(),
    items: v.array(sentPiece),
    fittings: v.array(sentFitting),
    wall: v.optional(v.string()),
    floor: v.optional(v.string()),
    ceiling: v.optional(v.union(v.number(), v.null())),
    baseVersion: v.number(), // the version this change was made to
    visitor: v.string(),
  },
  handler: async (ctx, args) => {
    const { house, refusal: noEntry } = await houseToEdit(ctx, args.slug);
    if (!house) return noEntry;
    const row = await roomIn(ctx, house, args.roomId);
    if (!row) return refuse('missing', 'That room isn’t in this house.');

    if (!isVisitor(args.visitor) || tooLong([args.items, args.fittings], BIGGEST)) {
      return refuse('bad', 'That change couldn’t be read.');
    }
    if (args.items.length > MOST_PIECES) return refuse('bad', `A room can hold ${MOST_PIECES} pieces.`);
    if ((args.wall && !isColour(args.wall)) || (args.floor && !FLOORS.includes(args.floor))) {
      return refuse('bad', 'That colour or floor couldn’t be read.');
    }
    if (args.ceiling != null && (!Number.isFinite(args.ceiling) || args.ceiling < 1.8 || args.ceiling > 6))
      return refuse('bad', 'Use a ceiling height from 1.8 to 6 metres.');
    if (args.baseVersion !== row.version) {
      return refuse('stale', 'Someone else just changed this room. You’re seeing their version now.');
    }
    const busy = await takeFreeTurn(ctx, 'save', house._id);
    if (busy) return busy;

    const was = toRoom(row);
    const items: Piece[] = [];
    for (const piece of cleanItems(was, args.items)) {
      const { genuine, unknown } = await fromOurRecords(ctx, house, piece);
      if (!genuine) return refuse('bad', `${unknown.name} isn’t from our catalog or a link in this house.`);
      items.push(genuine);
    }
    const next = {
      ...was,
      items,
      fittings: cleanFittings(args.fittings),
      wall: args.wall || was.wall,
      floor: args.floor || was.floor,
      ceiling: args.ceiling === undefined ? was.ceiling : args.ceiling,
    };
    const why = refusal(next, was, row.first);
    if (why) return refuse('fit', why);

    const version = row.version + 1;
    const { fittings, wall, floor: ground, ceiling } = next;
    await ctx.db.patch(row._id, { items, fittings, wall, ground, ceiling, version });
    return { ok: true as const, version };
  },
});

type Checked = { genuine: Piece; unknown?: undefined } | { genuine?: undefined; unknown: Piece };

// The piece, and the person's own piece that it took the place of, with their price and size from our records. `unknown`: we don't have that one.
async function fromOurRecords(ctx: MutationCtx, house: Doc<'houses'>, piece: Piece): Promise<Checked> {
  const { mine, ...rest } = piece;
  const known = await lookUp(ctx, house, rest);
  if (!known) return { unknown: piece };
  if (!mine) return { genuine: known };
  const own = await lookUp(ctx, house, mine.item);
  return own ? { genuine: { ...known, mine: { item: own, at: mine.at } } } : { unknown: mine.item };
}

async function lookUp(ctx: MutationCtx, house: Doc<'houses'>, piece: Piece): Promise<Piece | null> {
  if (!piece.sku) return { ...piece, price: 0 };
  const known = CATALOG.find((c) => c.sku === piece.sku) ?? (await bySku(ctx, house, piece.sku));
  return known && asKnown(piece, known);
}
