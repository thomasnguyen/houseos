// The furniture a house has from links: finding it, and giving it to core.js the way the catalog's pieces look.
import type { Doc } from '../_generated/dataModel';
import type { QueryCtx } from '../_generated/server';
import type { CatalogPiece } from '../core';
import { roomsIn } from './access';

export const MOST_LINKS = 60; // in one house
export type Product = Doc<'products'>;
type House = Doc<'houses'>;

const SKU_START = 'link-';
export const skuOf = (p: Product) => SKU_START + p._id;

// A product of this house, and of no other
export async function linkIn(ctx: QueryCtx, house: House, id: string) {
  const productId = ctx.db.normalizeId('products', id);
  const product = productId && (await ctx.db.get(productId));
  return product && product.houseId === house._id ? product : null;
}

export async function bySku(ctx: QueryCtx, house: House, sku: string) {
  if (!sku.startsWith(SKU_START)) return null;
  const product = await linkIn(ctx, house, sku.slice(SKU_START.length));
  return product?.status === 'ready' ? asCatalog(product) : null;
}

export function linksIn(ctx: QueryCtx, house: House) {
  return ctx.db
    .query('products')
    .withIndex('by_houseId_and_url', (q) => q.eq('houseId', house._id))
    .take(MOST_LINKS);
}

// Newest first
export async function readyIn(ctx: QueryCtx, house: House) {
  const links = await linksIn(ctx, house);
  return links.filter((p) => p.status === 'ready').sort((a, b) => b.startedAt - a.startedAt);
}

export async function linkedCatalog(ctx: QueryCtx, house: House) {
  return (await readyIn(ctx, house)).map(asCatalog);
}

// The way core.js wants a ready product. Sums are in US dollars, so any other price counts as 0 there and is only shown.
export function asCatalog(p: Product): CatalogPiece {
  return {
    sku: skuOf(p),
    name: p.name,
    type: p.type!,
    price: p.currency === 'USD' ? (p.price ?? 0) : 0,
    w: p.w!,
    d: p.d!,
    h: p.h!,
    color: p.color,
    tags: ['from a link'],
  };
}

// In a room now, or waiting to come back when the piece that took its place goes
export async function inUse(ctx: QueryCtx, house: House, product: Product) {
  const sku = skuOf(product);
  const rooms = await roomsIn(ctx, house);
  return rooms.some((room) => room.items.some((i) => i.sku === sku || i.mine?.item.sku === sku));
}
