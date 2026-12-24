// Speaking to Ask: gives the browser what it needs to stream the microphone to AssemblyAI (assemblyai.ts). The words land in the same box you
// can type in, so when speaking is off or fails, typing still works.
import { action, env, internalMutation } from './_generated/server';
import { internal } from './_generated/api';
import { v } from 'convex/values';
import { speechToken } from './assemblyai';
import { GONE, houseBySlug, isVisitor, no } from './utils/access';
import { spend } from './utils/limits';

export const turn = internalMutation({
  args: { slug: v.string() },
  handler: async (ctx, { slug }) => { const house = await houseBySlug(ctx, slug); return house ? await spend(ctx, 'voice', house._id) : GONE; },
});

type Reply = ReturnType<typeof no> | ({ ok: true } & NonNullable<Awaited<ReturnType<typeof speechToken>>>);
export const token = action({
  args: { slug: v.string(), visitor: v.string() },
  handler: async (ctx, { slug, visitor }): Promise<Reply> => {
    if (!isVisitor(visitor)) return no('bad', 'This browser couldn’t be recognised. Reload the page.');
    if (!env.ASSEMBLYAI_API_KEY) return no('off', 'Speaking is off: no AssemblyAI key is set.');
    const refused: ReturnType<typeof no> | null = await ctx.runMutation(internal.voice.turn, { slug }); if (refused) return refused;
    const made = await speechToken(env.ASSEMBLYAI_API_KEY);
    return made ? { ok: true, ...made } : no('failed', 'Speaking had a problem. Type it instead.');
  },
});
