// Firecrawl: opens a shop's page and copies out the lines that give its name, price and size. page.ts decides what of that is believed.
import { env, internalAction } from './_generated/server';
import { internal } from './_generated/api';
import { v } from 'convex/values';
import { question, readAnswer } from './page.ts';
import { isType } from './sizes.ts';
import { note, post, type Trouble } from './partner';

const SORRY: Record<Trouble, string> = {
  timeout: 'The shop’s page took too long to open. Try again.', busy: 'Reading links is busy right now. Try again in a minute.', offline: 'Links can’t be read right now. Try again in a minute.',
  key: 'Reading links isn’t set up right.', money: 'Reading links has run out of credit.', error: 'That page couldn’t be read.',
};

export const read = internalAction({
  args: { productId: v.id('products'), url: v.string(), type: v.union(v.string(), v.null()) },
  handler: async (ctx, { productId, url, type }) => {
    const done = (message: string | null, found: ReturnType<typeof readAnswer>) => ctx.runMutation(internal.products.finish, { productId, message, found });
    try {
      const reply = await post(`${env.FIRECRAWL_BASE_URL || 'https://api.firecrawl.dev'}/v2/scrape`, `Bearer ${env.FIRECRAWL_API_KEY}`, question(url), 75_000);
      const found = reply.success === true ? readAnswer(reply.data, url, isType(type) ? type : null) : null;
      await done(found ? null : 'That page doesn’t look like one piece of furniture. Link to the product’s own page.', found);
    } catch (e) { await done(SORRY[note('firecrawl', e)], null); }
  },
});
