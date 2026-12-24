// Bundles the browser libraries that live mode needs into one file: web/vendor/live.js. Run: npm run vendor
// The page has no build step, so the bundle is checked in. It holds no keys and no addresses.
import { build } from 'esbuild';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url))), outfile = path.join(root, 'web/vendor/live.js');
const out = await build({
  stdin: {
    resolveDir: root,
    contents: `export { ConvexClient } from 'convex/browser';
      export { anyApi } from 'convex/server';
      export { init, captureException, captureMessage, addBreadcrumb, setTag, setUser, withScope, getClient, flush } from '@sentry/browser';`,
  },
  bundle: true, format: 'esm', platform: 'browser', target: 'es2022', minify: true, legalComments: 'linked', outfile, metafile: true,
  define: { 'process.env.NODE_ENV': '"production"', __SENTRY_DEBUG__: 'false' },
});
const size = Object.entries(out.metafile.outputs).find(([f]) => f.endsWith('live.js'))[1].bytes;
console.log(`${outfile} ${Math.round(size / 1024)} KB`);
