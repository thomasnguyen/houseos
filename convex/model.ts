// The language model behind Ask: gpt-oss-120b with a quicker model standing by. With ASSEMBLYAI_LLM_KEY set it runs on AssemblyAI's LLM Gateway;
// without it, on Cloudflare Workers AI through our own proxy. The Gateway has a key of its own because it is billed apart from speech.
// ask.js writes the prompt, checks every change the model proposes against the room, and asks again (three times at most) when something doesn't
// fit. What the household told it before comes from Supermemory, as preferences only. What is stored is only what passed. Which model is asked, and when, is in utils/relay.ts.
import { env, internalAction } from './_generated/server';
import { internal } from './_generated/api';
import { v, type Infer } from 'convex/values';
import AskJs from '../ask.js';
import type { CatalogPiece, Room } from './utils/core';
import { recall } from './supermemory';
import { PartnerError, logTrouble, post, type Trouble } from './utils/partner';
import { relay, type Caller } from './utils/relay';
import { report } from './utils/report';
import type { askAnswer } from './utils/shapes.ts';

const GATEWAY = 'https://llmgw.us.assemblyai.com/v1';
const ON_GATEWAY = { main: 'gpt-oss-120b', backup: 'claude-haiku-5-5' };
const ON_CLOUDFLARE = { main: '@cf/openai/gpt-oss-120b', backup: '@cf/meta/llama-4-scout-17b-16e-instruct' };

const ONE_QUESTION = 70_000; // ms, all calls together. The page stops waiting at 75 seconds
const TOO_SHORT = 5_000; // with less than this left, another call has no chance

const SORRY: Record<Trouble, string> = {
  timeout: 'The AI took too long to answer. Try again.',
  busy: 'The AI is busy. Try again in a moment.',
  offline: 'The AI can’t be reached right now. Try again in a moment.',
  key: 'The AI didn’t accept the server’s key.',
  money: 'The AI has run out of credit.',
  error: 'The AI had a problem. Try again.',
};

type Message = { role: string; content: string };
type Send = ReturnType<typeof relay<Message[]>>;
type Answer = Infer<typeof askAnswer>;
type Question = {
  room: Omit<Room, 'fittings'>;
  request: string;
  selected: string | null;
  house: string;
  catalog: CatalogPiece[];
  memories: string[];
  send: Send;
};
const { ask } = AskJs as unknown as { ask(question: Question): Promise<Omit<Answer, 'seconds'>> };

const onGateway = () => !!env.ASSEMBLYAI_LLM_KEY;
export const hasModel = () => onGateway() || !!(env.AI_PROXY_URL && env.AI_PROXY_TOKEN);

export const think = internalAction({
  args: { askId: v.id('asks') },
  handler: async (ctx, { askId }) => {
    const material = await ctx.runQuery(internal.asks.material, { askId });
    if (!material) {
      await ctx.runMutation(internal.asks.finish, { askId, message: 'That room can’t be found.' });
      return;
    }
    const startedAt = Date.now();
    const troubles = new Set<unknown>(); // also those another call made up for
    const { memory, ...question } = material;
    let forgot: unknown = null;
    const memories = await (memory ? recall(memory) : Promise.resolve([])).catch((e): string[] => {
      logTrouble('supermemory', e); // Ask goes on without
      forgot = e;
      return [];
    });
    try {
      const found = await ask({ ...question, memories, send: sender(startedAt + ONE_QUESTION, troubles) });
      const seconds = Math.round((Date.now() - startedAt) / 100) / 10;
      await ctx.runMutation(internal.asks.finish, { askId, answer: inCents({ ...found, seconds }) });
    } catch (e) {
      const message = isFromAskJs(e) ? e.message : SORRY[logTrouble('model', e)];
      await ctx.runMutation(internal.asks.finish, { askId, message });
      if (!isFromAskJs(e)) troubles.add(e);
    }
    for (const e of troubles) await report(ctx, 'model', e);
    if (forgot) await report(ctx, 'supermemory', forgot);
  },
});

function sender(deadline: number, troubles: Set<unknown>): Send {
  return relay<Message[]>({
    call: (who, messages, signal) => callModel(who, messages, deadline, signal),
    backupCouldHelp: (e) => e instanceof PartnerError && ['timeout', 'busy', 'error'].includes(e.trouble),
    onTrouble: (e) => {
      logTrouble('model', e);
      troubles.add(e);
    },
  });
}

async function callModel(who: Caller, messages: Message[], deadline: number, signal: AbortSignal) {
  const gateway = onGateway();
  const model = (gateway ? ON_GATEWAY : ON_CLOUDFLARE)[who];
  const startedAt = Date.now();
  const ms = deadline - startedAt;
  if (ms < TOO_SHORT) throw new PartnerError('timeout');
  // gpt-oss is told in words to think briefly. The Gateway refuses a setting its model doesn't take, and Haiku has no temperature
  const effort = who === 'main' ? [{ role: 'system', content: 'Reasoning: low' }] : [];
  const temperature = gateway && who === 'backup' ? {} : { temperature: 0.2 };
  const reply = await post(
    `${gateway ? env.ASSEMBLYAI_LLM_URL || GATEWAY : env.AI_PROXY_URL!.replace(/\/+$/, '')}/chat/completions`,
    gateway ? env.ASSEMBLYAI_LLM_KEY! : `Bearer ${env.AI_PROXY_TOKEN}`, // the Gateway takes the key alone
    { model, max_tokens: 8000, ...temperature, messages: [...effort, ...messages] },
    ms,
    signal,
  );
  // How long, and how many tokens it wrote, thinking included: what tells a slow queue from a long think. Numbers only
  const written = Number((reply.usage as { completion_tokens?: unknown } | undefined)?.completion_tokens);
  const tokens = Number.isFinite(written) ? `, ${written} tokens` : '';
  console.info(`model: ${who} answered in ${((Date.now() - startedAt) / 1000).toFixed(1)} s${tokens}`);
  return contentOf(reply);
}

// The text of the first choice, without the thinking gpt-oss may put in front of it.
function contentOf(reply: Record<string, unknown>): string {
  const choices = reply.choices as { message?: { content?: unknown } }[] | undefined;
  const content = choices?.[0]?.message?.content;
  if (typeof content === 'string') return content.replace(/^[\s\S]*<\/(?:reasoning|think)>/, '').trim();
  return content && typeof content === 'object' ? JSON.stringify(content) : '';
}

// Amounts in whole cents, which also takes the stand-in price of an unpriced link (asks.ts) back to 0
const MONEY = new Set(['price', 'before', 'after', 'change', 'bought', 'left', 'limit']);
function inCents(answer: Answer): Answer {
  const text = JSON.stringify(answer);
  return JSON.parse(text, (key, value) =>
    MONEY.has(key) && typeof value === 'number' ? Math.round(value * 100) / 100 : value,
  );
}

// ask.js puts a `status` on its own errors. Their words are ours and safe to show.
const isFromAskJs = (e: unknown): e is Error =>
  e instanceof Error && 'status' in e && !(e instanceof PartnerError);
