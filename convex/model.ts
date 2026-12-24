// The language model behind Ask: gpt-oss-120b on Cloudflare Workers AI, through our own proxy, with a quicker model standing by. If a Hedra key
// is set, Hedra answers instead. ask.js writes the prompt, checks every change the model proposes against the room, and asks again (three
// times at most) when something doesn't fit. What is stored is only what passed.
import { env, internalAction } from './_generated/server';
import { internal } from './_generated/api';
import { v } from 'convex/values';
import AskJs from '../ask.js';
import { PartnerError, note, post, type Trouble } from './utils/partner';

type Message = { role: string; content: string };
const Ask = AskJs as unknown as { ask(o: { room: unknown; request: string; selected: string | null; house: string; catalog: unknown; send: (m: Message[]) => Promise<string> }): Promise<Record<string, unknown>> };
const ALL = 110_000, ONE = 70_000, FIRST = 40_000; // the longest one question may take, all tries together; one try; and a try while a backup stands by
const MAIN = '@cf/openai/gpt-oss-120b', BACKUP = '@cf/meta/llama-4-scout-17b-16e-instruct';

export const hasModel = () => !!(env.HEDRA_API_KEY || (env.AI_PROXY_URL && env.AI_PROXY_TOKEN));

const SORRY: Record<Trouble, string> = {
  timeout: 'The AI took too long to answer. Try again.', busy: 'The AI is busy. Try again in a moment.', offline: 'The AI can’t be reached right now. Try again in a moment.',
  key: 'The AI didn’t accept the server’s key.', money: 'The AI has run out of credit.', error: 'The AI had a problem. Try again.',
};

export const think = internalAction({
  args: { askId: v.id('asks') },
  handler: async (ctx, { askId }) => {
    const m = await ctx.runQuery(internal.asks.material, { askId }), t = Date.now();
    if (!m) return void (await ctx.runMutation(internal.asks.finish, { askId, message: 'That room can’t be found.' }));
    const call = async (messages: Message[], model: string, most: number) => {
      const ms = Math.min(most, t + ALL - Date.now()); if (ms < 5_000) throw new PartnerError('timeout');
      const same = { model, max_tokens: 8000, temperature: 0.2 };
      const reply = env.HEDRA_API_KEY
        ? await post(`${env.HEDRA_BASE_URL || 'https://api.hedra.com/v3'}/chat/completions`, `Bearer ${env.HEDRA_API_KEY}`, { ...same, messages, reasoning_effort: 'low', response_format: { type: 'json_object' } }, ms)
        : await post(`${env.AI_PROXY_URL!.replace(/\/+$/, '')}/chat/completions`, `Bearer ${env.AI_PROXY_TOKEN}`, { ...same, messages: model === MAIN ? [{ role: 'system', content: 'Reasoning: low' }, ...messages] : messages }, ms);
      const said = (reply.choices as { message?: { content?: unknown } }[] | undefined)?.[0]?.message?.content;
      return typeof said === 'string' ? said : said && typeof said === 'object' ? JSON.stringify(said) : '';
    };
    let model = env.HEDRA_API_KEY ? env.HEDRA_MODEL || 'glm-5.3' : MAIN;
    const send = async (messages: Message[]) => {
      if (model !== MAIN) return call(messages, model, ONE);
      try { return await call(messages, model, FIRST); } catch (e) { // slow, busy or broken: the backup takes over for the rest of this question
        if (!(e instanceof PartnerError) || !['timeout', 'busy', 'error'].includes(e.trouble)) throw e;
        note('model', e); return call(messages, (model = BACKUP), ONE);
      }
    };
    try {
      const out = await Ask.ask({ ...m, send }), answer = { ...out, seconds: Math.round((Date.now() - t) / 100) / 10 };
      const MONEY = new Set(['price', 'before', 'after', 'change', 'bought', 'left', 'limit']); // whole cents, which also takes the stand-in price of an unpriced link back to 0
      await ctx.runMutation(internal.asks.finish, { askId, answer: JSON.parse(JSON.stringify(answer), (k, x) => (MONEY.has(k) && typeof x === 'number' ? Math.round(x * 100) / 100 : x)) });
    } catch (e) {
      const own = e instanceof Error && 'status' in e && !(e instanceof PartnerError); // ask.js's own words are ours and safe to show
      await ctx.runMutation(internal.asks.finish, { askId, message: own ? e.message : SORRY[note('model', e)] });
    }
  },
});
