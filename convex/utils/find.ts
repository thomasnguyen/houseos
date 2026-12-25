// Finds the lines of a shop's page that give the size of the whole piece. Plain rules, no language model: the same page always gives the same lines.
// Which of them agree, and what the numbers are, is decided in sizes.ts. Pure functions, tested in test/page.test.mjs.
import { sizeQuote } from './quotes.ts';
import { BOX, measure } from './sizes.ts';

const MOST_LINES = 40;
const LONGEST_LIST = 30; // rows under a heading

export function sizeLines(page: string): string[] {
  const raw = page.split('\n').filter((row) => /[\p{L}\p{N}]/u.test(row));
  const rows = raw.map(words);
  const sure = new Set<string>(); // the page says these are about the whole piece
  const maybe = new Set<string>();
  // `quote`: the words as they stand on the page. `line`: the same, ready to read.
  const take = (to: Set<string>, quote: string, line: string) => {
    if (to.size < MOST_LINES && sizeQuote(quote, page)) to.add(line);
  };

  let done = 0; // the end of the last list without a heading
  for (let i = 0; i < rows.length; i++) {
    if (isLink(raw[i])) continue;

    const whole = wholeSize(rows[i], rows[i - 1]);
    if (whole) take(whole.isSure ? sure : maybe, raw[i].trim(), whole.line);

    if (isPieceHeading(rows[i])) {
      for (const side of listUnder(raw, rows, i)) take(sure, side.quote, side.line);
    }

    if (i < done) continue;
    const list = sidesInARow(raw, rows, i);
    if (differentSides(list) > 1) for (const side of list) take(maybe, side.quote, side.line);
    done = i + list.reduce((n, side) => n + side.rows, 0);
  }

  const lines = sure.size && hasSize([...sure]) ? sure : [...sure, ...maybe];
  return [...lines];
}

// ---------- the whole size in one line ----------
const SPEAKS_OF_SIZE = /\b(overall|dimensions?|measurements?|product size|measures)\b/i;
// "Size 228 x 95 x 83 cm": three numbers, no sides
const THREE_NUMBERS =
  /^sizes?\b[^\d]{0,12}\d[^a-z]*?(?:mm|cm|in|m)?\s*[x×]\s*\d[^a-z]*?(?:mm|cm|in|m)?\s*[x×]\s*\d/i;

// `above`: the row before it, which may be its heading
function wholeSize(row: string, above: string | undefined): { line: string; isSure: boolean } | null {
  if (!hasDigit(row) || row.length >= 700) return null;
  if (THREE_NUMBERS.test(row)) return { line: row, isSure: true };
  const isWhole = countSides(row) >= 3;
  if (SPEAKS_OF_SIZE.test(row) && (row.length < 160 || isWhole)) return { line: row, isSure: true };

  const heading = isShort(above) ? above : '';
  const line = heading ? `${heading} ${row}` : row;
  const headingSaysSo = SPEAKS_OF_SIZE.test(heading) && !SPEAKS_OF_SIZE.test(row);
  if (headingSaysSo && !STARTS_WITH_SIDE.test(row) && row.length < 80) return { line, isSure: true };
  return isWhole && row.length < 160 ? { line, isSure: false } : null;
}

function countSides(row: string) {
  const { w, d, h } = measure([row], null);
  const count = [w, d, h].filter((side) => side != null).length;
  const hasLength = w != null && h != null && d == null && /\d\s*["”']*\s*l\b|\blength\b/i.test(row);
  return hasLength ? count + 1 : count;
}

// ---------- one side a line ----------
const NAMES_SIDE = /\b(?:width|depth|height|length|diameter)(?![a-z])/i;
const STARTS_WITH_SIDE = // "Width: 84 in"
  /^(?:(?:overall|total|assembled|product|item|max\.?|min\.?)\s+)?(?:width|depth|height|length|diameter)(?![a-z])/i;
// A heading over the piece's own sizes
const PIECE_HEADING =
  /^(?:other |general |overall |product |item |assembled |total )*(?:dimensions?|measurements?|sizes?)\b/i;

type SideLine = { line: string; quote: string; rows: number };

// One side, with its number in the same row or in the next. null: neither
function sideAt(raw: string[], rows: string[], i: number): SideLine | null {
  const row = rows[i];
  if (!row || isLink(raw[i]) || !NAMES_SIDE.test(row) || row.length > 80) return null;
  if (hasDigit(row)) return { line: row, quote: raw[i], rows: 1 };
  const next = rows[i + 1];
  const nextIsNumber = next && /^\d/.test(next) && next.length < 25;
  return nextIsNumber ? { line: `${row} ${next}`, quote: `${raw[i]}\n${raw[i + 1]}`, rows: 2 } : null;
}

const isPieceHeading = (row: string) =>
  isShort(row) && PIECE_HEADING.test(row) && !BOX.test(row.toLowerCase());

// The sides listed under a heading like "Measurements", up to the next heading
function listUnder(raw: string[], rows: string[], heading: number): SideLine[] {
  const list: SideLine[] = [];
  for (let i = heading + 1; i <= heading + LONGEST_LIST && rows[i]; ) {
    const isNextHeading =
      isShort(rows[i]) && (BOX.test(rows[i].toLowerCase()) || PIECE_HEADING.test(rows[i]));
    if (/^\s*#/.test(raw[i]) || isNextHeading) break;
    const side = sideAt(raw, rows, i);
    if (side) list.push(side);
    i += side?.rows ?? 1;
  }
  return list;
}

// A list with no heading
function sidesInARow(raw: string[], rows: string[], start: number): SideLine[] {
  const list: SideLine[] = [];
  let i = start;
  for (let side = sideAt(raw, rows, i); side; side = sideAt(raw, rows, i)) {
    list.push(side);
    i += side.rows;
  }
  return list;
}

function differentSides(list: SideLine[]) {
  const named = list.filter(({ line }) => STARTS_WITH_SIDE.test(line));
  return new Set(named.map(({ line }) => NAMES_SIDE.exec(line)![0].toLowerCase())).size;
}

// ---------- rows ----------
// The words of a row, without the marks of a list, a heading or a table
function words(row: string) {
  return row
    .replace(/^[\s|>]*(?:[-*+•]\s+|#+\s*)?/, '')
    .replace(/[*_|]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}
const hasDigit = (row: string) => /\d/.test(row);
const isLink = (raw: string) => raw.includes('](');
const isShort = (row: string | undefined): row is string => !!row && row.length < 60 && !hasDigit(row); // a heading or a label

// Do these lines give any size, if only without saying which side is which?
function hasSize(lines: string[]) {
  const { w, d, h, clash } = measure(lines, null);
  if (w != null || d != null || h != null || clash.length) return true;
  return lines.some((l) => (l.match(/\d\s*(?:mm|cm|m|in|["”])?\s*[x×]\s*\d/gi) ?? []).length > 1);
}
