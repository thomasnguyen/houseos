// "My houses": for someone who signs in with WorkOS AuthKit, the houses they chose to keep, so another device finds them too. Signing in is
// never needed: whoever has a house's link can use it as before, and an account opens nothing its owner had no link for.
// Who is asking comes only from a token that workos.ts has checked. The database part is internal, so no browser can say who it is.
import { action, internalMutation, internalQuery, type QueryCtx } from './_generated/server';
import { internal } from './_generated/api';
import { v } from 'convex/values';
import { houseToEdit, refuse, type Refusal } from './utils/access';
import { takeFreeTurn } from './utils/limits';
import { logTrouble } from './utils/partner';
import { hasAccounts, userOf } from './workos';

const MOST = 50; // houses in one account
const OFF = refuse('off', 'Signing in is off: no WorkOS client id is set.');
const SIGN_IN = refuse('account', 'You are signed out. Sign in again.');

type Who = Refusal | { ok: true; userId: string };
type Kept = { id: string; name: string | null; slug: string | null };
type Done = Refusal | { ok: true };

async function who(token: string): Promise<Who> {
  if (!hasAccounts()) return OFF;
  try {
    const userId = await userOf(token);
    return userId ? { ok: true, userId } : SIGN_IN;
  } catch (e) {
    logTrouble('workos', e);
    return refuse('failed', 'WorkOS can’t be reached to check who you are. Try again in a moment.');
  }
}

export const list = action({
  args: { token: v.string() },
  handler: async (ctx, { token }): Promise<Refusal | { ok: true; houses: Kept[] }> => {
    const me = await who(token);
    if (!me.ok) return me;
    return { ok: true, houses: await ctx.runQuery(internal.accounts.keptBy, { userId: me.userId }) };
  },
});

// Only a link that can edit gets a house into an account
export const keep = action({
  args: { slug: v.string(), token: v.string() },
  handler: async (ctx, { slug, token }): Promise<Done> => {
    const refused: Refusal | null = await ctx.runQuery(internal.accounts.mayKeep, { slug });
    if (refused) return refused;
    const me = await who(token);
    return me.ok ? ctx.runMutation(internal.accounts.add, { slug, userId: me.userId }) : me;
  },
});

// Takes a house out of the account. The house itself, and its links, stay
export const remove = action({
  args: { id: v.string(), token: v.string() },
  handler: async (ctx, { id, token }): Promise<Done> => {
    const me = await who(token);
    return me.ok ? ctx.runMutation(internal.accounts.drop, { id, userId: me.userId }) : me;
  },
});

const rowsOf = (ctx: QueryCtx, userId: string) =>
  ctx.db
    .query('kept')
    .withIndex('by_userId_and_houseId', (q) => q.eq('userId', userId))
    .take(MOST);

// A house whose edit link was replaced since comes back without a link and a name, so replacing a link still shuts everyone out
export const keptBy = internalQuery({
  args: { userId: v.string() },
  handler: async (ctx, { userId }): Promise<Kept[]> => {
    const houses: Kept[] = [];
    for (const row of await rowsOf(ctx, userId)) {
      const { house } = await houseToEdit(ctx, row.slug);
      const opens = house?._id === row.houseId;
      houses.push({ id: row._id, name: opens ? house.name : null, slug: opens ? row.slug : null });
    }
    return houses;
  },
});

export const mayKeep = internalQuery({
  args: { slug: v.string() },
  handler: async (ctx, { slug }): Promise<Refusal | null> => (await houseToEdit(ctx, slug)).refusal ?? null,
});

export const add = internalMutation({
  args: { slug: v.string(), userId: v.string() },
  handler: async (ctx, { slug, userId }): Promise<Done> => {
    const { house, refusal } = await houseToEdit(ctx, slug);
    if (!house) return refusal;
    const busy = await takeFreeTurn(ctx, 'save', userId);
    if (busy) return busy;
    const already = await ctx.db
      .query('kept')
      .withIndex('by_userId_and_houseId', (q) => q.eq('userId', userId).eq('houseId', house._id))
      .unique();
    if (already) {
      await ctx.db.patch(already._id, { slug });
      return { ok: true };
    }
    if ((await rowsOf(ctx, userId)).length === MOST) {
      return refuse('busy', `An account holds ${MOST} houses. Remove one first.`);
    }
    await ctx.db.insert('kept', { userId, houseId: house._id, slug });
    return { ok: true };
  },
});

export const drop = internalMutation({
  args: { id: v.string(), userId: v.string() },
  handler: async (ctx, { id, userId }): Promise<Done> => {
    const rowId = ctx.db.normalizeId('kept', id);
    const row = rowId && (await ctx.db.get(rowId));
    if (row?.userId !== userId) return refuse('missing', 'That house isn’t in your account.');
    await ctx.db.delete(row._id);
    return { ok: true };
  },
});
