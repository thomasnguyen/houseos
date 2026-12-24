// Rate limits. Everything that costs money has two: one for the house and one for the whole site, because anyone can make a new house.
import { DAY, HOUR, MINUTE, RateLimiter } from '@convex-dev/rate-limiter';
import { components } from '../_generated/api';
import type { MutationCtx } from '../_generated/server';
import { no } from './access';

const limiter = new RateLimiter(components.rateLimiter, {
  create: { kind: 'token bucket', rate: 200, period: HOUR }, // new houses, whole site
  save: { kind: 'token bucket', rate: 120, period: MINUTE }, beat: { kind: 'token bucket', rate: 600, period: MINUTE },
  link: { kind: 'token bucket', rate: 12, period: HOUR }, linkSite: { kind: 'fixed window', rate: 200, period: DAY }, // Firecrawl
  ask: { kind: 'token bucket', rate: 20, period: HOUR }, askSite: { kind: 'fixed window', rate: 400, period: DAY }, // Hedra
  voice: { kind: 'token bucket', rate: 20, period: HOUR }, voiceSite: { kind: 'fixed window', rate: 200, period: DAY }, // AssemblyAI
});
const wait = (ms = 0) => (ms > 90 * MINUTE ? 'tomorrow' : ms > 90_000 ? `in ${Math.ceil(ms / MINUTE)} minutes` : 'in a minute');

// Takes one turn from a limit that costs nothing. null: go ahead.
export async function slow(ctx: MutationCtx, name: 'create' | 'save' | 'beat', key?: string) {
  const s = await limiter.limit(ctx, name, { key });
  return s.ok ? null : no('busy', `That’s a lot at once. Try again ${wait(s.retryAfter)}.`);
}
// Takes one turn from both limits of a paid service, or from neither. null: go ahead.
export async function spend(ctx: MutationCtx, name: 'link' | 'ask' | 'voice', house: string) {
  const site = `${name}Site` as const, own = await limiter.check(ctx, name, { key: house }), all = await limiter.check(ctx, site);
  if (!own.ok) return no('busy', `This house has used its turns for now. Try again ${wait(own.retryAfter)}.`);
  if (!all.ok) return no('busy', `HouseOS has reached its limit for now. Try again ${wait(all.retryAfter)}.`);
  await limiter.limit(ctx, name, { key: house }); await limiter.limit(ctx, site); return null;
}
