// Firecrawl: opens a shop's page and returns its text. page.ts finds the name, price and size in that text, and writes the few questions a model
// answers about it. products.ts starts a reading, after the rate limits; `finish` stores what came of it.
import { env, internalAction, internalMutation } from './_generated/server';
import { internal } from './_generated/api';
import { v } from 'convex/values';
import { question, readAnswer } from './page.ts';
import { logTrouble, post, type Trouble } from './utils/partner';
import { isType } from './utils/pieces.ts';

const SORRY: Record<Trouble, string> = {
  timeout: 'The shop’s page took too long to open. Try again.', busy: 'Reading links is busy right now. Try again in a minute.', offline: 'Links can’t be read right now. Try again in a minute.',
  key: 'Reading links isn’t set up right.', money: 'Reading links has run out of credit.', error: 'That page couldn’t be read.',
};

export const read = internalAction({
  args: { productId: v.id('products'), url: v.string(), type: v.union(v.string(), v.null()) },
  handler: async (ctx, { productId, url, type }) => {
    const done = (message: string | null, found: ReturnType<typeof readAnswer>) => ctx.runMutation(internal.firecrawl.finish, { productId, message, found });
    try {
      const reply = await post(`${env.FIRECRAWL_BASE_URL || 'https://api.firecrawl.dev'}/v2/scrape`, `Bearer ${env.FIRECRAWL_API_KEY}`, question(url), 75_000);
      const found = reply.success === true ? readAnswer(reply.data, url, isType(type) ? type : null) : null;
      await done(found ? null : 'That page doesn’t look like one piece of furniture. Link to the product’s own page.', found);
    } catch (e) { await done(SORRY[logTrouble('firecrawl', e)], null); }
  },
});

const size = v.union(v.number(), v.null()), words = v.union(v.string(), v.null());
export const finish = internalMutation({
  args: { productId: v.id('products'), message: words, found: v.union(v.null(), v.object({ name: v.string(), type: words, price: size, currency: words, w: size, d: size, h: size, color: v.string(), clash: v.optional(v.array(v.union(v.literal('w'), v.literal('d'), v.literal('h')))), loose: v.optional(v.object({ text: v.string(), n: v.array(v.number()), unit: v.union(v.literal('mm'), v.literal('cm'), v.literal('m'), v.literal('in'), v.literal('ft'), v.null()) })) })) },
  handler: async (ctx, { productId, message, found: read }) => {
    const p = await ctx.db.get(productId); if (p?.status !== 'reading') return;
    if (!read) return void (await ctx.db.patch(productId, { status: 'failed', message: message ?? 'That page couldn’t be read.' }));
    const { clash = [], ...found } = read, list = (a: string[]) => a.join(', ').replace(/, ([^,]*)$/, ' or $1'), SIDES = [['w', 'how wide it is'], ['d', 'how deep it is'], ['h', 'how high it is']] as const;
    const twice = SIDES.filter(([s]) => clash.includes(s)).map(([, t]) => t), missing = [...(found.type ? [] : ['what kind of piece it is']), ...SIDES.filter(([s]) => !found[s] && !clash.includes(s)).map(([, t]) => t)];
    const why = [twice.length && `The page gives two different sizes for ${list(twice).replace(' or ', ' and ')}.`, missing.length && `We couldn’t tell from the page ${list(missing)}.`].filter(Boolean).join(' ');
    await ctx.db.patch(productId, why ? { ...found, status: 'needs_size', message: why } : { ...found, status: 'ready', sizeFrom: 'page' });
  },
});
// If the reading died without a word, say so instead of waiting for ever
export const giveUp = internalMutation({
  args: { productId: v.id('products'), startedAt: v.number() },
  handler: async (ctx, { productId, startedAt }) => {
    const p = await ctx.db.get(productId);
    if (p?.status === 'reading' && p.startedAt === startedAt) await ctx.db.patch(productId, { status: 'failed', message: 'The shop’s page took too long to open. Try again.' });
  },
});
