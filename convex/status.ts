// Which partners are switched on. The page hides or explains the rest. Only yes or no leaves here, never a key. The one exception is Sentry's
// address (its DSN), which is public by design: each browser sends its own errors there, cleaned first (web/errors.js).
import { env, query } from './_generated/server';
import { hasModel } from './model';
import { publicDsn } from './utils/report';

export const get = query({
  args: {},
  handler: async () => ({
    firecrawl: !!env.FIRECRAWL_API_KEY,
    ask: hasModel(),
    assemblyai: !!env.ASSEMBLYAI_API_KEY,
    sentryDsn: publicDsn(env.SENTRY_DSN),
  }),
});
