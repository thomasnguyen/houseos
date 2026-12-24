// AssemblyAI: speaking to Ask. The browser streams the microphone straight to AssemblyAI with a token made here. The token opens speech to
// text only, must be used within a minute, and its session ends by itself after a minute, so our key never leaves the server.
import { action, env, internalMutation } from './_generated/server';
import { internal } from './_generated/api';
import { v } from 'convex/values';
import { GONE, houseBySlug, isVisitor, no } from './access';
import { spend } from './limits';
import { note, post } from './partner';

const RATE = 16_000, OPEN_WITHIN = 60, LASTS = 60; // samples a second; seconds
const LISTEN = `wss://streaming.assemblyai.com/v3/ws?sample_rate=${RATE}&speech_model=assemblyai-stt-3-7-realtime-agent`;

export const turn = internalMutation({
  args: { slug: v.string() },
  handler: async (ctx, { slug }) => { const house = await houseBySlug(ctx, slug); return house ? await spend(ctx, 'voice', house._id) : GONE; },
});

type Reply = ReturnType<typeof no> | { ok: true; token: string; url: string; sampleRate: number; expiresIn: number; seconds: number };
export const token = action({
  args: { slug: v.string(), visitor: v.string() },
  handler: async (ctx, { slug, visitor }): Promise<Reply> => {
    if (!isVisitor(visitor)) return no('bad', 'This browser couldn’t be recognised. Reload the page.');
    if (!env.ASSEMBLYAI_API_KEY) return no('off', 'Speaking is off: no AssemblyAI key is set.');
    const refused: ReturnType<typeof no> | null = await ctx.runMutation(internal.voice.turn, { slug }); if (refused) return refused;
    try {
      const shut = { enabled: false }, access = { tts: shut, speech_to_speech: shut, llm_gateway: shut, sync: shut, dictation: shut };
      const r = await post(`${env.ASSEMBLYAI_BASE_URL || 'https://token.assemblyai.com'}/v1/token`, env.ASSEMBLYAI_API_KEY, { product: 'streaming', expires_in_seconds: OPEN_WITHIN, max_session_duration_seconds: LASTS, access }, 10_000); // no "Bearer" here
      if (typeof r.token !== 'string' || !r.token) return no('failed', 'Speaking had a problem. Type it instead.');
      return { ok: true, token: r.token, url: LISTEN, sampleRate: RATE, expiresIn: OPEN_WITHIN, seconds: LASTS };
    } catch (e) { note('assemblyai', e); return no('failed', 'Speaking had a problem. Type it instead.'); }
  },
});
