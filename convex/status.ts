// Which partners are switched on. The page hides or explains the rest. Only yes or no leaves here, never a key. Three exceptions are public by
// design: Sentry's address (its DSN), where each browser sends its own errors, cleaned first (web/errors.js), the name of our Telegram bot, and
// the id WorkOS knows this app by, which every sign-in page has in its address.
import { env, query } from './_generated/server';
import { hasModel } from './model';
import { hasMemory } from './supermemory';
import { publicDsn } from './utils/report';
import { telegramBot } from './utils/texting';

export const get = query({
  args: {},
  handler: async () => ({
    firecrawl: !!env.FIRECRAWL_API_KEY,
    ask: hasModel(),
    assemblyai: !!env.ASSEMBLYAI_API_KEY,
    sentryDsn: publicDsn(env.SENTRY_DSN),
    memory: hasModel() && hasMemory(),
    workos: signIn(),
    telegram: canText() ? telegramBot(env.PHOTON_TELEGRAM_BOT) : null,
  }),
});

// `api` is only there in tests, against a local stand-in
function signIn() {
  const clientId = env.WORKOS_CLIENT_ID;
  if (!clientId) return null;
  return { clientId, ...(env.WORKOS_BASE_URL ? { api: env.WORKOS_BASE_URL } : {}) };
}

const canText = () => !!(env.PHOTON_PROJECT_ID && env.PHOTON_API_KEY && env.PHOTON_WEBHOOK_SECRET);
