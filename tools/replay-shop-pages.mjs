// Replay previously captured Firecrawl responses in memory. No network, partner calls, or raw page text is written.
// The directory is private and may contain sensitive metadata; never add the captures to the public repository.
//   node tools/replay-shop-pages.mjs --dir /path/to/captures
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { readAnswer } from '../convex/utils/page.ts';
import { score } from './links-test.mjs';

const n = process.argv.indexOf('--dir');
if (n < 0 || !process.argv[n + 1]) throw new Error('Supply the private capture directory with --dir.');
const dir = process.argv[n + 1], links = JSON.parse(readFileSync(new URL('../test/links/links.json', import.meta.url))).links;
const truth = JSON.parse(readFileSync(new URL('../test/links/truth.json', import.meta.url))).links;
const rows = [];
for (const folder of ['look', 'look-held']) for (const file of readdirSync(join(dir, folder)).filter((s) => s.endsWith('.json')).sort()) {
  const id = file.slice(0, -5), entry = links.find((x) => x.id === id);
  if (!entry) throw new Error(`Unknown saved response: ${id}`);
  const saved = JSON.parse(readFileSync(join(dir, folder, file))), meta = saved.meta || {};
  // Keep only fields used by the parser. Never print or copy the full metadata; some sites put credentials in it.
  const metadata = { title: typeof saved.title === 'string' ? saved.title : meta.title, ogTitle: meta.ogTitle, statusCode: saved.status || 200 };
  for (const key of ['og:price:currency', 'product:price:currency']) if (typeof meta[key] === 'string' && /^[A-Z]{3}$/.test(meta[key])) metadata[key] = meta[key];
  const p = readAnswer({ markdown: saved.markdown, json: saved.json, metadata }, entry.url, null);
  const status = !p ? 'failed' : !p.type || !p.w || !p.d || !p.h ? 'needs_size' : 'ready';
  const classification = score({ status, product: p }, truth[id]).score;
  const row = { id, set: entry.set, truth: truth[id]?.truth || 'unknown', classification, status,
    w: p?.w ?? null, d: p?.d ?? null, h: p?.h ?? null, price: p?.price ?? null, currency: p?.currency ?? null, clash: p?.clash || [] };
  // The old development notes identify the true target and the sponsored advert; this is not an independent check.
  if (id === 'wayfair-bed') row.targetMatchesNotes = /platform/i.test(p?.name || '') && !/bamboo/i.test(p?.name || '') && p?.price === 219.99;
  if (id === 'wayfair-table') row.targetMatchesNotes = /rectangular/i.test(p?.name || '') && !/harris/i.test(p?.name || '') && p?.price === 216.99;
  rows.push(row);
  console.log(JSON.stringify(row));
}
const counts = {};
for (const row of rows) counts[row.classification] = (counts[row.classification] || 0) + 1;
console.log(JSON.stringify({ capturedResponses: rows.length, counts, note: 'Old, selected captures; parser replay only. Not a new Firecrawl call or holdout score.' }));
