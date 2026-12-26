// Which partners are switched on. The page hides or explains the rest. Only yes or no leaves here, never a key. Two exceptions are public by
// design: Sentry's address (its DSN), where each browser sends its own errors, cleaned first (web/errors.js), and the name of our Telegram bot.
import { env, query } from './_generated/server';
import { hasModel } from './model';
import { publicDsn } from './utils/report';
import { telegramBot } from './utils/texting';

export const get = query({
  args: {},
  handler: async () => ({
    firecrawl: !!env.FIRECRAWL_API_KEY,
    ask: hasModel(),
    assemblyai: !!env.ASSEMBLYAI_API_KEY,
    sentryDsn: publicDsn(env.SENTRY_DSN),
    telegram: canText() ? telegramBot(env.PHOTON_TELEGRAM_BOT) : null,
  }),
});

const canText = () => !!(env.PHOTON_PROJECT_ID && env.PHOTON_API_KEY && env.PHOTON_WEBHOOK_SECRET);
