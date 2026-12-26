// "Ask": say what you'd like, and get changes that are already checked. The model only proposes; ask.js and core.js, the same code the rest of
// the app runs, throw out what doesn't fit, costs too much or isn't in the catalog. The model call itself is in model.ts.
import { internalMutation, internalQuery, mutation, query } from './_generated/server';
import { internal } from './_generated/api';
import { v } from 'convex/values';
import { memoryFor, namespaceOf } from './memory';
import { hasModel } from './model';
import { CATALOG, Core, toRoom, type CatalogPiece } from './utils/core';
import { houseToEdit, isVisitor, refuse, roomIn, roomsIn } from './utils/access';
import { takePaidTurn } from './utils/limits';
import { linkedCatalog } from './utils/links';
import { askAnswer } from './utils/shapes.ts';

const GIVE_UP = 180_000; // ms
const DAY = 86_400_000;
const LONGEST = 600; // characters in a request
const MOST_LINKED = 25; // linked pieces the model is told about
const SWEEP = 100; // answers thrown away at a time

export const start = mutation({
  args: {
    slug: v.string(),
    roomId: v.string(),
    request: v.string(),
    selected: v.optional(v.union(v.string(), v.null())), // the piece that "this" and "it" mean
    visitor: v.string(),
  },
  handler: async (ctx, args) => {
    const { house, refusal } = await houseToEdit(ctx, args.slug);
    if (!house) return refusal;
    const request = args.request.trim();
    if (!isVisitor(args.visitor) || !request) return refuse('bad', 'Type what you would like to change.');
    if (request.length > LONGEST) {
      return refuse('bad', `That’s a long one. Keep it under ${LONGEST} characters.`);
    }
    if (Core.foreignBudget(request)) {
      return refuse(
        'bad',
        'Only US-dollar spending limits are supported. Please give the amount in US dollars.',
      );
    }
    if (!(await roomIn(ctx, house, args.roomId))) return refuse('missing', 'That room isn’t in this house.');
    if (!hasModel()) return refuse('off', 'Ask is off: no AI is set up.');
    const busy = await takePaidTurn(ctx, 'ask', house._id);
    if (busy) return busy;

    const memory = await memoryFor(ctx, house, request);
    const askId = await ctx.db.insert('asks', {
      houseId: house._id,
      roomId: args.roomId,
      request,
      selected: args.selected?.slice(0, 80) ?? null,
      ...(memory ? { memory } : {}),
      startedAt: Date.now(),
      status: 'thinking',
    });
    await ctx.scheduler.runAfter(0, internal.model.think, { askId });
    // Does nothing if an answer came
    const message = 'The AI took too long to answer. Try again.';
    await ctx.scheduler.runAfter(GIVE_UP, internal.asks.finish, { askId, message });
    return { ok: true as const, askId };
  },
});

export const get = query({
  args: { slug: v.string(), askId: v.string() },
  handler: async (ctx, { slug, askId }) => {
    const { house, refusal } = await houseToEdit(ctx, slug);
    if (!house) return { status: 'failed' as const, message: refusal.message };
    const id = ctx.db.normalizeId('asks', askId);
    const row = id && (await ctx.db.get(id));
    if (!row || row.houseId !== house._id) {
      return { status: 'failed' as const, message: 'That question can’t be found.' };
    }
    const { status, message, answer } = row;
    return { status, ...(message ? { message } : {}), ...(answer ? { answer } : {}) };
  },
});

// What model.ts needs to know. The house's own linked pieces come first in the catalog.
export const material = internalQuery({
  args: { askId: v.id('asks') },
  handler: async (ctx, { askId }) => {
    const row = await ctx.db.get(askId);
    const house = row && (await ctx.db.get(row.houseId));
    if (!house) return null;
    const rooms = await roomsIn(ctx, house);
    const asked = rooms.find((r) => r.roomId === row.roomId);
    if (!asked) return null;

    const others = rooms.filter((r) => r !== asked).map((r) => r.name);
    const { fittings, ...room } = toRoom(asked); // lights that belong to the house are not for the model to move
    const hasMoneyLimit = Core.limitIn(row.request) != null;
    const linked = forModel(await linkedCatalog(ctx, house), hasMoneyLimit);
    return {
      memory: row.memory === namespaceOf(house) ? row.memory : null, // not when it was cleared since
      request: row.request,
      selected: row.selected,
      room: { ...room, items: room.items.map(({ mine, ...piece }) => piece) },
      house: others.join(', '),
      catalog: [...linked, ...CATALOG.map(plainPiece)],
    };
  },
});

// A linked piece with no price in US dollars can't be held to a limit, so when the request names an amount it stays out. Otherwise it is
// marked, and costs next to nothing only because core.js wants a price.
function forModel(linked: CatalogPiece[], hasMoneyLimit: boolean): CatalogPiece[] {
  return linked
    .filter((p) => p.price > 0 || !hasMoneyLimit)
    .slice(0, MOST_LINKED)
    .map((p) => (p.price > 0 ? p : { ...p, price: 1e-6, tags: [...p.tags, 'price not known in dollars'] }));
}

// Without the fields that only the page needs, such as the 3D model
function plainPiece({ sku, name, type, price, w, d, h, color, tags }: CatalogPiece): CatalogPiece {
  return { sku, name, type, price, w, d, h, color, tags };
}

export const finish = internalMutation({
  args: { askId: v.id('asks'), message: v.optional(v.string()), answer: v.optional(askAnswer) },
  handler: async (ctx, { askId, message = 'The AI had a problem. Try again.', answer }) => {
    const row = await ctx.db.get(askId);
    if (row?.status !== 'thinking') return;
    await ctx.db.patch(askId, answer ? { status: 'ready', answer } : { status: 'failed', message });
  },
});

export const sweep = internalMutation({
  args: {},
  handler: async (ctx) => {
    const old = await ctx.db
      .query('asks')
      .withIndex('by_startedAt', (q) => q.lt('startedAt', Date.now() - DAY))
      .take(SWEEP);
    for (const row of old) await ctx.db.delete(row._id);
    if (old.length === SWEEP) await ctx.scheduler.runAfter(0, internal.asks.sweep, {});
  },
});
