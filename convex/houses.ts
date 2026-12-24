// Saving a house and opening it again. There are no accounts: whoever has the link (a random slug) can see and change the house.
import { mutation, query } from './_generated/server';
import { v } from 'convex/values';
import { Core, toHouse, type House } from './core';
import { houseBySlug, isVisitor, refuse, roomsIn, secret, tooLong } from './utils/access';
import { cleanHouse } from './utils/clean';
import { takeFreeTurn } from './utils/limits';

const BIGGEST = 300_000; // characters of JSON. The sample house has 18,000

export const create = mutation({
  args: { house: v.any(), visitor: v.string() },
  handler: async (ctx, args) => {
    if (!isVisitor(args.visitor)) return refuse('bad', 'This browser couldn’t be recognised. Reload the page.');
    if (tooLong(args.house, BIGGEST)) return refuse('bad', 'This house is too big to share.');
    let house: House;
    try { house = cleanHouse(args.house); } catch (e) { return refuse('bad', e instanceof Error && e.constructor === Error ? e.message : 'This house couldn’t be read.'); } // our own words, never a crash's
    const full = await takeFreeTurn(ctx, 'create'); if (full) return full;

    const slug = secret(), houseId = await ctx.db.insert('houses', { slug, name: house.name, floors: house.floors.map(({ id, name }) => ({ id, name })) });
    for (const [floor, f] of house.floors.entries()) for (const [order, r] of f.rooms.entries()) {
      const { id: roomId, floor: ground, items, ...rest } = r;
      await ctx.db.insert('rooms', { ...rest, houseId, roomId, floor, order, ground, items, first: items, version: 1 });
    }
    return { ok: true as const, slug };
  },
});

export const get = query({
  args: { slug: v.string() },
  handler: async (ctx, { slug }) => {
    const house = await houseBySlug(ctx, slug); if (!house) return null;
    const rooms = await roomsIn(ctx, house);
    return { name: house.name, house: toHouse(house, rooms), versions: Object.fromEntries(rooms.map((r) => [r.roomId, r.version])) };
  },
});
