// Which partners are switched on. The page hides or explains the rest. Only yes or no leaves here, never a key. The one exception is Sentry's
// address (its DSN), which is public by design: each browser sends its own errors there, cleaned first (web/errors.js).
import { env, query } from './_generated/server';
import { hasModel } from './model';

const PUBLIC_DSN = /^https:\/\/\w+@[\w.-]+\/\d+$/; // an old one with a secret half, or a key pasted here by mistake, stays on the server

export const get = query({
  args: {},
  handler: async () => ({
    firecrawl: !!env.FIRECRAWL_API_KEY, ask: hasModel(), hedra: !!env.HEDRA_API_KEY, assemblyai: !!env.ASSEMBLYAI_API_KEY,
    sentryDsn: env.SENTRY_DSN && PUBLIC_DSN.test(env.SENTRY_DSN) ? env.SENTRY_DSN : null,
  }),
});
