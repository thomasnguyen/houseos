// Who else is in this house right now, and which piece they have picked. Every browser sends a beat; a scheduled job (crons.ts) removes
// the ones that stopped. A name and a face can be picked, with no account; nothing checks that Mom is Mom.
// `visitor` is that browser's secret and is never sent to anyone. Someone with a view-only link is listed too, marked `looking`.
import { internalMutation, mutation, query, type QueryCtx } from './_generated/server';
import { internal } from './_generated/api';
import { v } from 'convex/values';
import type { Doc } from './_generated/dataModel';
import { HOUSE_NOT_FOUND, UNKNOWN_BROWSER, houseToLook, isVisitor, refuse, secret } from './utils/access';
import { takeFreeTurn } from './utils/limits';

const AWAY = 30_000; // ms without a beat
const MOST_PEOPLE = 30; // in one house
const MOST_LOOKING = 20; // of them by a view-only link, so a link that went round can't keep the people editing off the list
const SWEEP = 500; // people taken off the list at a time
const LONGEST_NAME = 20;
// What someone gets until they pick for themselves. A colour belongs to a face: whoever picks the face gets its colour. The pictures are web/faces/<face>.jpg.
const NAMES = [
  { name: 'Maple', colour: '#e07a5f', face: 'kevin' },
  { name: 'Juniper', colour: '#6fb98f', face: 'mom' },
  { name: 'Indigo', colour: '#7b7fe0', face: 'dad' },
  { name: 'Saffron', colour: '#e0a93b', face: 'grandma' },
  { name: 'Coral', colour: '#e86a92', face: 'sister' },
  { name: 'Slate', colour: '#6fa3c7', face: 'roommate' },
  { name: 'Olive', colour: '#a3a847', face: 'friend' },
  { name: 'Plum', colour: '#b07cc6', face: 'cat' },
];

// The name and face someone picked, as far as they are any good. A name is one short line of text: no control or invisible characters.
function picked(name?: string, face?: string) {
  const line = [
    ...(name ?? '')
      .slice(0, 200)
      .replace(/[\p{C}\s]+/gu, ' ')
      .trim(),
  ]
    .slice(0, LONGEST_NAME)
    .join('')
    .trim();
  const known = NAMES.find((n) => n.face === face);
  return { ...(line && { name: line }), ...(known && { face: known.face, colour: known.colour }) };
}

const idOrNull = v.optional(v.union(v.string(), v.null()));

export const beat = mutation({
  args: {
    slug: v.string(),
    visitor: v.string(),
    roomId: idOrNull,
    pieceId: idOrNull,
    name: v.optional(v.string()),
    face: v.optional(v.string()),
  },
  handler: async (ctx, { slug, visitor, roomId, pieceId, name, face }) => {
    const found = await houseToLook(ctx, slug);
    if (!found) return HOUSE_NOT_FOUND;
    if (!isVisitor(visitor)) return UNKNOWN_BROWSER;
    const { house, canEdit } = found;
    const looking = !canEdit;
    const browser = looking ? `looking ${visitor}` : visitor; // someone with both links open is there twice
    const busy = await takeFreeTurn(ctx, 'beat', looking ? `${house._id} looking` : house._id);
    if (busy) return busy;

    const now = {
      roomId: roomId?.slice(0, 80) ?? null,
      pieceId: pieceId?.slice(0, 80) ?? null,
      looking,
      seenAt: Date.now(),
      ...picked(name, face),
    };
    const me = await ctx.db
      .query('presence')
      .withIndex('by_houseId_and_visitor', (q) => q.eq('houseId', house._id).eq('visitor', browser))
      .unique();
    if (me) {
      await ctx.db.patch(me._id, now);
      return { ok: true as const, visitor: me.publicId };
    }

    const others = await peopleIn(ctx, house);
    const lookers = others.filter((o) => o.looking).length;
    if (others.length === MOST_PEOPLE || (looking && lookers >= MOST_LOOKING))
      return refuse('busy', 'This house is full of people right now.');
    const free = NAMES.find((n) => !others.some((o) => o.name === n.name || o.colour === n.colour));
    const given = free ?? NAMES[others.length % NAMES.length];
    const publicId = secret(9);
    await ctx.db.insert('presence', { houseId: house._id, visitor: browser, publicId, ...given, ...now });
    return { ok: true as const, visitor: publicId };
  },
});

export const list = query({
  args: { slug: v.string() },
  handler: async (ctx, { slug }) => {
    const found = await houseToLook(ctx, slug);
    if (!found) return [];
    const people = await peopleIn(ctx, found.house);
    return people.map(({ publicId, name, colour, face, roomId, pieceId, looking = false }) => ({
      visitor: publicId,
      name,
      colour,
      face,
      roomId,
      pieceId,
      looking,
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
