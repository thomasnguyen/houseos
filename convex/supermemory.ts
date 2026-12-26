// Supermemory: keeps what a household asked for and works out what is worth remembering ("they have a cat", "no glass tables"). Its v5 API,
// through its own package. Each house has a namespace of its own, so no house can meet another's memories. memory.ts and model.ts call this.
import { Supermemory, SupermemoryError, SupermemoryTimeoutError } from 'supermemory';
import { env } from './_generated/server';
import { PartnerError, troubleFor } from './utils/partner';

const RECALL = 1_500; // ms. Someone is waiting for Ask, which works without it
const PATIENCE = 10_000; // ms, for the rest
const MOST_RECALLED = 12; // memories the model is told
const MOST_SHOWN = 50; // memories on the page
const LONGEST = 200; // characters of one memory

const WHAT_MATTERS =
  'Requests one household typed about furnishing its home. Remember lasting facts and tastes: who and which pets live there, ' +
  'materials, colours and styles they like or refuse, what they need a room for. Do not remember one-time orders to move, swap, add or remove a piece.';

export const hasMemory = () => !!env.SUPERMEMORY_API_KEY;

export async function remember(namespace: string, request: string): Promise<void> {
  // "user:" in front, so that a request that is only a link is kept as words and not opened as a page. Instant: ready for the next request
  const note = { content: `user: ${request}`, supportingContext: WHAT_MATTERS, dreaming: 'instant' as const };
  await call(PATIENCE, (s) => s.add(namespace, note));
}

// Lasting facts first, then recent ones
export async function recall(namespace: string): Promise<string[]> {
  const { profile } = await call(RECALL, (s) => s.profile(namespace));
  return texts([...profile.static, ...profile.dynamic]).slice(0, MOST_RECALLED);
}

export async function everything(namespace: string): Promise<string[]> {
  const { memories } = await call(PATIENCE, (s) => s.list(namespace, 'memories', { limit: MOST_SHOWN }));
  return texts(memories.filter((m) => m.isLatest && !m.isForgotten));
}

// Deletes the namespace with every request and memory in it. One that isn't there is deleted already.
export async function erase(namespace: string): Promise<void> {
  try {
    await call(PATIENCE, (s) => s.namespaces.delete(namespace));
  } catch (e) {
    if (!(e instanceof PartnerError && e.status === 404)) throw e;
  }
}

const texts = (list: { memory: string }[]) => [
  ...new Set(list.map((m) => m.memory.replace(/\s+/g, ' ').trim().slice(0, LONGEST)).filter(Boolean)),
];

// One call, once, with a hard time limit. What goes wrong becomes one of our own words (utils/partner.ts)
async function call<T>(ms: number, ask: (client: Supermemory) => PromiseLike<T>): Promise<T> {
  const client = new Supermemory({
    apiKey: env.SUPERMEMORY_API_KEY!,
    baseUrl: env.SUPERMEMORY_BASE_URL || undefined,
    maxRetries: 0,
    timeoutInSeconds: ms / 1000,
  });
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<never>((_, no) => {
    timer = setTimeout(() => no(new PartnerError('timeout')), ms);
  });
  try {
    return await Promise.race([ask(client), late]);
  } catch (e) {
    if (e instanceof PartnerError) throw e;
    if (e instanceof SupermemoryTimeoutError) throw new PartnerError('timeout');
    if (e instanceof SupermemoryError && e.statusCode) {
      throw new PartnerError(troubleFor(e.statusCode), e.statusCode);
    }
    throw new PartnerError(e instanceof SupermemoryError ? 'offline' : 'error');
  } finally {
    clearTimeout(timer);
  }
}
