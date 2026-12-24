// The furniture a house has from links: finding it, and giving it to core.js the way the catalog's pieces look.
import type { Doc } from '../_generated/dataModel';
import type { QueryCtx } from '../_generated/server';
import type { CatalogPiece } from '../core';
import { roomsIn } from './access';

export const MOST_LINKS = 60; // in one house
export type Product = Doc<'products'>;
export const skuOf = (p: Product) => `link-${p._id}`;

// A product of this house, and of no other
export async function linkIn(ctx: QueryCtx, house: Doc<'houses'>, id: string) {
  const known = ctx.db.normalizeId('products', id), p = known && (await ctx.db.get(known));
  return p && p.houseId === house._id ? p : null;
}
export const linksIn = (ctx: QueryCtx, house: Doc<'houses'>) => ctx.db.query('products').withIndex('by_houseId_and_url', (q) => q.eq('houseId', house._id)).take(MOST_LINKS);
export const readyIn = async (ctx: QueryCtx, house: Doc<'houses'>) => (await linksIn(ctx, house)).filter((p) => p.status === 'ready').sort((a, b) => b.startedAt - a.startedAt);

// The way core.js wants it. Sums are in US dollars, so any other price counts as 0 there and is only shown.
export const asCatalog = (p: Product): CatalogPiece => ({ sku: skuOf(p), name: p.name, type: p.type!, price: p.currency === 'USD' ? p.price ?? 0 : 0, w: p.w!, d: p.d!, h: p.h!, color: p.color, tags: ['from a link'] });
export const linkedCatalog = async (ctx: QueryCtx, house: Doc<'houses'>) => (await readyIn(ctx, house)).map(asCatalog);
export async function bySku(ctx: QueryCtx, house: Doc<'houses'>, sku: string) {
  const p = sku.startsWith('link-') ? await linkIn(ctx, house, sku.slice(5)) : null;
  return p?.status === 'ready' ? asCatalog(p) : null;
}
// In a room now, or waiting to come back when the piece that took its place goes
export const inUse = async (ctx: QueryCtx, house: Doc<'houses'>, p: Product) => (await roomsIn(ctx, house)).some((r) => r.items.some((i) => i.sku === skuOf(p) || i.mine?.item.sku === skuOf(p)));
