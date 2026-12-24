// A language model says it copied these words from a page. Are they really there, and are they about the piece itself, not its box? Pure
// functions, tested in test/page.test.mjs. When the page leaves room for doubt the quote is dropped, and the person is asked instead.
import { BOX } from './sizes.ts';

// Letters and numbers only, without the marks that begin a line of a list
export const bare = (s: string) => s.replace(/^[ \t]*[-*+•][ \t]+/gm, '').toLowerCase().replace(/[“”″]|''/g, '"').replace(/[’‘′]/g, "'").replace(/[–—−]/g, '-').replace(/[^\p{L}\p{N}.,/"'$£€¥₹-]/gu, '');
const digit = (c: string | undefined) => !!c && /\d/.test(c);
// Where the quote stands on the page, word for word. Spaces, table lines and bold marks don't count; half a number doesn't either.
export function places(q: string, p: string): number[] {
  const at: number[] = []; if (q.length < 2) return at;
  for (let i = p.indexOf(q); i >= 0 && at.length < 50; i = p.indexOf(q, i + 1)) if (!(digit(q[0]) && digit(p[i - 1])) && !(digit(q.at(-1)) && digit(p[i + q.length]))) at.push(i);
  return at;
}
export const onPage = (quote: string, page: string) => places(bare(quote), bare(page)).length > 0;

// ---------- sizes ----------
const SIDE = /\b(width|depth|height|length|diameter)\b/i, VALUE = /^\d[\d.,/½¼¾⅛⅜⅝⅞⅓⅔-]*(mm|cm|m|in|inches|ft|"|')?\.?$/;
const isValue = (row: string) => VALUE.test(bare(row)), isLabel = (row: string) => !digit(row.match(/\d/)?.[0]) && row.length < 60 && SIDE.test(row);
const OURS = /general|overall|assembled|product/g, THEIRS = /box|packag|packed|carton|shipping|parcel|interior|inner|inside/g; // in letters without spaces
// Which of the two was named last? null: neither
function named(words: string): 'ours' | 'theirs' | null {
  const last = (r: RegExp) => [...words.matchAll(r)].at(-1)?.index ?? -1, a = last(OURS), b = last(THEIRS); return a < 0 && b < 0 ? null : b > a ? 'theirs' : 'ours';
}

// A line with sizes, ready to read, or null when it is not on the page or is about the box or the inside: we look at the words before it, and
// up to the heading above it. A label and its number on two lines are put together only in a list that clearly starts with a label.
export function sizeQuote(quote: string, page: string): string | null {
  const rows = page.split('\n').filter((r) => /[\p{L}\p{N}]/u.test(r)), starts: number[] = []; let p = '';
  for (const r of rows) { starts.push(p.length); p += bare(r); }
  const q = bare(quote), rowAt = (i: number) => starts.findLastIndex((s) => s <= i);
  const good = places(q, p).some((i) => {
    const first = rowAt(i), last = rowAt(i + q.length - 1), before = named(p.slice(starts[first], i)); if (before === 'theirs') return false;
    if (last > first && rows.slice(first, last + 1).some(isValue)) {
      let a = first, b = last; const inList = (r: string | undefined) => r !== undefined && (isValue(r) || isLabel(r)); while (first - a < 40 && inList(rows[a - 1])) a--; while (b - last < 40 && inList(rows[b + 1])) b++;
      if (first - a === 40 || b - last === 40) return false; // too long to see where it starts
      const from = rows.slice(a, b + 1), list = inList(from[0]) ? from : from.slice(1); if (list.length % 2 || !list.every((r, k) => (k % 2 ? isValue(r) : isLabel(r)))) return false;
    }
    if (before === 'ours') return true;
    for (let k = first - 1; k >= 0 && k > first - 20; k--) {
      if (new RegExp(`^(${THEIRS.source})`).test(bare(rows[k]))) return false; // "Box 1 of 2"
      if (!/\d/.test(rows[k]) && !isLabel(rows[k])) return !(rows[k].length < 60 && (named(bare(rows[k])) === 'theirs' || BOX.test(rows[k].toLowerCase())));
    }
    return true;
  });
  return good ? quote.split('\n').filter((r) => r.trim()).reduce((all, r) => all + (all && isValue(r) && isLabel(all.split('\n').at(-1)!) ? ' ' : all ? '\n' : '') + r, '') : null;
}

// Other lines of the page that speak of the whole piece's size, whether or not the model quoted them: they may contradict the ones it did
const WHOLE = /\b(overall|dimensions?|product size|measures)\b/i;
export function wholeLines(page: string): string[] {
  const rows = page.split('\n').filter((r) => /[\p{L}\p{N}]/u.test(r)), found = new Set<string>();
  rows.forEach((r, i) => {
    if (found.size >= 20 || !/\d/.test(r) || r.length > 600 || r.includes('](')) return;
    const above = rows[i - 1] ?? '', head = !WHOLE.test(r) && r.length < 80 && above.length < 60 && !/\d/.test(above) && WHOLE.test(above) ? above.trim() + ' ' : '';
    if ((head || WHOLE.test(r)) && sizeQuote(r, page)) found.add(head + r.trim());
  });
  return [...found];
}
