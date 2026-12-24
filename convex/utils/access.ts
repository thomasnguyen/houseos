// How a function gets at a house: by the slug from its link, and in no other way. Also the shape of every expected refusal.
import type { Doc } from '../_generated/dataModel';
import type { QueryCtx } from '../_generated/server';

type RefusalKind = 'off' | 'busy' | 'missing' | 'bad' | 'stale' | 'fit' | 'failed';
export const refuse = (kind: RefusalKind, message: string) => ({ ok: false as const, kind, message });
export type Refusal = ReturnType<typeof refuse>;

export const HOUSE_NOT_FOUND = refuse('missing', 'This house can’t be found. Check the link.');
export const UNKNOWN_BROWSER = refuse('bad', 'This browser couldn’t be recognised. Reload the page.');

const LONGEST_SLUG = 64;
const MOST_ROOMS = 60; // more than core.js lets a house have

export function houseBySlug(ctx: QueryCtx, slug: string) {
  if (slug.length > LONGEST_SLUG) return null;
  return ctx.db
    .query('houses')
    .withIndex('by_slug', (q) => q.eq('slug', slug))
    .unique();
}

export function roomsIn(ctx: QueryCtx, house: Doc<'houses'>) {
  return ctx.db
    .query('rooms')
    .withIndex('by_houseId_and_roomId', (q) => q.eq('houseId', house._id))
    .take(MOST_ROOMS);
}

export function roomIn(ctx: QueryCtx, house: Doc<'houses'>, roomId: string) {
  return ctx.db
    .query('rooms')
    .withIndex('by_houseId_and_roomId', (q) => q.eq('houseId', house._id).eq('roomId', roomId))
    .unique();
}

// Random letters that are safe in a link. 18 bytes are 144 random bits.
export function secret(bytes = 18) {
  const random = crypto.getRandomValues(new Uint8Array(bytes));
  const base64 = btoa(String.fromCharCode(...random));
  return base64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export const isVisitor = (id: string) => /^[\w-]{8,64}$/.test(id);

// Is this more than `most` characters of JSON?
export const tooLong = (value: unknown, most: number) => JSON.stringify(value).length > most;
