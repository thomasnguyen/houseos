// Rate limits. Everything that costs money has three: one for the house, and an hour's and a day's for the whole site, because anyone can
// make a new house. The hour's keeps one script from using up everybody's day in seconds.
import { DAY, HOUR, MINUTE, RateLimiter } from '@convex-dev/rate-limiter';
import { components } from '../_generated/api';
import type { ActionCtx, MutationCtx } from '../_generated/server';
import { refuse, type Refusal } from './access';

const limiter = new RateLimiter(components.rateLimiter, {
  // Free of charge
  create: { kind: 'token bucket', rate: 120, period: HOUR, capacity: 20 }, // new houses, whole site
  save: { kind: 'token bucket', rate: 120, period: MINUTE },
  beat: { kind: 'token bucket', rate: 600, period: MINUTE },
  text: { kind: 'token bucket', rate: 60, period: HOUR, capacity: 15 }, // messages in one chat
  // Firecrawl
  link: { kind: 'token bucket', rate: 12, period: HOUR },
  linkHour: { kind: 'token bucket', rate: 40, period: HOUR },
  linkSite: { kind: 'fixed window', rate: 200, period: DAY },
  // An example link of the first screen, each on its own. It takes no turn from the visitors' links, nor they from it
  example: { kind: 'token bucket', rate: 1, period: DAY },
  // The model behind Ask
  ask: { kind: 'token bucket', rate: 20, period: HOUR },
  askHour: { kind: 'token bucket', rate: 80, period: HOUR },
  askSite: { kind: 'fixed window', rate: 400, period: DAY },
  // AssemblyAI
  voice: { kind: 'token bucket', rate: 20, period: HOUR },
  voiceHour: { kind: 'token bucket', rate: 40, period: HOUR },
  voiceSite: { kind: 'fixed window', rate: 200, period: DAY },
  // Supermemory: one turn for each request it keeps and looks up, and for each look at what it knows. Without a turn, Ask goes on without it
  memory: { kind: 'token bucket', rate: 20, period: HOUR },
  memoryHour: { kind: 'token bucket', rate: 60, period: HOUR },
  memorySite: { kind: 'fixed window', rate: 300, period: DAY },
  // Sentry, for each partner and sort of trouble: a partner that is down for a day must not send a report for every visitor
  report: { kind: 'token bucket', rate: 2, period: HOUR },
});

// Takes one turn from a limit that costs nothing. null: go ahead.
export async function takeFreeTurn(
  ctx: MutationCtx,
  name: 'create' | 'save' | 'beat' | 'text',
  key?: string,
): Promise<Refusal | null> {
  const turn = await limiter.limit(ctx, name, { key });
  if (turn.ok) return null;
  return refuse('busy', `That’s a lot at once. Try again ${inWords(turn.retryAfter)}.`);
}

// May this example's page be read now? Once a day for the whole site, whether or not that reading works out. null: go ahead.
export async function takeExampleTurn(ctx: MutationCtx, url: string): Promise<Refusal | null> {
  const turn = await limiter.limit(ctx, 'example', { key: url });
  if (turn.ok) return null;
  return refuse(
    'busy',
    'This example was read today, and that didn’t work out. Paste another link, or try tomorrow.',
  );
}

// May this trouble be reported to Sentry again?
export async function takeReportTurn(ctx: ActionCtx, trouble: string): Promise<boolean> {
  return (await limiter.limit(ctx, 'report', { key: trouble })).ok;
}

// Takes one turn from all three limits of a paid service, or from none. null: go ahead.
export async function takePaidTurn(
  ctx: MutationCtx,
  service: 'link' | 'ask' | 'voice' | 'memory',
  houseId: string,
): Promise<Refusal | null> {
  const siteLimits = [`${service}Hour`, `${service}Site`] as const;

  const house = await limiter.check(ctx, service, { key: houseId });
  if (!house.ok) {
    return refuse('busy', `This house has used its turns for now. Try again ${inWords(house.retryAfter)}.`);
  }
  let wait = 0;
  let siteIsFull = false;
  for (const name of siteLimits) {
    const site = await limiter.check(ctx, name);
    if (site.ok) continue;
    siteIsFull = true;
    wait = Math.max(wait, site.retryAfter ?? 0);
  }
  if (siteIsFull) return refuse('busy', `HouseOS has reached its limit for now. Try again ${inWords(wait)}.`);

  await limiter.limit(ctx, service, { key: houseId });
  for (const name of siteLimits) await limiter.limit(ctx, name);
  return null;
}

function inWords(ms = 0) {
  if (ms > 90 * MINUTE) return 'tomorrow';
  if (ms > 90_000) return `in ${Math.ceil(ms / MINUTE)} minutes`;
  return 'in a minute';
}
