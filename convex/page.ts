// What we ask Firecrawl for, and what we read out of its answer. Pure functions (test/page.test.mjs).
// Name, price and size come from the page's own text by plain rules (utils/main.ts, find.ts, sizes.ts), so the same page text always gives the same
// ones. Firecrawl's language model only says whether this is a page for one piece of furniture, and gives a hint on its kind and colour.
import { mainOf, manySizes, moneyOf, priceLine, spelled } from './utils/main.ts';
import { sizeLines } from './utils/find.ts';
import { TYPES, colourFrom, isType, typeFrom, type Type } from './utils/pieces.ts';
import { readPrice } from './utils/prices.ts';
import { readLoose, readSizes, type Loose, type Size } from './utils/sizes.ts';

export type Found = Size & { name: string; type: Type | null; price: number | null; currency: string | null; color: string; loose?: Loose; clash?: ('w' | 'd' | 'h')[] };

// ---------- what we ask ----------
const PROMPT = `This is a page from a shop. The main product is the one the page's title and main heading name. Answer about it only: adverts, sponsored and similar items stand above and below it. If the page does not state something, leave it empty.`;
const SCHEMA = {
  type: 'object', required: ['is_furniture_product'], properties: {
    is_furniture_product: { type: 'boolean', description: 'true only if the page sells one particular piece of furniture, lamp, rug, TV or plant' },
    kind: { type: 'string', enum: [...TYPES, 'other'], description: 'Which of these it is' }, colour: { type: 'string', description: 'The selected colour, as the page names it' },
  },
};
export const question = (url: string) => ({ url, formats: ['markdown', { type: 'json', prompt: PROMPT, schema: SCHEMA }], onlyMainContent: false, timeout: 60_000, maxAge: 86_400_000 });

// ---------- what we believe ----------
const LONGEST = 600_000; // characters
const line = (v: unknown, most: number) => (typeof v === 'string' ? v.replace(/[<>\p{Cc}]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, most) : '');

// null: this is not a page with one piece of furniture on it. `asked`: the kind the person said it is, which beats the page.
export function readAnswer(data: unknown, url: string, asked: Type | null): Found | null {
  const d = (data ?? {}) as { markdown?: unknown; json?: unknown; metadata?: Record<string, unknown> }, j = (d.json ?? {}) as Record<string, unknown>, meta = d.metadata ?? {}, page = typeof d.markdown === 'string' ? d.markdown.slice(0, LONGEST) : '';
  if (!page || Number(meta.statusCode ?? 200) >= 400 || (j.is_furniture_product !== true && !asked)) return null;
  const titles = [line(meta.title, 200), line(meta.ogTitle, 200)].filter(Boolean), main = mainOf(page, titles), rest = main?.rest ?? page; // which product is this page about?
  const name = (main ? spelled(line(main.name, 120), titles) : titles[0] ?? '').slice(0, 60).trim(); if (!name) return null;
  const type = asked ?? typeFrom(name) ?? typeFrom(titles[0] ?? '') ?? (isType(j.kind) ? j.kind : null), lines = sizeLines(rest), { size: read, clash } = readSizes(lines, type), size = manySizes(main?.name ?? name, read);
  const cost = main && priceLine(rest), price = cost ? readPrice(cost, url, moneyOf(page, meta)) : { price: null, currency: null }; // no main heading, no price: it could be a neighbour's
  const loose = size.w || size.d || size.h || clash.length ? null : readLoose(lines), plain = colourFrom(name, '') || colourFrom(line(j.colour, 60));
  return { name, type, ...size, ...price, color: plain, ...(loose ? { loose } : {}), ...(clash.length ? { clash } : {}) };
}
