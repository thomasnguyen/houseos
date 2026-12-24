// Which product is the page about? Shops put adverts and "similar items" above and below their own product, with names and prices that look just
// as real. The page's title and its main heading say which one is meant. Pure functions, tested in
// test/page.test.mjs. When this can't be settled, the price is left out rather than taken from a neighbour.
import { bare } from './quotes.ts';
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

// The name as the title spells it, when only the spaces differ: some pages run "KIVIK" and "Sofa" together in the heading
export function spelled(name: string, titles: string[]): string {
  const want = letters(name); for (const t of titles) { const marks = [...t.matchAll(/[\p{L}\p{N}]/gu)].map((m) => m.index), at = letters(t).indexOf(want); if (at >= 0 && marks.length === letters(t).length) { const s = t.slice(marks[at], marks[at + want.length - 1] + 1); if (s.split(' ').length > name.split(' ').length) return s; } }
  return name;
}

// The line with the price right under the main heading, without what is struck through or was asked before. null: none, or two that differ.
const MONEY = /[$€£¥₹]\s?\d|\d\s?(?:kr|€|£|USD|EUR|GBP|CAD|AUD)(?![a-z])/i, NEAR = 40, ROWS = 5, AMOUNT = String.raw`(?:[A-Z]{2,3}\s?)?[$€£¥₹]?\s?\d[\d.,' ]*(?:\s?(?:kr|€|£|[A-Z]{3})(?![a-z]))?`;
const BEFORE = new RegExp(String.raw`~~.*?~~|${AMOUNT}\s*off\b|\b(?:was|reg(?:ular)?|list|orig(?:inal)?(?:ly)?|compare at|rrp|msrp|save|you save)\b\.?:?(?:\s*price)?:?\s*${AMOUNT}(?:\s*\(?\d+\s?%\)?)?|\(?-?\d+\s?%(?:\s*off)?\)?`, 'gi');
const ONLY = new RegExp(String.raw`^(?:${AMOUNT}|now|our|sale|current|price|limited time offer|new|special|clearance|[\s:|*\\.,–-])+$`, 'i');
export function priceLine(rest: string): string | null {
  const rows = rest.split('\n').filter((r) => r.trim()).slice(1), first = rows.findIndex((r) => MONEY.test(r)); if (first < 0 || first > NEAR) return null;
  const found = rows.slice(first, first + ROWS).map((r) => r.replace(/\u00a0/g, ' ').replace(BEFORE, ' ').replace(/^[ \t]*[-*+•][ \t]+/, '').trim()).filter((r) => MONEY.test(r) && ONLY.test(r));
  return found.length ? found.join(' | ') : null;
}
// The money a "$" stands for, when the page says so next to a price or the word currency. null: it doesn't, or names several
export function moneyOf(page: string, meta: Record<string, unknown>): string | null {
  const given = [meta['og:price:currency'], meta['product:price:currency']].find((c) => typeof c === 'string' && /^[A-Z]{3}$/.test(c)); if (given) return given as string;
  const DOLLARS = 'USD|CAD|AUD|NZD|SGD|HKD|TWD|BZD|JMD|TTD|MXN|COP|CLP|ARS|UYU', all = new Set([...page.matchAll(new RegExp(String.raw`\b(?:[Pp]rices?|[Cc]urrency)\b[^\n]{0,40}?\b(${DOLLARS})\b`, 'g')), ...page.matchAll(new RegExp(String.raw`[$]\s?\d[\d.,]*\s?(${DOLLARS})\b`, 'g'))].map((m) => m[1])); return all.size === 1 ? [...all][0] : null;
}

// "Shelter Sofa (59.25"–92")" is sold in several lengths, and the one size on the page is only one of them: ask which.
export function manySizes(name: string, s: Size): Size {
  const m = /(\d+(?:\.\d+)?)\s*(?:["”″]|cm|in\b)?\s*[–—-]\s*(\d+(?:\.\d+)?)\s*(["”″]|cm|in\b)/i.exec(name); if (!m || s.w == null || s.d == null) return s;
  const unit = /cm/i.test(m[3]) ? 0.01 : 0.0254, long = Math.max(s.w, s.d); if (+m[1] >= +m[2] || long < +m[1] * unit - 0.01 || long > +m[2] * unit + 0.01) return s;
  return s.w >= s.d ? { ...s, w: null } : { ...s, d: null };
}
