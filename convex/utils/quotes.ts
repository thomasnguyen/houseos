// Do these words stand on the page, and are they about the piece itself, not its box? Pure functions, tested in test/page.test.mjs. When the page
// leaves room for doubt the line is dropped, and the person is asked instead.
import { BOX } from './sizes.ts';

// Letters and numbers only, without the marks that begin a line of a list
export function bare(s: string) {
  return s
    .replace(/^[ \t]*[-*+•][ \t]+/gm, '')
    .toLowerCase()
    .replace(/[“”″]|''/g, '"')
    .replace(/[’‘′]/g, "'")
    .replace(/[–—−]/g, '-')
    .replace(/[^\p{L}\p{N}.,/"'$£€¥₹-]/gu, '');
}

const OURS = /general|overall|assembled|product/g; // in letters without spaces, as bare() gives them
const THEIRS = /box|packag|packed|carton|shipping|parcel|interior|inner|inside/g;
const STARTS_WITH_THEIRS = new RegExp(`^(${THEIRS.source})`);
const LONGEST_LIST = 40; // rows
const LOOK_BACK = 20; // rows

// A line with sizes, ready to read, or null when it is not on the page or is about the box or the inside: we look at the words before it, and
// up to the heading above it. A label and its number on two lines are put together only in a list that clearly starts with a label.
export function sizeQuote(quote: string, page: string): string | null {
  const layout = laidOut(page);
  const wanted = bare(quote);
  const isOurs = places(wanted, layout.letters).some((at) => isAboutThePiece(layout, at, wanted.length));
  return isOurs ? joinLabels(quote) : null;
}

// Is the text at this place, `length` letters long, about the piece itself?
function isAboutThePiece({ rows, starts, letters }: Layout, at: number, length: number) {
  const rowAt = (i: number) => starts.findLastIndex((start) => start <= i);
  const first = rowAt(at);
  const last = rowAt(at + length - 1);
  const before = lastNamed(letters.slice(starts[first], at));
  if (before === 'theirs') return false;
  const hasLoneValue = last > first && rows.slice(first, last + 1).some(isValue);
  if (hasLoneValue && !isLabelledList(rows, first, last)) return false;
  return before === 'ours' || !isUnderTheirHeading(rows, first);
}

// Do these rows lie in a list of label, number, label, number? When it starts with a number, we can't tell which label a number belongs to.
function isLabelledList(rows: string[], first: number, last: number) {
  const isInList = (row: string | undefined) => row !== undefined && (isValue(row) || isLabel(row));
  let from = first;
  let to = last;
  while (first - from < LONGEST_LIST && isInList(rows[from - 1])) from--;
  while (to - last < LONGEST_LIST && isInList(rows[to + 1])) to++;
  if (first - from === LONGEST_LIST || to - last === LONGEST_LIST) return false; // too long to see where it starts
  const list = rows.slice(isInList(rows[from]) ? from : from + 1, to + 1); // the first row may be the heading
  return list.length % 2 === 0 && list.every((row, k) => (k % 2 ? isValue(row) : isLabel(row)));
}

// Is the nearest heading above this row one for the box or the inside?
function isUnderTheirHeading(rows: string[], row: number) {
  for (let k = row - 1; k >= 0 && k > row - LOOK_BACK; k--) {
    const letters = bare(rows[k]);
    if (STARTS_WITH_THEIRS.test(letters)) return true; // "Box 1 of 2"
    if (hasDigit(rows[k]) || isLabel(rows[k])) continue;
    return rows[k].length < 60 && (lastNamed(letters) === 'theirs' || BOX.test(rows[k].toLowerCase()));
  }
  return false;
}

// Which of the two was named last? null: neither
function lastNamed(letters: string): 'ours' | 'theirs' | null {
  const lastPlace = (pattern: RegExp) => [...letters.matchAll(pattern)].at(-1)?.index ?? -1;
  const ours = lastPlace(OURS);
  const theirs = lastPlace(THEIRS);
  if (ours < 0 && theirs < 0) return null;
  return theirs > ours ? 'theirs' : 'ours';
}

// The quote's rows, with a number put behind the label on the row above it
function joinLabels(quote: string) {
  const joined: string[] = [];
  for (const row of quote.split('\n').filter((r) => r.trim())) {
    const above = joined.at(-1);
    if (above !== undefined && isValue(row) && isLabel(above)) joined[joined.length - 1] = `${above} ${row}`;
    else joined.push(row);
  }
  return joined.join('\n');
}

const VALUE = /^\d[\d.,/½¼¾⅛⅜⅝⅞⅓⅔-]*(mm|cm|m|in|inches|ft|"|')?\.?$/;
const isValue = (row: string) => VALUE.test(bare(row));
const isLabel = (row: string) =>
  !hasDigit(row) && row.length < 60 && /\b(width|depth|height|length|diameter)\b/i.test(row);
const hasDigit = (s: string | undefined) => !!s && /\d/.test(s);

// ---------- finding a quote ----------
const MOST_PLACES = 50;

export const onPage = (quote: string, page: string) => places(bare(quote), bare(page)).length > 0;

// Where the quote stands on the page, word for word, both as bare() gives them, so spaces, table lines and bold marks don't count. Half a number
// doesn't count either.
export function places(quote: string, page: string): number[] {
  const found: number[] = [];
  if (quote.length < 2) return found;
  for (let i = page.indexOf(quote); i >= 0 && found.length < MOST_PLACES; i = page.indexOf(quote, i + 1)) {
    const cutsBefore = hasDigit(quote[0]) && hasDigit(page[i - 1]);
    const cutsAfter = hasDigit(quote.at(-1)) && hasDigit(page[i + quote.length]);
    if (!cutsBefore && !cutsAfter) found.push(i);
  }
  return found;
}

// `letters`: the whole page as bare() gives it. `starts`: where each row begins in it.
type Layout = { page: string; rows: string[]; starts: number[]; letters: string };
let latest: Layout | null = null; // many lines of one page are looked up after each other

function laidOut(page: string): Layout {
  if (latest?.page === page) return latest;
  const rows = page.split('\n').filter((row) => /[\p{L}\p{N}]/u.test(row));
  const starts: number[] = [];
  let letters = '';
  for (const row of rows) {
    starts.push(letters.length);
    letters += bare(row);
  }
  latest = { page, rows, starts, letters };
  return latest;
}
