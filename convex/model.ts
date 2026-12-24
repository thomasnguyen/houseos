// The language model behind Ask: gpt-oss-120b on Cloudflare Workers AI, through our own proxy, with a quicker model standing by.
// ask.js writes the prompt, checks every change the model proposes against the room, and asks again (three times at most) when something doesn't
// fit. What is stored is only what passed.
import { env, internalAction } from './_generated/server';
import { internal } from './_generated/api';
import { v, type Infer } from 'convex/values';
import AskJs from '../ask.js';
import type { CatalogPiece, Room } from './core';
import { PartnerError, logTrouble, post, type Trouble } from './utils/partner';
import type { askAnswer } from './utils/shapes.ts';

const MAIN = '@cf/openai/gpt-oss-120b';
const BACKUP = '@cf/meta/llama-4-scout-17b-16e-instruct';

// The longest it may take, in ms
const ONE_QUESTION = 110_000; // all tries together
const MAIN_TRY = 40_000;
const BACKUP_TRY = 70_000;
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
type Send = (messages: Message[]) => Promise<string>;
type Answer = Infer<typeof askAnswer>;
type Question = {
  room: Omit<Room, 'fittings'>;
  request: string;
  selected: string | null;
  house: string;
  catalog: CatalogPiece[];
  send: Send;
};
const { ask } = AskJs as unknown as { ask(question: Question): Promise<Omit<Answer, 'seconds'>> };

export const hasModel = () => !!(env.AI_PROXY_URL && env.AI_PROXY_TOKEN);

export const think = internalAction({
  args: { askId: v.id('asks') },
  handler: async (ctx, { askId }) => {
    const material = await ctx.runQuery(internal.asks.material, { askId });
    if (!material) {
      await ctx.runMutation(internal.asks.finish, { askId, message: 'That room can’t be found.' });
      return;
    }
    const startedAt = Date.now();
    try {
      const found = await ask({ ...material, send: sender(startedAt + ONE_QUESTION) });
      const seconds = Math.round((Date.now() - startedAt) / 100) / 10;
      await ctx.runMutation(internal.asks.finish, { askId, answer: inCents({ ...found, seconds }) });
    } catch (e) {
      const message = isFromAskJs(e) ? e.message : SORRY[logTrouble('model', e)];
      await ctx.runMutation(internal.asks.finish, { askId, message });
    }
  },
});

// Sends the messages of one question. When the main model is slow, busy or broken, the backup takes over for the rest of that question.
function sender(deadline: number): Send {
  let useBackup = false;
  return async (messages) => {
    if (!useBackup) {
      try {
        return await callModel(MAIN, messages, MAIN_TRY, deadline);
      } catch (e) {
        const backupCouldHelp = e instanceof PartnerError && ['timeout', 'busy', 'error'].includes(e.trouble);
        if (!backupCouldHelp) throw e;
        logTrouble('model', e);
        useBackup = true;
      }
    }
    return callModel(BACKUP, messages, BACKUP_TRY, deadline);
  };
}

async function callModel(model: string, messages: Message[], longest: number, deadline: number) {
  const ms = Math.min(longest, deadline - Date.now());
  if (ms < TOO_SHORT) throw new PartnerError('timeout');
  const effort = model === MAIN ? [{ role: 'system', content: 'Reasoning: low' }] : []; // only the main model reasons first
  const reply = await post(
    `${env.AI_PROXY_URL!.replace(/\/+$/, '')}/chat/completions`,
    `Bearer ${env.AI_PROXY_TOKEN}`,
    { model, max_tokens: 8000, temperature: 0.2, messages: [...effort, ...messages] },
    ms,
  );
  return contentOf(reply);
}

// The text of the first choice. The proxy may already have parsed JSON into an object.
function contentOf(reply: Record<string, unknown>): string {
  const choices = reply.choices as { message?: { content?: unknown } }[] | undefined;
  const content = choices?.[0]?.message?.content;
  if (typeof content === 'string') return content;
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
