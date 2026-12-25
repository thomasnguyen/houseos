// Firecrawl: opens a shop's page and returns its text. utils/page.ts finds the name, price and size in that text, and writes the few questions a model
// answers about it. products.ts starts a reading, after the rate limits; `finish` stores what came of it.
import { env, internalAction, internalMutation, type MutationCtx } from './_generated/server';
import { internal } from './_generated/api';
import { v } from 'convex/values';
import type { Doc } from './_generated/dataModel';
import { question, readAnswer, whatIsMissing, type Found } from './utils/page.ts';
import { asRow, keptFor } from './utils/examples.ts';
import { logTrouble, post, type Trouble } from './utils/partner';
import { isType } from './utils/pieces.ts';
import { report } from './utils/report';
import { looseSize } from './utils/shapes.ts';

const LONGEST = 75_000; // ms
const TOO_SLOW = 'The shop’s page took too long to open. Try again.';
const UNREADABLE = 'That page couldn’t be read.';
const NOT_FURNITURE = 'That page doesn’t look like one piece of furniture. Link to the product’s own page.';
const SORRY: Record<Trouble, string> = {
  timeout: TOO_SLOW,
  busy: 'Reading links is busy right now. Try again in a minute.',
  offline: 'Links can’t be read right now. Try again in a minute.',
  key: 'Reading links isn’t set up right.',
  money: 'Reading links has run out of credit.',
  error: UNREADABLE,
};

export const read = internalAction({
  args: { productId: v.id('products'), url: v.string(), type: v.union(v.string(), v.null()) },
  handler: async (ctx, { productId, url, type }) => {
    const finish = (message: string | null, found: Found | null) =>
      ctx.runMutation(internal.firecrawl.finish, { productId, message, found });
    try {
      const host = env.FIRECRAWL_BASE_URL || 'https://api.firecrawl.dev';
      const key = `Bearer ${env.FIRECRAWL_API_KEY}`;
      const reply = await post(`${host}/v2/scrape`, key, question(url), LONGEST);
      const found = reply.success === true ? readAnswer(reply.data, url, isType(type) ? type : null) : null;
      await finish(found ? null : NOT_FURNITURE, found);
    } catch (e) {
      await finish(SORRY[logTrouble('firecrawl', e)], null);
      await report(ctx, 'firecrawl', e);
    }
  },
});

const textOrNull = v.union(v.string(), v.null());
const numberOrNull = v.union(v.number(), v.null());
const found = v.object({
  name: v.string(),
  type: textOrNull,
  price: numberOrNull,
  currency: textOrNull,
  priceIssue: v.optional(v.literal('set')),
  w: numberOrNull,
  d: numberOrNull,
  h: numberOrNull,
  color: v.string(),
  clash: v.optional(v.array(v.union(v.literal('w'), v.literal('d'), v.literal('h')))),
  loose: v.optional(looseSize),
});

export const finish = internalMutation({
  args: { productId: v.id('products'), message: textOrNull, found: v.union(found, v.null()) },
  handler: async (ctx, { productId, message, found }) => {
    const product = await ctx.db.get(productId);
    if (product?.status !== 'reading') return;
    for (const waiting of await sameReading(ctx, product)) {
      if (!found) {
        await fail(ctx, waiting, message ?? UNREADABLE);
        continue;
      }
      const { clash, ...facts } = found;
      const missing = whatIsMissing(found);
      if (missing) await ctx.db.patch(waiting._id, { ...facts, status: 'needs_size', message: missing });
      else await ctx.db.patch(waiting._id, { ...facts, status: 'ready', sizeFrom: 'page' });
    }
  },
});

const MOST_WAITING = 500;

// Every house that waits for this one reading: products.read gave them its time and kind
async function sameReading(ctx: MutationCtx, { url, startedAt, type }: Doc<'products'>) {
  const reading = await ctx.db
    .query('products')
    .withIndex('by_url', (q) => q.eq('url', url).eq('status', 'reading'))
    .take(MOST_WAITING);
  return reading.filter((p) => p.startedAt === startedAt && p.type === type);
}

// An example falls back on its saved reading, which says that it is one. Any other link says what went wrong.
async function fail(ctx: MutationCtx, product: Doc<'products'>, message: string) {
  const kept = keptFor(product.url, product.type, Date.now());
  if (kept) await ctx.db.replace(product._id, { ...asRow(kept), houseId: product.houseId });
  else await ctx.db.patch(product._id, { status: 'failed', message });
}

// If the reading died without a word, say so instead of waiting for ever
export const giveUp = internalMutation({
  args: { productId: v.id('products'), startedAt: v.number() },
  handler: async (ctx, { productId, startedAt }) => {
    const product = await ctx.db.get(productId);
    if (product?.status !== 'reading' || product.startedAt !== startedAt) return;
    await fail(ctx, product, TOO_SLOW);
  },
});
