// How a function gets at a house: by the slug from its link, and in no other way. There are two kinds of link. `houseToEdit` takes only the one
// that can edit; `houseToLook` takes both. test/access.test.mjs lists every public function and which of the two it must use.
// Also the shape of every expected refusal.
import type { Doc } from '../_generated/dataModel';
import type { QueryCtx } from '../_generated/server';

type RefusalKind = 'off' | 'busy' | 'look' | 'missing' | 'bad' | 'stale' | 'fit' | 'failed' | 'account';
export const refuse = (kind: RefusalKind, message: string) => ({ ok: false as const, kind, message });
export type Refusal = ReturnType<typeof refuse>;

export const HOUSE_NOT_FOUND = refuse('missing', 'This house can’t be found. Check the link.');
export const LOOK_ONLY = refuse('look', 'This link is only for looking. Ask for the link that can edit.');
export const UNKNOWN_BROWSER = refuse('bad', 'This browser couldn’t be recognised. Reload the page.');

const LONGEST_SLUG = 64;
const MOST_ROOMS = 60; // more than core.js lets a house have

type Allowed = { house: Doc<'houses'>; refusal?: undefined } | { house?: undefined; refusal: Refusal };

// For everything that changes a house, costs money or belongs to the people editing it
export async function houseToEdit(ctx: QueryCtx, slug: string): Promise<Allowed> {
  const found = await houseToLook(ctx, slug);
  if (!found) return { refusal: HOUSE_NOT_FOUND };
  return found.canEdit ? { house: found.house } : { refusal: LOOK_ONLY };
}

// For what a view-only link may do too. Never send `house.slug` back: whoever asks may hold only the other one.
export async function houseToLook(ctx: QueryCtx, slug: string) {
  if (slug.length > LONGEST_SLUG) return null;
  const toEdit = await ctx.db
    .query('houses')
    .withIndex('by_slug', (q) => q.eq('slug', slug))
    .unique();
  if (toEdit) return { house: toEdit, canEdit: true };
  const pending = await ctx.db
    .query('houses')
    .withIndex('by_pendingEditSlug', (q) => q.eq('pendingEditSlug', slug))
    .unique();
  if (pending) return { house: pending, canEdit: true, pendingEdit: true };
  const toLook = await ctx.db
    .query('houses')
    .withIndex('by_viewSlug', (q) => q.eq('viewSlug', slug))
    .unique();
  return toLook && { house: toLook, canEdit: false };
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
