// Who else is in this house right now, and which piece they have picked. Every browser sends a beat; a scheduled job (crons.ts) removes
// the ones that stopped. `visitor` is that browser's secret and is never sent to anyone.
import { internalMutation, mutation, query, type QueryCtx } from './_generated/server';
import { internal } from './_generated/api';
import { v } from 'convex/values';
import type { Doc } from './_generated/dataModel';
import { HOUSE_NOT_FOUND, UNKNOWN_BROWSER, houseBySlug, isVisitor, refuse, secret } from './utils/access';
import { takeFreeTurn } from './utils/limits';

const AWAY = 30_000; // ms without a beat
const MOST_PEOPLE = 30; // in one house
const SWEEP = 500; // people taken off the list at a time
const NAMES = [
  { name: 'Maple', colour: '#e07a5f' },
  { name: 'Juniper', colour: '#6fb98f' },
  { name: 'Indigo', colour: '#7b7fe0' },
  { name: 'Saffron', colour: '#e0a93b' },
  { name: 'Coral', colour: '#e86a92' },
  { name: 'Slate', colour: '#6fa3c7' },
  { name: 'Olive', colour: '#a3a847' },
  { name: 'Plum', colour: '#b07cc6' },
];

const idOrNull = v.optional(v.union(v.string(), v.null()));

export const beat = mutation({
  args: { slug: v.string(), visitor: v.string(), roomId: idOrNull, pieceId: idOrNull },
  handler: async (ctx, { slug, visitor, roomId, pieceId }) => {
    const house = await houseBySlug(ctx, slug);
    if (!house) return HOUSE_NOT_FOUND;
    if (!isVisitor(visitor)) return UNKNOWN_BROWSER;
    const busy = await takeFreeTurn(ctx, 'beat', house._id);
    if (busy) return busy;

    const now = {
      roomId: roomId?.slice(0, 80) ?? null,
      pieceId: pieceId?.slice(0, 80) ?? null,
      seenAt: Date.now(),
    };
    const me = await ctx.db
      .query('presence')
      .withIndex('by_houseId_and_visitor', (q) => q.eq('houseId', house._id).eq('visitor', visitor))
      .unique();
    if (me) {
      await ctx.db.patch(me._id, now);
      return { ok: true as const, visitor: me.publicId };
    }

    const others = await peopleIn(ctx, house);
    if (others.length === MOST_PEOPLE) return refuse('busy', 'This house is full of people right now.');
    const free = NAMES.find(({ name }) => !others.some((o) => o.name === name));
    const { name, colour } = free ?? NAMES[others.length % NAMES.length];
    const publicId = secret(9);
    await ctx.db.insert('presence', { houseId: house._id, visitor, publicId, name, colour, ...now });
    return { ok: true as const, visitor: publicId };
  },
});

export const list = query({
  args: { slug: v.string() },
  handler: async (ctx, { slug }) => {
    const house = await houseBySlug(ctx, slug);
    if (!house) return [];
    const people = await peopleIn(ctx, house);
    return people.map(({ publicId, name, colour, roomId, pieceId }) => ({
      visitor: publicId,
      name,
      colour,
      roomId,
      pieceId,
    }));
  },
});

function peopleIn(ctx: QueryCtx, house: Doc<'houses'>) {
  return ctx.db
    .query('presence')
    .withIndex('by_houseId_and_visitor', (q) => q.eq('houseId', house._id))
    .take(MOST_PEOPLE);
}

export const sweep = internalMutation({
  args: {},
  handler: async (ctx) => {
    const gone = await ctx.db
      .query('presence')
      .withIndex('by_seenAt', (q) => q.lt('seenAt', Date.now() - AWAY))
      .take(SWEEP);
    for (const person of gone) await ctx.db.delete(person._id);
    if (gone.length === SWEEP) await ctx.scheduler.runAfter(0, internal.presence.sweep, {});
  },
});
