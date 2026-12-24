// Finds the lines of a shop's page that give the size of the whole piece. Plain rules, no language model: the same page always gives the same lines.
// Which of them agree, and what the numbers are, is decided in sizes.ts. Pure functions, tested in test/page.test.mjs.
import { sizeQuote } from './quotes.ts';
import { BOX, measure } from './sizes.ts';

const WHOLE = /\b(overall|dimensions?|measurements?|product size|measures)\b/i; // words that speak of the piece's size
const LABEL = /^(?:(?:overall|total|assembled|product|item|max\.?|min\.?)\s+)?(?:width|depth|height|length|diameter)(?![a-z])/i; // a line that begins with a side: "Width: 84 in"
const PIECE = /^(?:other |general |overall |product |item |assembled |total )*(?:dimensions?|measurements?|sizes?)\b/i; // a heading over the piece's own sizes
const words = (r: string) => r.replace(/^[\s|>]*(?:[-*+•]\s+|#+\s*)?/, '').replace(/[*_|]+/g, ' ').replace(/\s+/g, ' ').trim();
const digits = (r: string) => /\d/.test(r), few = (r: string | undefined): r is string => !!r && r.length < 60 && !digits(r); // a heading or a label

const THREE = /^sizes?\b[^\d]{0,12}\d[^a-z]*?(?:mm|cm|in|m)?\s*[x×]\s*\d[^a-z]*?(?:mm|cm|in|m)?\s*[x×]\s*\d/i; // "Size 228 x 95 x 83 cm": three numbers, no sides

export function sizeLines(page: string): string[] {
  const raw = page.split('\n').filter((r) => /[\p{L}\p{N}]/u.test(r)), rows = raw.map(words), ours = new Set<string>(), maybe = new Set<string>(); // ours: the page says it is about the whole piece
  const take = (to: Set<string>, quote: string, line = quote) => { if (to.size < 40 && sizeQuote(quote, page)) to.add(line); };
  const sides = (s: string) => { const m = measure([s], null); return (['w', 'd', 'h'] as const).filter((k) => m[k] != null).length + (m.w != null && m.d == null && m.h != null && /\d\s*["”']*\s*l\b|\blength\b/i.test(s) ? 1 : 0); };
  // One side a line, or its name on one line and the number on the next: how many rows it takes, and the line. null: neither
  const single = (i: number) => {
    if (raw[i]?.includes('](') || !/\b(?:width|depth|height|length|diameter)(?![a-z])/i.test(rows[i] ?? '') || rows[i].length > 80) return null;
    if (digits(rows[i])) return { n: 1, line: rows[i], own: LABEL.test(rows[i]) };
    const next = rows[i + 1]; return next && /^\d/.test(next) && next.length < 25 ? { n: 2, line: `${rows[i]} ${next}`, own: LABEL.test(rows[i]) } : null;
  };
  let done = 0; // the end of the last such list
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i], above = rows[i - 1]; if (raw[i].includes('](')) continue;
    if (digits(r) && r.length < 700) { // everything in one line
      const all = sides(r) >= 3, head = few(above) ? above : ''; if (THREE.test(r)) take(ours, raw[i].trim(), r); else if (WHOLE.test(r) ? r.length < 160 || all : head && WHOLE.test(head) && !LABEL.test(r) && r.length < 80) take(ours, raw[i].trim(), (WHOLE.test(r) ? '' : head + ' ') + r);
      else if (all && r.length < 160) take(maybe, raw[i].trim(), head ? `${head} ${r}` : r);
    }
    if (few(r) && PIECE.test(r) && !BOX.test(r.toLowerCase())) for (let k = i + 1; k < i + 31 && rows[k]; k++) { // a list under "Measurements"
      if (/^\s*#/.test(raw[k]) || (few(rows[k]) && (BOX.test(rows[k].toLowerCase()) || PIECE.test(rows[k])))) break;
      const s = single(k); if (s) { take(ours, raw.slice(k, k + s.n).join('\n'), s.line); k += s.n - 1; }
    }
    const list = []; for (let k = i, s; i >= done && (s = single(k)); k += s.n) list.push({ ...s, at: k }); // a list with no heading: at least two different sides in a row
    if (list.length) { if (new Set(list.filter((s) => s.own).map((s) => /width|depth|height|length|diameter/i.exec(s.line)![0].toLowerCase())).size > 1) for (const s of list) take(maybe, raw.slice(s.at, s.at + s.n).join('\n'), s.line); done = i + list.reduce((n, s) => n + s.n, 0); }
  }
  return [...(ours.size && measured([...ours]) ? ours : [...ours, ...maybe])];
}
const measured = (lines: string[]) => { const m = measure(lines, null); return m.w != null || m.d != null || m.h != null || m.clash.length > 0 || lines.some((l) => (l.match(/\d\s*(?:mm|cm|m|in|["”])?\s*[x×]\s*\d/gi) ?? []).length > 1); };
