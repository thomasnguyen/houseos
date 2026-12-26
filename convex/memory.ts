// What Ask remembers about a household, kept by Supermemory (supermemory.ts).
//   memoryFor  a new request takes a turn here: it is sent to be remembered, and Ask is told where to look for earlier ones
//   show       what is remembered now, for the people who can edit the house
//   forget     deletes all of it. The house moves to a new, empty namespace at once, so Ask is done with the old one even when Supermemory can't
//              be reached. The deletion is then tried again for a day
// Asking never waits for any of this to be saved, and never fails because of it.
import {
  action,
  internalAction,
  internalMutation,
  internalQuery,
  type MutationCtx,
} from './_generated/server';
import { internal } from './_generated/api';
import type { Doc } from './_generated/dataModel';
import { v } from 'convex/values';
import { erase, everything, hasMemory, remember } from './supermemory';
import { UNKNOWN_BROWSER, houseToEdit, isVisitor, refuse, type Refusal } from './utils/access';
import { takeFreeTurn, takePaidTurn } from './utils/limits';
import { logTrouble } from './utils/partner';
import { report } from './utils/report';

const MINUTE = 60_000;
const AFTER_RECALL = 3_000; // ms. Ask looks up earlier requests first, and must not find this one among them
const TRY_AGAIN = [10 * MINUTE, 60 * MINUTE, 360 * MINUTE, 1440 * MINUTE]; // after the first deletion

// The house's internal id, never its link, and how often it was told to forget
export const namespaceOf = (house: Doc<'houses'>) => `house-${house._id}-${house.forgotten ?? 0}`;

// Returns where this request can look for earlier ones: undefined when there are none, no key, or no turns left.
export async function memoryFor(ctx: MutationCtx, house: Doc<'houses'>, request: string) {
  if (!hasMemory() || (await takePaidTurn(ctx, 'memory', house._id))) return undefined;
  const namespace = namespaceOf(house);
  await ctx.scheduler.runAfter(AFTER_RECALL, internal.memory.keep, {
    houseId: house._id,
    namespace,
    request,
  });
  if (house.remembers) return namespace;
  await ctx.db.patch(house._id, { remembers: true });
  return undefined;
}

export const keep = internalAction({
  args: { houseId: v.id('houses'), namespace: v.string(), request: v.string() },
  handler: async (ctx, { houseId, namespace, request }) => {
    const isWanted = (): Promise<boolean> => ctx.runQuery(internal.memory.isCurrent, { houseId, namespace });
    if (!(await isWanted())) return; // told to forget before it was sent
    try {
      await remember(namespace, request);
    } catch (e) {
      logTrouble('supermemory', e);
      await report(ctx, 'supermemory', e);
    }
    // Told to forget while this was on its way: then this goes too
    if (!(await isWanted())) await ctx.scheduler.runAfter(0, internal.memory.remove, { namespace, tries: 0 });
  },
});

export const isCurrent = internalQuery({
  args: { houseId: v.id('houses'), namespace: v.string() },
  handler: async (ctx, { houseId, namespace }) => {
    const house = await ctx.db.get(houseId);
    return !!house && namespaceOf(house) === namespace;
  },
});

export const show = action({
  args: { slug: v.string(), visitor: v.string() },
  handler: async (ctx, { slug, visitor }): Promise<Refusal | { ok: true; memories: string[] }> => {
    if (!isVisitor(visitor)) return UNKNOWN_BROWSER;
    const place: Place = await ctx.runMutation(internal.memory.lookUp, { slug });
    if (!place.ok) return place;
    if (!place.namespace) return { ok: true, memories: [] };
    try {
      return { ok: true, memories: await everything(place.namespace) };
    } catch (e) {
      logTrouble('supermemory', e);
      await report(ctx, 'supermemory', e);
      return refuse('failed', 'Supermemory didn’t answer. Try again in a moment.');
    }
  },
});

export const forget = action({
  args: { slug: v.string(), visitor: v.string() },
  handler: async (ctx, { slug, visitor }): Promise<Refusal | { ok: true }> => {
    if (!isVisitor(visitor)) return UNKNOWN_BROWSER;
    const place: Place = await ctx.runMutation(internal.memory.startOver, { slug });
    if (!place.ok) return place;
    if (!place.namespace) return { ok: true };
    try {
      await erase(place.namespace);
      return { ok: true };
    } catch (e) {
      logTrouble('supermemory', e);
      await report(ctx, 'supermemory', e);
      return refuse(
        'failed',
        'Ask won’t use these any more, but Supermemory didn’t confirm that they are deleted. HouseOS tries again for a day.',
      );
    }
  },
});

type Place = Refusal | { ok: true; namespace: string | null }; // null: nothing was ever sent
const OFF = refuse('off', 'Ask doesn’t remember here: no Supermemory key is set.');

export const lookUp = internalMutation({
  args: { slug: v.string() },
  handler: async (ctx, { slug }): Promise<Place> => {
    const { house, refusal } = await houseToEdit(ctx, slug);
    if (!house) return refusal;
    if (!hasMemory()) return OFF;
    if (!house.remembers) return { ok: true, namespace: null };
    const busy = await takePaidTurn(ctx, 'memory', house._id);
    return busy ?? { ok: true, namespace: namespaceOf(house) };
  },
});

export const startOver = internalMutation({
  args: { slug: v.string() },
  handler: async (ctx, { slug }): Promise<Place> => {
    const { house, refusal } = await houseToEdit(ctx, slug);
    if (!house) return refusal;
    if (!hasMemory()) return OFF;
    if (!house.remembers) return { ok: true, namespace: null };
    const busy = await takeFreeTurn(ctx, 'save', house._id);
    if (busy) return busy;
    const namespace = namespaceOf(house);
    await ctx.db.patch(house._id, { remembers: false, forgotten: (house.forgotten ?? 0) + 1 });
    // Once more later in any case: a request Supermemory was still working on may have come in after the deletion
    await ctx.scheduler.runAfter(TRY_AGAIN[0], internal.memory.remove, { namespace, tries: 1 });
    return { ok: true, namespace };
  },
});

export const remove = internalAction({
  args: { namespace: v.string(), tries: v.number() },
  handler: async (ctx, { namespace, tries }) => {
    try {
      await erase(namespace);
    } catch (e) {
      logTrouble('supermemory', e);
      await report(ctx, 'supermemory', e);
      const wait = TRY_AGAIN[tries];
      if (wait) await ctx.scheduler.runAfter(wait, internal.memory.remove, { namespace, tries: tries + 1 });
    }
  },
});
