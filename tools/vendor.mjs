// Bundles the browser libraries that live mode needs into two files: web/vendor/live.js, and web/vendor/account.js (WorkOS AuthKit), which only
// someone who signs in downloads. Run: npm run vendor
// The page has no build step, so the bundles are checked in. They hold no keys and no addresses.
import { build } from 'esbuild';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
async function bundle(name, contents) {
  const outfile = path.join(root, 'web/vendor', name);
  const out = await build({
    stdin: { resolveDir: root, contents },
    bundle: true, format: 'esm', platform: 'browser', target: 'es2022', minify: true, legalComments: 'linked', outfile, metafile: true,
    define: { 'process.env.NODE_ENV': '"production"', __SENTRY_DEBUG__: 'false' },
  });
  const size = Object.entries(out.metafile.outputs).find(([f]) => f.endsWith(name))[1].bytes;
  console.log(`${outfile} ${Math.round(size / 1024)} KB`);
}
await bundle('live.js', `export { ConvexClient } from 'convex/browser';
      export { anyApi } from 'convex/server';
      export { init, captureException, captureMessage, addBreadcrumb, setTag, setUser, withScope, getClient, flush } from '@sentry/browser';`);
await bundle('account.js', `export { createClient, LoginRequiredError } from '@workos-inc/authkit-js';`);
