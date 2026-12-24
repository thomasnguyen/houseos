// The one HTTP route, /api/health. When the page is served from Convex (static hosting), it asks here whether server.js and its AI are
// about. They are not, so the answer is no; the page also learns which deployment to connect to.
import { httpRouter } from 'convex/server';
import { env, httpAction } from './_generated/server';

const http = httpRouter();

http.route({
  path: '/health',
  method: 'GET',
  handler: httpAction(async () => {
    const answer = { claude: false, ai: null, backup: false, convex: env.CONVEX_CLOUD_URL };
    return Response.json(answer, { headers: { 'cache-control': 'no-store' } });
  }),
});

export default http;
