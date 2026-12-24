// What we ask Firecrawl for, and what we believe of its answer. Pure functions (test/page.test.mjs).
// A language model picks the lines out of the page, and the page itself may be lying to it. So the model may only quote: a size or price line
// that is not on the page word for word is dropped, and our own code (utils/sizes.ts) reads the numbers.
import { agrees, mainOf, manySizes, priceThere } from './utils/main.ts';
import { onPage, sizeQuote, wholeLines } from './utils/quotes.ts';
import { TYPES, colourFrom, isType, readLoose, readPrice, readSizes, typeFrom, type Loose, type Size, type Type } from './utils/sizes.ts';

export type Found = Size & { name: string; type: Type | null; price: number | null; currency: string | null; color: string; loose?: Loose; clash?: ('w' | 'd' | 'h')[] };

// ---------- what we ask ----------
const PROMPT = `This is a shop's page for one piece of furniture. The main product is the one the page's title and main heading name. Copy text about it only: adverts, sponsored and similar items stand above and below it. Copy every size and price line exactly as it stands, with its labels and units. Never convert, calculate, reorder or guess. If the page does not state something, leave it empty.`;
const text = (description: string) => ({ type: 'string', description }), SCHEMA = {
  type: 'object', required: ['is_furniture_product', 'name', 'size_lines'], properties: {
    is_furniture_product: { type: 'boolean', description: 'true only if the page sells one particular piece of furniture, lamp, rug, TV or plant' },
    name: text('The product name, from the main heading'), kind: { type: 'string', enum: [...TYPES, 'other'], description: 'Which of these it is' },
    size_lines: { type: 'array', items: { type: 'string' }, description: 'Exact copies of the lines that give the overall width, depth, length, diameter or height of the whole product. Prefer the "Overall" line, with its heading. Not its parts, the package, or sizes to choose from' },
    price_text: text('Exact copy of the price it costs now, with its currency sign'), currency_code: text('Three-letter currency code, only if the page states one'), colour: text('The selected colour, as the page names it'),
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
  const titles = [line(meta.title, 200), line(meta.ogTitle, 200)].filter(Boolean), main = mainOf(page, titles), rest = main?.rest ?? page; // utils/main.ts: which product is this page about?
  const said = line(j.name, 120), name = (said && onPage(said, page) && agrees(said, [...titles, main?.name ?? '']) ? said : line(main?.name, 120) || titles[0] || '').slice(0, 60).trim(); if (!name) return null;
  const type = asked ?? typeFrom(name) ?? (isType(j.kind) ? j.kind : null), lines = (Array.isArray(j.size_lines) ? j.size_lines : []).slice(0, 20).flatMap((s) => (typeof s === 'string' && s.length < 1000 && sizeQuote(s, rest)) || []);
  const code = line(j.currency_code, 3).toUpperCase(), seen = /^[A-Z]{3}$/.test(code) && new RegExp(`\\b${code}\\b`).test(page), { size: read, clash } = readSizes(lines, type, wholeLines(rest)), size = manySizes(main?.name ?? name, read), none = { price: null, currency: null };
  // The price must stand under the main heading. A currency only the model knows about, and that our reading doesn't bear out, leaves it unknown
  let price = typeof j.price_text === 'string' && j.price_text.length < 200 && main && priceThere(j.price_text, rest) ? readPrice(j.price_text, url, seen ? code : null) : none;
  if (code && !seen && price.currency !== code) price = none;
  const loose = size.w || size.d || size.h || clash.length ? null : readLoose(lines);
  return { name, type, ...size, ...price, color: colourFrom(line(j.colour, 60) || name), ...(loose && onPage(loose.text, page) ? { loose } : {}), ...(clash.length ? { clash } : {}) };
}
