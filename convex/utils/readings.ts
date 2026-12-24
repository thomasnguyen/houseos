// Which reading of a shop's page may be used again, and where a new one is kept. For products.ts.
import type { Doc, Id } from '../_generated/dataModel';
import type { MutationCtx, QueryCtx } from '../_generated/server';
import { isSaved } from './examples.ts';
import { MOST_LINKS, linksIn, type Product } from './links';

const DAY = 86_400_000;
const READING = 90_000; // ms. A reading that started longer ago has died

// Newest first
export function lastReading(ctx: QueryCtx, house: Doc<'houses'>, url: string) {
  return ctx.db
    .query('products')
    .withIndex('by_houseId_and_url', (q) => q.eq('houseId', house._id).eq('url', url))
    .order('desc')
    .first();
}

// May this reading be given again? A saved one never stands in for a live one, however recent it is.
export function isFresh(p: Product, now: number) {
  if (p.status === 'failed' || isSaved(p)) return false;
  return p.startedAt > now - (p.status === 'reading' ? READING : DAY);
}

// Today's reading of this page for another house, or the one going on there now, whose answer firecrawl.finish gives to both. Only what the
// page said, never what a person there typed.
export async function readElsewhere(ctx: QueryCtx, url: string, type: string | null, now: number) {
  const readings = (status: 'ready' | 'needs_size' | 'reading', sizeFrom: 'page' | null) =>
    ctx.db
      .query('products')
      .withIndex('by_url', (q) => q.eq('url', url).eq('status', status).eq('sizeFrom', sizeFrom))
      .order('desc')
      .take(10);
  const done = [...(await readings('ready', 'page')), ...(await readings('needs_size', null))];
  const same = done.find((p) => isFresh(p, now) && (!type || p.type === type));
  if (same) return same;
  const going = await readings('reading', null);
  return going.find((p) => isFresh(p, now) && p.type === type); // what the person says it is changes the answer
}

// A page that couldn't be read makes room for a new link
export async function hasSpace(ctx: QueryCtx, house: Doc<'houses'>) {
  const links = await linksIn(ctx, house);
  return links.length < MOST_LINKS || links.some(hasFailed);
}
const hasFailed = (p: Product) => p.status === 'failed';

// A new row, or the new contents of the one it replaces.
export async function store(
  ctx: MutationCtx,
  house: Doc<'houses'>,
  facts: Omit<Product, '_id' | '_creationTime' | 'houseId'>,
  replaced: Id<'products'> | null,
) {
  const row = { ...facts, houseId: house._id };
  if (replaced) {
    await ctx.db.replace(replaced, row);
    return replaced;
  }
  const links = await linksIn(ctx, house);
  const failed = links.length >= MOST_LINKS && links.find(hasFailed);
  if (failed) await ctx.db.delete(failed._id);
  return ctx.db.insert('products', row);
}
