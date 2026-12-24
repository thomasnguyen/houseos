// What we ask Firecrawl for, and what we believe of its answer. Pure functions, tested in test/page.test.mjs.
// A language model picks the lines out of the page, and the page itself may be lying to it. So the model may only quote: a size or price line
// that does not stand on the page word for word is dropped, and our own code (sizes.ts) reads the numbers. The model never gives a number.
import { TYPES, colourFrom, isType, readPrice, readSize, typeFrom, type Size, type Type } from './sizes.ts';

export type Found = Size & { name: string; type: Type | null; price: number | null; currency: string | null; color: string };

// ---------- the link ----------
const HOME = /(^|\.)(localhost|local|internal|intranet|lan|home|corp|test|example|invalid|onion|arpa)$/;
// A public https page, without the parts that only track people. null: we won't open it.
export function cleanUrl(raw: string): { url: string; shop: string } | null {
  if (raw.length > 2000) return null;
  let u: URL; try { u = new URL(raw.trim()); } catch { return null; }
  const host = u.hostname.toLowerCase().replace(/\.$/, '');
  if (u.protocol !== 'https:' || u.username || u.password || u.port || !/^[a-z0-9.-]+\.[a-z][a-z0-9-]+$/.test(host) || HOME.test(host)) return null; // no IP address ends in a letter
  for (const k of [...u.searchParams.keys()]) if (/^(utm_.*|gclid|gbraid|wbraid|fbclid|msclkid|mc_[ce]id|_ga|srsltid|ref)$/i.test(k)) u.searchParams.delete(k);
  u.hash = ''; return { url: u.href, shop: host.replace(/^www\d?\./, '') };
}

// ---------- the question ----------
const PROMPT = `This is a shop's page for one piece of furniture. Copy text about that main product only, never about related or recommended products. Every size and price line must be copied exactly as it stands on the page, with its labels and units. Never convert, calculate, reorder or guess. If the page does not state something, leave it empty.`;
const text = (description: string) => ({ type: 'string', description }), SCHEMA = {
  type: 'object', required: ['is_furniture_product', 'name', 'size_lines'], properties: {
    is_furniture_product: { type: 'boolean', description: 'true only if the page sells one particular piece of furniture, lamp, rug, TV or plant' },
    name: text('The product name as shown'), kind: { type: 'string', enum: [...TYPES, 'other'], description: 'Which of these it is' },
    size_lines: { type: 'array', items: { type: 'string' }, description: 'Exact copies of the lines that give the overall width, depth, length, diameter or height of the whole product. Not the seat, arms, legs or the package' },
    price_text: text('Exact copy of the price it costs now, with its currency sign'), currency_code: text('Three-letter currency code, only if the page states one'), colour: text('The selected colour, as the page names it'),
  },
};
export const question = (url: string) => ({ url, formats: ['markdown', { type: 'json', prompt: PROMPT, schema: SCHEMA }], onlyMainContent: false, timeout: 60_000, maxAge: 86_400_000 }); // a copy up to a day old will do

// ---------- the answer ----------
const bare = (s: string) => s.toLowerCase().replace(/[“”″]|''/g, '"').replace(/[’‘′]/g, "'").replace(/[–—−]/g, '-').replace(/[^\p{L}\p{N}.,/"'$£€¥₹-]/gu, '');
// Does the quote stand on the page, word for word? Spaces, table lines and bold marks don't count; half a number doesn't either.
export function onPage(quote: string, page: string): boolean {
  const q = bare(quote), p = bare(page), digit = (c: string | undefined) => !!c && /\d/.test(c); if (q.length < 2) return false;
  for (let i = p.indexOf(q); i >= 0; i = p.indexOf(q, i + 1)) if (!(digit(q[0]) && digit(p[i - 1])) && !(digit(q.at(-1)) && digit(p[i + q.length]))) return true;
  return false;
}
const line = (v: unknown, most: number) => (typeof v === 'string' ? v.replace(/[<>\p{Cc}]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, most) : '');

// null: this is not a page with one piece of furniture on it. `asked`: the kind the person said it is, which beats the page.
export function readAnswer(data: unknown, url: string, asked: Type | null): Found | null {
  const d = (data ?? {}) as { markdown?: unknown; json?: unknown; metadata?: { title?: unknown; statusCode?: unknown } }, j = (d.json ?? {}) as Record<string, unknown>, page = typeof d.markdown === 'string' ? d.markdown : '';
  if (!page || Number(d.metadata?.statusCode ?? 200) >= 400 || (j.is_furniture_product !== true && !asked)) return null;
  const said = line(j.name, 120), name = (said && onPage(said, page) ? said : line(d.metadata?.title, 120)).slice(0, 60).trim(); if (!name) return null;
  const type = asked ?? typeFrom(name) ?? (isType(j.kind) ? j.kind : null), lines = (Array.isArray(j.size_lines) ? j.size_lines : []).filter((s): s is string => typeof s === 'string' && s.length < 1000 && onPage(s, page)).slice(0, 20);
  const price = typeof j.price_text === 'string' && j.price_text.length < 200 && onPage(j.price_text, page) ? readPrice(j.price_text, url, line(j.currency_code, 3)) : { price: null, currency: null };
  return { name, type, ...readSize(lines, type), ...price, color: colourFrom(`${line(j.colour, 60)} `.trim() || name) };
}
