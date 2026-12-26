// HouseOS by text message: send it your house's link once, then any shop's link, and it writes back whether that piece fits.
//   respond  one message came in. A house's link ties this chat to that house; a shop's link is read just as the page would read it (products.ts)
//   answer   looks again every two seconds until the shop's page is read, then replies. products.ts gives up on a slow page, so this always ends
// A chat holds the link it was given and nothing about the person. When that link stops working, so does the chat.
import { env, internalMutation, type MutationCtx } from './_generated/server';
import { api, internal } from './_generated/api';
import { v } from 'convex/values';
import { photon } from './photon';
import { houseToEdit, roomsIn } from './utils/access';
import { toHouse } from './utils/core';
import { takeFreeTurn } from './utils/limits';
import { asCatalog, linkIn } from './utils/links';
import { HELP, WELCOME, understand, verdict } from './utils/texting';

const LOOK_AGAIN = 2000; // ms

export const respond = internalMutation({
  args: {
    spaceId: v.string(),
    turnId: v.string(),
    messages: v.array(v.any()), // Photon's own shape, which only `understand` reads
    carried: v.array(v.any()),
  },
  handler: async (ctx, { spaceId, turnId, messages }) => {
    // Too many messages get no reply at all, so that two bots can't keep each other talking
    const busy = await takeFreeTurn(ctx, 'text', spaceId);
    if (!busy) {
      for (const message of messages) {
        const reply = await replyTo(ctx, spaceId, message);
        if (reply) await send(ctx, spaceId, reply);
      }
    }
    await photon.completeTurn(ctx, { spaceId, turnId });
  },
});

async function replyTo(ctx: MutationCtx, spaceId: string, message: unknown): Promise<string> {
  const said = understand(message);
  const chat = await chatOf(ctx, spaceId);

  if (said.kind === 'forget') {
    if (chat) await ctx.db.delete(chat._id);
    return 'Done. This chat no longer knows your house.';
  }
  if (said.kind === 'house') {
    const { house, refusal } = await houseToEdit(ctx, said.slug);
    if (!house) return refusal.message;
    if (chat) await ctx.db.patch(chat._id, { slug: said.slug });
    else await ctx.db.insert('chats', { spaceId, slug: said.slug });
    return WELCOME;
  }
  if (said.kind === 'other' || !chat) return HELP;

  const reading = await ctx.runMutation(api.products.read, {
    slug: chat.slug,
    url: said.url,
    visitor: spaceId,
  });
  if (!reading.ok) return reading.message;
  const { productId } = reading;
  await ctx.scheduler.runAfter(0, internal.chats.answer, { spaceId, slug: chat.slug, productId });
  return 'Reading the shop’s page.';
}

export const answer = internalMutation({
  args: { spaceId: v.string(), slug: v.string(), productId: v.id('products') },
  handler: async (ctx, args) => {
    const { house } = await houseToEdit(ctx, args.slug);
    const product = house && (await linkIn(ctx, house, args.productId));
    if (!product) return; // the link was replaced meanwhile: nothing about this house goes out any more
    if (product.status === 'reading') {
      await ctx.scheduler.runAfter(LOOK_AGAIN, internal.chats.answer, args);
      return;
    }
    const seeIt = `See it in your home: ${env.CONVEX_SITE_URL}/?house=${args.slug}`;
    if (product.status === 'ready') {
      const { floors } = toHouse(house, await roomsIn(ctx, house));
      await send(ctx, args.spaceId, `${verdict(floors, asCatalog(product))}\n\n${seeIt}`);
    } else if (product.status === 'needs_size') {
      await send(
        ctx,
        args.spaceId,
        `${product.name}: the page doesn’t give its full size, so I won’t guess. Paste the link in your home and type the size.\n\n${seeIt}`,
      );
    } else {
      await send(ctx, args.spaceId, product.message ?? 'That page couldn’t be read.');
    }
  },
});

const chatOf = (ctx: MutationCtx, spaceId: string) =>
  ctx.db
    .query('chats')
    .withIndex('by_spaceId', (q) => q.eq('spaceId', spaceId))
    .unique();

const send = (ctx: MutationCtx, spaceId: string, text: string) =>
  photon.sendMessage(ctx, { spaceId, content: { type: 'text', format: 'plain', text } });
