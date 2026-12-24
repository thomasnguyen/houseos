// Rate limits. Everything that costs money has three: one for the house, and an hour's and a day's for the whole site, because anyone can
// make a new house. The hour's keeps one script from using up everybody's day in seconds.
import { DAY, HOUR, MINUTE, RateLimiter } from '@convex-dev/rate-limiter';
import { components } from '../_generated/api';
import type { MutationCtx } from '../_generated/server';
import { refuse } from './access';

const limiter = new RateLimiter(components.rateLimiter, {
  create: { kind: 'token bucket', rate: 120, period: HOUR, capacity: 20 }, // new houses, whole site
  save: { kind: 'token bucket', rate: 120, period: MINUTE }, beat: { kind: 'token bucket', rate: 600, period: MINUTE },
  linkHour: { kind: 'token bucket', rate: 40, period: HOUR }, askHour: { kind: 'token bucket', rate: 80, period: HOUR }, voiceHour: { kind: 'token bucket', rate: 40, period: HOUR }, // whole site
  link: { kind: 'token bucket', rate: 12, period: HOUR }, linkSite: { kind: 'fixed window', rate: 200, period: DAY }, // Firecrawl
  ask: { kind: 'token bucket', rate: 20, period: HOUR }, askSite: { kind: 'fixed window', rate: 400, period: DAY }, // the model behind Ask
  voice: { kind: 'token bucket', rate: 20, period: HOUR }, voiceSite: { kind: 'fixed window', rate: 200, period: DAY }, // AssemblyAI
});
const wait = (ms = 0) => (ms > 90 * MINUTE ? 'tomorrow' : ms > 90_000 ? `in ${Math.ceil(ms / MINUTE)} minutes` : 'in a minute');

// Takes one turn from a limit that costs nothing. null: go ahead.
export async function takeFreeTurn(ctx: MutationCtx, name: 'create' | 'save' | 'beat', key?: string) {
  const s = await limiter.limit(ctx, name, { key });
  return s.ok ? null : refuse('busy', `That’s a lot at once. Try again ${wait(s.retryAfter)}.`);
}
// Takes one turn from all three limits of a paid service, or from none. null: go ahead.
export async function takePaidTurn(ctx: MutationCtx, name: 'link' | 'ask' | 'voice', house: string) {
  const hour = `${name}Hour` as const, site = `${name}Site` as const, own = await limiter.check(ctx, name, { key: house }), all = [await limiter.check(ctx, hour), await limiter.check(ctx, site)], shut = all.filter((s) => !s.ok);
  if (!own.ok) return refuse('busy', `This house has used its turns for now. Try again ${wait(own.retryAfter)}.`);
  if (shut.length) return refuse('busy', `HouseOS has reached its limit for now. Try again ${wait(Math.max(...shut.map((s) => s.retryAfter ?? 0)))}.`);
  await limiter.limit(ctx, name, { key: house }); await limiter.limit(ctx, hour); await limiter.limit(ctx, site); return null;
}
