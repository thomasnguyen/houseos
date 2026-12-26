// The app: its three components, and the partner keys it can use. Every key is optional: a feature without its key says it is off.
import { defineApp } from 'convex/server';
import { v } from 'convex/values';
import rateLimiter from '@convex-dev/rate-limiter/convex.config';
import photon from '@photon-ai/convex/convex.config';
import staticHosting from '@convex-dev/static-hosting/convex.config';

const text = v.optional(v.string());
const app = defineApp({
  httpPrefix: '/api', // our own routes (http.ts), so the site can own the root
  env: {
    FIRECRAWL_API_KEY: text,
    ASSEMBLYAI_API_KEY: text, // speech to text
    HEDRA_API_KEY: text, // the model behind Ask
    // Its backup, and the whole of Ask without Hedra: AssemblyAI's LLM Gateway when its key is set, otherwise our proxy to Cloudflare Workers AI
    ASSEMBLYAI_LLM_KEY: text,
    AI_PROXY_URL: text,
    AI_PROXY_TOKEN: text,
    SENTRY_DSN: text,
    // Texting with HouseOS. The bot is the name behind t.me/, for the page's button
    PHOTON_PROJECT_ID: text,
    PHOTON_API_KEY: text,
    PHOTON_WEBHOOK_SECRET: text,
    PHOTON_TELEGRAM_BOT: text,
    SUPERMEMORY_API_KEY: text, // what Ask remembers about a household
    WORKOS_CLIENT_ID: text, // signing in, to find your houses again. Public by design
    // Only for tests against a local stand-in
    FIRECRAWL_BASE_URL: text,
    ASSEMBLYAI_BASE_URL: text,
    HEDRA_BASE_URL: text,
    ASSEMBLYAI_LLM_URL: text,
    SENTRY_BASE_URL: text,
    PHOTON_BASE_URL: text,
    SUPERMEMORY_BASE_URL: text,
    WORKOS_BASE_URL: text,
  },
});
app.use(rateLimiter);
app.use(photon);
app.use(staticHosting, { httpPrefix: '/' });
export default app;
