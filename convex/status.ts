// Which partners are switched on. The page hides or explains the rest. Only yes or no leaves here, never a key; a Sentry DSN is public by design.
import { env, query } from './_generated/server';

export const get = query({
  args: {},
  handler: async () => ({ firecrawl: !!env.FIRECRAWL_API_KEY, hedra: !!env.HEDRA_API_KEY, assemblyai: !!env.ASSEMBLYAI_API_KEY, sentryDsn: env.SENTRY_DSN || null }),
});
