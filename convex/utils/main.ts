// Which product is the page about? Shops put adverts and "similar items" above and below their own product, with names and prices that look just
// as real, and a language model can pick those. The page's title and its main heading say which one is meant. Pure functions, tested in
// test/page.test.mjs. When this can't be settled, the price is left out rather than taken from a neighbour.
import { bare, places } from './quotes.ts';
import type { Size } from './sizes.ts';

const letters = (s: string) => bare(s).replace(/[^\p{L}\p{N}]/gu, '');
const plain = (row: string) => row.replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/[*_\\]+/g, '').trim(); // a link's words, without its address

// Do most words of this name stand in one of the titles? "Bamboo King bed frame" is not "Platform Bed & Reviews".
export function agrees(name: string, titles: string[]): boolean {
  const words = name.split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 2); if (!words.length) return false;
  return titles.some((t) => { const all = letters(t), hits = words.filter((w) => all.includes(letters(w))).length; return hits * 3 >= words.length * 2 && (hits > 1 || all.startsWith(letters(name))); });
}

// The main product's heading, and the page from there on. null: no heading says what the title says.
export function mainOf(page: string, titles: string[]): { name: string; rest: string } | null {
  const heads = [...page.matchAll(/^[ \t]*(?:\d+\.|[-*+•])?[ \t]*(#{1,3})[ \t]+(.+)$/gm)].map((m) => ({ level: m[1].length, name: plain(m[2]), at: m.index })).filter((h) => agrees(h.name, titles));
  const best = Math.min(...heads.map((h) => h.level)), head = heads.find((h) => h.level === best); return head ? { name: head.name, rest: page.slice(head.at) } : null;
}

// Is this price the one right under the main heading, and not one struck through or an advert's further down?
const MONEY = /[$€£¥₹]\s?\d|\d\s?(?:kr|€|£|USD|EUR|GBP|CAD|AUD)(?![a-z])/i, NEAR = 40, ROWS = 5;
export function priceThere(quote: string, rest: string): boolean {
  const rows = rest.split('\n').filter((r) => r.trim()).slice(1), first = rows.findIndex((r) => MONEY.test(r)); if (first < 0 || first > NEAR) return false;
  return rows.slice(first, first + ROWS).some((r) => places(bare(quote), bare(r.replace(/~~.*?~~/g, ' '))).length > 0);
}

// "Shelter Sofa (59.25"–92")" is sold in several lengths, and the one size on the page is only one of them: ask which.
export function manySizes(name: string, s: Size): Size {
  const m = /(\d+(?:\.\d+)?)\s*(?:["”″]|cm|in\b)?\s*[–—-]\s*(\d+(?:\.\d+)?)\s*(["”″]|cm|in\b)/i.exec(name); if (!m || s.w == null || s.d == null) return s;
  const unit = /cm/i.test(m[3]) ? 0.01 : 0.0254, long = Math.max(s.w, s.d); if (+m[1] >= +m[2] || long < +m[1] * unit - 0.01 || long > +m[2] * unit + 0.01) return s;
  return s.w >= s.d ? { ...s, w: null } : { ...s, d: null };
}
