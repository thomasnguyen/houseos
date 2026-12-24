// How a function gets at a house: by the slug from its link, and in no other way. Also the shape of every expected "no".
import type { Doc } from '../_generated/dataModel';
import type { QueryCtx } from '../_generated/server';

export const refuse = (kind: 'off' | 'busy' | 'missing' | 'bad' | 'stale' | 'fit' | 'failed', message: string) => ({ ok: false as const, kind, message });
export const HOUSE_NOT_FOUND = refuse('missing', 'This house can’t be found. Check the link.');

export const houseBySlug = (ctx: QueryCtx, slug: string) => (slug.length > 64 ? null : ctx.db.query('houses').withIndex('by_slug', (q) => q.eq('slug', slug)).unique());
export const roomsIn = (ctx: QueryCtx, house: Doc<'houses'>) => ctx.db.query('rooms').withIndex('by_houseId_and_roomId', (q) => q.eq('houseId', house._id)).take(60);
export const roomIn = (ctx: QueryCtx, house: Doc<'houses'>, roomId: string) => ctx.db.query('rooms').withIndex('by_houseId_and_roomId', (q) => q.eq('houseId', house._id).eq('roomId', roomId)).unique();

// 144 random bits, in letters that are safe in a link
export function secret(bytes = 18) {
  const b = crypto.getRandomValues(new Uint8Array(bytes));
  return btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
export const isVisitor = (v: string) => /^[\w-]{8,64}$/.test(v);

// Is this more than `most` characters of JSON? What can't be written as JSON at all counts as too much.
export function tooLong(v: unknown, most: number) {
  try { return JSON.stringify(v ?? null).length > most; } catch { return true; }
}
