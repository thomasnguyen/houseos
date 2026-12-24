// "Ask": say what you'd like, and get changes that are already checked. The model only proposes; ask.js and core.js, the same code the rest of
// the app runs, throw out what doesn't fit, costs too much or isn't in the catalog. The model call itself is in model.ts.
import { internalMutation, internalQuery, mutation, query } from './_generated/server';
import { internal } from './_generated/api';
import { v } from 'convex/values';
import { hasModel } from './model';
import { CATALOG, Core, toRoom } from './core';
import { HOUSE_NOT_FOUND, houseBySlug, isVisitor, refuse, roomIn, roomsIn } from './utils/access';
import { takePaidTurn } from './utils/limits';
import { linkedCatalog } from './utils/links';

const GIVE_UP = 180_000, DAY = 86_400_000;

export const start = mutation({
  args: { slug: v.string(), roomId: v.string(), request: v.string(), selected: v.optional(v.union(v.string(), v.null())), visitor: v.string() },
  handler: async (ctx, args) => {
    const house = await houseBySlug(ctx, args.slug); if (!house) return HOUSE_NOT_FOUND;
    const request = args.request.trim();
    if (!isVisitor(args.visitor) || !request) return refuse('bad', 'Type what you would like to change.');
    if (request.length > 600) return refuse('bad', 'That’s a long one. Keep it under 600 characters.');
    if (!(await roomIn(ctx, house, args.roomId))) return refuse('missing', 'That room isn’t in this house.');
    if (!hasModel()) return refuse('off', 'Ask is off: no AI is set up.');
    const full = await takePaidTurn(ctx, 'ask', house._id); if (full) return full;
    const askId = await ctx.db.insert('asks', { houseId: house._id, roomId: args.roomId, request, selected: args.selected?.slice(0, 80) ?? null, startedAt: Date.now(), status: 'thinking' });
    await ctx.scheduler.runAfter(0, internal.model.think, { askId });
    await ctx.scheduler.runAfter(GIVE_UP, internal.asks.finish, { askId, message: 'The AI took too long to answer. Try again.' }); // does nothing if an answer came
    return { ok: true as const, askId };
  },
});

export const get = query({
  args: { slug: v.string(), askId: v.string() },
  handler: async (ctx, { slug, askId }) => {
    const house = await houseBySlug(ctx, slug), id = ctx.db.normalizeId('asks', askId), a = house && id && (await ctx.db.get(id));
    if (!a || a.houseId !== house._id) return { status: 'failed' as const, message: 'That question can’t be found.' };
    return { status: a.status, ...(a.message ? { message: a.message } : {}), ...(a.answer ? { answer: a.answer } : {}) };
  },
});

// What model.ts needs to know. The house's own linked pieces come first in the catalog. One with no price in US dollars can't be held to a
// limit, so when the request names an amount it stays out; otherwise it is marked, and costs next to nothing only because core.js wants a price.
export const material = internalQuery({
  args: { askId: v.id('asks') },
  handler: async (ctx, { askId }) => {
    const a = await ctx.db.get(askId), house = a && (await ctx.db.get(a.houseId)); if (!house) return null;
    const rooms = await roomsIn(ctx, house), row = rooms.find((r) => r.roomId === a.roomId); if (!row) return null;
    const limited = Core.limitIn(a.request) != null, linked = (await linkedCatalog(ctx, house)).filter((p) => p.price > 0 || !limited).slice(0, 25).map((p) => (p.price > 0 ? p : { ...p, price: 1e-6, tags: [...p.tags, 'price not known in dollars'] }));
    const { fittings, ...room } = toRoom(row);
    return { request: a.request, selected: a.selected, room: { ...room, items: room.items.map(({ mine, ...i }) => i) }, house: rooms.filter((r) => r !== row).map((r) => r.name).join(', '), catalog: [...linked, ...CATALOG.map(({ sku, name, type, price, w, d, h, color, tags }) => ({ sku, name, type, price, w, d, h, color, tags }))] };
  },
});

export const finish = internalMutation({
  args: { askId: v.id('asks'), message: v.optional(v.string()), answer: v.optional(v.any()) },
  handler: async (ctx, { askId, message, answer }) => {
    const a = await ctx.db.get(askId);
    if (a?.status === 'thinking') await ctx.db.patch(askId, answer ? { status: 'ready', answer } : { status: 'failed', message: message ?? 'The AI had a problem. Try again.' });
  },
});

export const sweep = internalMutation({
  args: {},
  handler: async (ctx) => {
    const old = await ctx.db.query('asks').withIndex('by_startedAt', (q) => q.lt('startedAt', Date.now() - DAY)).take(100);
    for (const a of old) await ctx.db.delete(a._id);
    if (old.length === 100) await ctx.scheduler.runAfter(0, internal.asks.sweep, {});
  },
});
