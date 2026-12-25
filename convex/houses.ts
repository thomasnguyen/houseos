// Saving a house and opening it again. There are no accounts: whoever has a house's link (a random slug) can see and change it. Its second,
// view-only link can only show it.
import { mutation, query } from './_generated/server';
import { v } from 'convex/values';
import { toHouse, type House } from './utils/core';
import {
  UNKNOWN_BROWSER,
  houseToEdit,
  houseToLook,
  isVisitor,
  refuse,
  roomsIn,
  secret,
  tooLong,
} from './utils/access';
import { cleanHouse } from './utils/clean';
import { takeFreeTurn } from './utils/limits';
import { sentHouse } from './utils/shapes.ts';

const BIGGEST = 300_000; // characters of JSON. The sample house has 18,000

export const create = mutation({
  args: { house: sentHouse, visitor: v.string() },
  handler: async (ctx, args) => {
    if (!isVisitor(args.visitor)) return UNKNOWN_BROWSER;
    if (tooLong(args.house, BIGGEST)) return refuse('bad', 'This house is too big to share.');
    let house: House;
    try {
      house = cleanHouse(args.house);
    } catch (e) {
      return refuse('bad', ourWords(e) ?? 'This house couldn’t be read.');
    }
    const busy = await takeFreeTurn(ctx, 'create');
    if (busy) return busy;

    const slug = secret();
    const floors = house.floors.map(({ id, name }) => ({ id, name }));
    const houseId = await ctx.db.insert('houses', { slug, name: house.name, floors });
    for (const [floor, { rooms }] of house.floors.entries()) {
      for (const [order, room] of rooms.entries()) {
        const { id: roomId, floor: ground, items, ...rest } = room;
        await ctx.db.insert('rooms', {
          ...rest,
          houseId,
          roomId,
          floor,
          order,
          ground,
          items,
          first: items,
          version: 1,
        });
      }
    }
    return { ok: true as const, slug };
  },
});

export const get = query({
  args: { slug: v.string() },
  handler: async (ctx, { slug }) => {
    const found = await houseToLook(ctx, slug);
    if (!found) return null;
    const { house, canEdit } = found;
    const rooms = await roomsIn(ctx, house);
    const versions = Object.fromEntries(rooms.map((r) => [r.roomId, r.version]));
    return {
      name: house.name,
      house: toHouse(house, rooms),
      versions,
      canEdit,
      ...(found.pendingEdit ? { pendingEdit: true } : {}),
    };
  },
});

// First make a second working edit link. The old link stays valid until the new one is opened and confirmed.
export const prepareEditLink = mutation({
  args: { slug: v.string() },
  handler: async (ctx, { slug }) => {
    const { house, refusal } = await houseToEdit(ctx, slug);
    if (!house) return refusal;
    if (house.pendingEditSlug) return { ok: true as const, editSlug: house.pendingEditSlug };
    const busy = await takeFreeTurn(ctx, 'save', house._id);
    if (busy) return busy;
    const editSlug = secret();
    await ctx.db.patch(house._id, { pendingEditSlug: editSlug });
    return { ok: true as const, editSlug };
  },
});

// The current link can discard a replacement that was never finished.
export const cancelEditLink = mutation({
  args: { slug: v.string() },
  handler: async (ctx, { slug }) => {
    const { house, refusal } = await houseToEdit(ctx, slug);
    if (!house) return refusal;
    if (house.slug !== slug) return refuse('bad', 'Use the current edit link to cancel.');
    if (!house.pendingEditSlug) return { ok: true as const };
    const busy = await takeFreeTurn(ctx, 'save', house._id);
    if (busy) return busy;
    await ctx.db.patch(house._id, { pendingEditSlug: undefined });
    return { ok: true as const };
  },
});

// Only the replacement link can finish. Retrying after a lost response is harmless.
export const finishEditLink = mutation({
  args: { slug: v.string() },
  handler: async (ctx, { slug }) => {
    const { house, refusal } = await houseToEdit(ctx, slug);
    if (!house) return refusal;
    if (house.slug === slug && !house.pendingEditSlug) return { ok: true as const };
    if (house.pendingEditSlug !== slug) return refuse('bad', 'Open the replacement edit link first.');
    const busy = await takeFreeTurn(ctx, 'save', house._id);
    if (busy) return busy;
    await ctx.db.patch(house._id, { slug, pendingEditSlug: undefined });
    return { ok: true as const };
  },
});

// The house's view-only link. Made the first time someone asks, so a house saved before there were any gets one too.
export const viewLink = mutation({
  args: { slug: v.string() },
  handler: async (ctx, { slug }) => {
    const { house, refusal } = await houseToEdit(ctx, slug);
    if (!house) return refusal;
    const viewSlug = house.viewSlug ?? secret();
    if (!house.viewSlug) await ctx.db.patch(house._id, { viewSlug });
    return { ok: true as const, viewSlug };
  },
});

// Any holder of the edit link can replace the view-only link. Data already seen cannot be recalled.
export const resetViewLink = mutation({
  args: { slug: v.string() },
  handler: async (ctx, { slug }) => {
    const { house, refusal } = await houseToEdit(ctx, slug);
    if (!house) return refusal;
    const busy = await takeFreeTurn(ctx, 'save', house._id);
    if (busy) return busy;
    const viewSlug = secret();
    await ctx.db.patch(house._id, { viewSlug });
    return { ok: true as const, viewSlug };
  },
});

// clean.ts and core.js throw a plain Error with words for the person. A TypeError and the like is a crash, whose words are not for them.
const ourWords = (e: unknown) => (e instanceof Error && e.constructor === Error ? e.message : null);
