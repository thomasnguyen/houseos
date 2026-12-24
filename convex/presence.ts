// Who else is in this house right now, and which piece they have picked. Every browser sends a beat; a scheduled job (crons.ts) removes
// the ones that stopped. `visitor` is that browser's secret and is never sent to anyone.
import { internalMutation, mutation, query } from './_generated/server';
import { v } from 'convex/values';
import { HOUSE_NOT_FOUND, houseBySlug, isVisitor, refuse, secret } from './utils/access';
import { takeFreeTurn } from './utils/limits';

const AWAY = 30_000, MOST = 30; // ms without a beat; people in one house
const PEOPLE = [['Maple', '#e07a5f'], ['Juniper', '#6fb98f'], ['Indigo', '#7b7fe0'], ['Saffron', '#e0a93b'], ['Coral', '#e86a92'], ['Slate', '#6fa3c7'], ['Olive', '#a3a847'], ['Plum', '#b07cc6']];

export const beat = mutation({
  args: { slug: v.string(), visitor: v.string(), roomId: v.optional(v.union(v.string(), v.null())), pieceId: v.optional(v.union(v.string(), v.null())) },
  handler: async (ctx, { slug, visitor, ...at }) => {
    const house = await houseBySlug(ctx, slug); if (!house) return HOUSE_NOT_FOUND;
    if (!isVisitor(visitor)) return refuse('bad', 'This browser couldn’t be recognised. Reload the page.');
    const full = await takeFreeTurn(ctx, 'beat', house._id); if (full) return full;
    const now = { roomId: at.roomId?.slice(0, 80) ?? null, pieceId: at.pieceId?.slice(0, 80) ?? null, seenAt: Date.now() };
    const me = await ctx.db.query('presence').withIndex('by_houseId_and_visitor', (q) => q.eq('houseId', house._id).eq('visitor', visitor)).unique();
    if (me) { await ctx.db.patch(me._id, now); return { ok: true as const, visitor: me.publicId }; }
    const others = await ctx.db.query('presence').withIndex('by_houseId_and_visitor', (q) => q.eq('houseId', house._id)).take(MOST);
    if (others.length === MOST) return refuse('busy', 'This house is full of people right now.');
    const [name, colour] = PEOPLE.find(([n]) => !others.some((o) => o.name === n)) ?? PEOPLE[others.length % PEOPLE.length], publicId = secret(9);
    await ctx.db.insert('presence', { houseId: house._id, visitor, publicId, name, colour, ...now });
    return { ok: true as const, visitor: publicId };
  },
});

export const list = query({
  args: { slug: v.string() },
  handler: async (ctx, { slug }) => {
    const house = await houseBySlug(ctx, slug); if (!house) return [];
    const people = await ctx.db.query('presence').withIndex('by_houseId_and_visitor', (q) => q.eq('houseId', house._id)).take(MOST);
    return people.map((p) => ({ visitor: p.publicId, name: p.name, colour: p.colour, roomId: p.roomId, pieceId: p.pieceId }));
  },
});

export const sweep = internalMutation({
  args: {},
  handler: async (ctx) => {
    const gone = await ctx.db.query('presence').withIndex('by_seenAt', (q) => q.lt('seenAt', Date.now() - AWAY)).take(500);
    for (const p of gone) await ctx.db.delete(p._id);
  },
});
