// Speaking to Ask: gives the browser what it needs to stream the microphone to AssemblyAI (assemblyai.ts). The words land in the same box you
// can type in, so when speaking is off or fails, typing still works.
import { action, env, internalMutation } from './_generated/server';
import { internal } from './_generated/api';
import { v } from 'convex/values';
import { speechToken, type SpeechToken } from './assemblyai';
import {
  HOUSE_NOT_FOUND,
  UNKNOWN_BROWSER,
  houseBySlug,
  isVisitor,
  refuse,
  type Refusal,
} from './utils/access';
import { takePaidTurn } from './utils/limits';

export const token = action({
  args: { slug: v.string(), visitor: v.string() },
  handler: async (ctx, { slug, visitor }): Promise<Refusal | ({ ok: true } & SpeechToken)> => {
    if (!isVisitor(visitor)) return UNKNOWN_BROWSER;
    if (!env.ASSEMBLYAI_API_KEY) return refuse('off', 'Speaking is off: no AssemblyAI key is set.');
    const refused: Refusal | null = await ctx.runMutation(internal.voice.takeTurn, { slug });
    if (refused) return refused;
    const made = await speechToken(env.ASSEMBLYAI_API_KEY);
    return made ? { ok: true, ...made } : refuse('failed', 'Speaking had a problem. Type it instead.');
  },
});

// An action can't touch the database itself, and the limits are kept there
export const takeTurn = internalMutation({
  args: { slug: v.string() },
  handler: async (ctx, { slug }): Promise<Refusal | null> => {
    const house = await houseBySlug(ctx, slug);
    return house ? takePaidTurn(ctx, 'voice', house._id) : HOUSE_NOT_FOUND;
  },
});
