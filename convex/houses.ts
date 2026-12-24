// Saving a house and opening it again. There are no accounts: whoever has the link (a random slug) can see and change the house.
import { mutation, query } from './_generated/server';
import { v } from 'convex/values';
import { houseBySlug, isVisitor, no, roomsIn, secret } from './access';
import { Core, cleanHouse, toHouse, type House } from './core';
import { slow } from './limits';

const BIGGEST = 2_000_000; // characters of JSON

export const create = mutation({
  args: { house: v.any(), visitor: v.string() },
  handler: async (ctx, args) => {
    if (!isVisitor(args.visitor)) return no('bad', 'This browser couldn’t be recognised. Reload the page.');
    if (JSON.stringify(args.house ?? null).length > BIGGEST) return no('bad', 'This house is too big to share.');
    let house: House;
    try { house = cleanHouse(args.house); } catch (e) { return no('bad', e instanceof Error ? e.message : 'This house couldn’t be read.'); }
    const rooms = Core.roomsOf(house), most = Core.SCAN_MOST;
    if (!rooms.length) return no('bad', 'This house has no rooms.');
    if (rooms.length > most.rooms || rooms.some((r) => r.poly.length > most.corners) || rooms.reduce((n, r) => n + r.items.length, 0) > most.pieces) return no('bad', 'This house is too big to share.');
    const full = await slow(ctx, 'create'); if (full) return full;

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
