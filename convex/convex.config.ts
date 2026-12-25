// The app: its two components, and the partner keys it can use. Every key is optional: a feature without its key says it is off.
import { defineApp } from 'convex/server';
import { v } from 'convex/values';
import rateLimiter from '@convex-dev/rate-limiter/convex.config';
import staticHosting from '@convex-dev/static-hosting/convex.config';

const text = v.optional(v.string());
const app = defineApp({
  httpPrefix: '/api', // our own routes (http.ts), so the site can own the root
  env: {
    FIRECRAWL_API_KEY: text,
    ASSEMBLYAI_API_KEY: text,
    SENTRY_DSN: text,
    // The model behind Ask
    AI_PROXY_URL: text,
    AI_PROXY_TOKEN: text,
    // Only for tests against a local stand-in
    FIRECRAWL_BASE_URL: text,
    ASSEMBLYAI_BASE_URL: text,
    SENTRY_BASE_URL: text,
  },
});
app.use(rateLimiter);
app.use(staticHosting, { httpPrefix: '/' });
export default app;
