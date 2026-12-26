// A partner's failure, told to Sentry from the server. A report is built here from our own words only: which partner, what sort of trouble and
// the HTTP status. No link, question, house or visitor is passed in, so none can leave. Errors in the browser are web/errors.js.
import { env, type ActionCtx } from '../_generated/server';
import { takeReportTurn } from './limits';
import { PartnerError } from './partner';

const PATIENCE = 5_000; // ms

type Partner = 'firecrawl' | 'model' | 'assemblyai' | 'supermemory';

// Called after the person has their answer. It never throws: a failed report must not become a second failure.
export async function report(ctx: ActionCtx, partner: Partner, e: unknown): Promise<void> {
  const address = envelopeAddress(publicDsn(env.SENTRY_DSN));
  if (!address) return;
  const trouble = e instanceof PartnerError ? e.trouble : 'error';
  const status = e instanceof PartnerError ? e.status : 0;
  try {
    if (!(await takeReportTurn(ctx, `${partner} ${trouble}`))) return; // the same trouble again: Sentry knows
    const response = await fetch(address.url, {
      method: 'POST',
      headers: {
        'content-type': 'application/x-sentry-envelope',
        'x-sentry-auth': `Sentry sentry_version=7, sentry_client=houseos/1.0, sentry_key=${address.key}`,
      },
      body: envelope(partner, trouble, status),
      signal: AbortSignal.timeout(PATIENCE),
    });
    if (!response.ok) console.warn(`sentry: ${response.status}`);
  } catch {
    console.warn('sentry: a report could not be sent');
  }
}

// Sentry's format: three lines of JSON
function envelope(partner: Partner, trouble: string, status: number): string {
  const event_id = crypto.randomUUID().replaceAll('-', '');
  const event = {
    event_id,
    timestamp: Date.now() / 1000,
    platform: 'other',
    level: 'error',
    message: `${partner}: ${trouble}`,
    tags: { side: 'server', partner, trouble, status: String(status || 'none') },
    fingerprint: ['partner', partner, trouble],
  };
  return [{ event_id }, { type: 'event' }, event].map((line) => JSON.stringify(line)).join('\n');
}

// An old address with a secret half, or a key pasted here by mistake, is no address
export function publicDsn(dsn: string | undefined): string | null {
  return dsn && /^https:\/\/\w+@[\w.-]+\/\d+$/.test(dsn) ? dsn : null;
}

function envelopeAddress(dsn: string | null) {
  if (!dsn) return null;
  const { username: key, origin, pathname } = new URL(dsn);
  return { key, url: `${env.SENTRY_BASE_URL || origin}/api${pathname}/envelope/` };
}
