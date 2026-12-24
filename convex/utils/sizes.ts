// Reads sizes out of words copied from a shop's page. Pure functions, tested in test/sizes.test.mjs.
// The rule: never guess. A number counts only when the page says which side it is (width, depth, height, W, D, H ...) and in which unit.
// Two answers that disagree, a range ("29-48 in"), or a seat's or a box's size give nothing, and the person is asked instead.
// Three numbers with no word on which is which are passed on as they stand (readLoose), for the person to say.
import { NUMBER, toNumber } from './numbers.ts';
import { plausible, type Type } from './pieces.ts';

type Side = 'w' | 'd' | 'h'; // side to side, front to back, floor to top
type NamedSide = Side | 'length' | 'diameter'; // what a page may name
type Unit = 'mm' | 'cm' | 'm' | 'in' | 'ft';
export type Size = Record<Side, number | null>; // metres
export type Loose = { text: string; n: [number, number, number]; unit: Unit | null }; // three numbers whose sides the page doesn't name

const SIDES = ['w', 'd', 'h'] as const;
const METRES: Record<Unit, number> = { mm: 0.001, cm: 0.01, m: 1, in: 0.0254, ft: 0.3048 };
const LONGEST = 6; // metres, for a piece whose kind we don't know

// More than rounding
const differ = (a: number, b: number) => Math.abs(a - b) > 0.012 + Math.min(a, b) * 0.01;

// ---------- the size of the piece ----------
// Words that say a line is about the whole piece
const ABOUT_THE_WHOLE = /\b(overall|assembled|general|product|item)\b|\bdimensions?\b/;

// The size, and the sides about which the page says two different things. Those are never filled in, whatever "Overall" says.
export function readSizes(lines: string[], type: Type | null): { size: Size; clash: Side[] } {
  const { clash: measuredTwice, ...size } = measure(lines, type);
  const clash = new Set(measuredTwice);
  for (const line of split(lines)) {
    for (const side of contradicted(size, line, type)) clash.add(side);
  }

  const settled = (side: Side) => {
    const metres = size[side];
    if (metres == null || clash.has(side)) return null;
    const isPossible = type ? plausible(type, side, metres) : metres <= LONGEST;
    return isPossible ? Math.round(metres * 1000) / 1000 : null;
  };
  return {
    size: { w: settled('w'), d: settled('d'), h: settled('h') },
    clash: SIDES.filter((side) => clash.has(side)),
  };
}
export const readSize = (lines: string[], type: Type | null): Size => readSizes(lines, type).size;

// The sides for which this one line gives another number than the page as a whole
function contradicted(size: Size, line: Line, type: Type | null): Side[] {
  const alone = measure([line.raw], type);
  const said = SIDES.filter((side) => alone[side] != null);
  const known = SIDES.filter((side) => size[side] != null);

  // Does the line speak of the whole piece? All three sides, one side by its name ("Width: 96 in"), or words that say so. Two bare sides may
  // be a size to choose from.
  const saysSo = ABOUT_THE_WHOLE.test(line.text);
  const namesOneSide = said.length === 1 && /^(width|depth|height)\b/.test(line.text);
  if (said.length && (said.length === 3 || saysSo || namesOneSide)) {
    return known.filter((side) => alone[side] != null && differ(alone[side], size[side]!));
  }

  // "Item dimensions: 35 x 87 x 23 in" doesn't say which is which, but each of our numbers has to be among them
  const loose = saysSo && !said.length ? readLoose([line.raw]) : null;
  if (!loose?.unit) return [];
  const metres = METRES[loose.unit];
  return known.filter((side) => loose.n.every((n) => differ(n * metres, size[side]!)));
}

// What was heard about each side
class Heard {
  lengths: Record<NamedSide, number[]> = { w: [], d: [], h: [], length: [], diameter: [] };
  unclear = new Set<NamedSide>(); // a range, or a number without a unit

  add(side: NamedSide, n: NumberToken) {
    if (n.isRange || !n.unit || !isFinite(n.value) || n.value <= 0) this.unclear.add(side);
    else this.lengths[side].push(n.value * METRES[n.unit]);
  }
  mentions(side: NamedSide) {
    return this.lengths[side].length > 0 || this.unclear.has(side);
  }
  // null: nothing, nothing clear, or two sizes on one page, and which one is it?
  agreed(side: NamedSide) {
    const all = this.lengths[side];
    if (!all.length || this.unclear.has(side)) return null;
    return differ(Math.max(...all), Math.min(...all)) ? null : all[0];
  }
}

// The size these lines give, before asking if a real piece can have it. `clash`: sides with two different lengths.
export function measure(lines: string[], type: Type | null): Size & { clash: Side[] } {
  const all = new Heard();
  const overall = new Heard(); // only from lines that start with "Overall"
  const parts = split(lines);
  const ownUnits = parts
    .filter((l) => !tokens(l.text, null).some((k) => k.t === 'part'))
    .flatMap((l) => l.units);
  const pageUnit = theOnly(ownUnits); // the one unit the page uses for the whole piece
  for (const line of parts) {
    const unit = line.units.length ? theOnly(line.units) : (line.headingUnit ?? pageUnit);
    const isOverall = /^(product )?(overall|total|assembled)\b/.test(line.text);
    for (const { side, number } of namedNumbers(aboutTheWhole(line.text, unit))) {
      all.add(side, number);
      if (isOverall) overall.add(side, number);
    }
  }

  // What "Overall" says beats sizes to choose from. Lines about the whole piece that disagree with it are looked for in readSizes
  const overallIsFlat = overall.mentions('w') && overall.mentions('d');
  const sourceFor = (side: NamedSide) => {
    const isLoose = side === 'length' || side === 'diameter';
    return overall.mentions(side) || (overallIsFlat && isLoose) ? overall : all;
  };
  const agreed = (side: NamedSide) => sourceFor(side).agreed(side);
  const isSilent = (side: NamedSide) => !sourceFor(side).mentions(side);

  const flat = withLength(
    { w: agreed('w'), d: agreed('d') },
    { length: agreed('length'), diameter: agreed('diameter') },
    { w: isSilent('w'), d: isSilent('d') },
    type,
  );
  const size = { ...flat, h: agreed('h') };
  const clash = SIDES.filter((side) => {
    const source = sourceFor(side);
    return size[side] == null && source.lengths[side].length > 1 && !source.unclear.has(side);
  });
  return { ...size, clash };
}

// Fills in a width or a depth the page says nothing about (`silent`) from a length or a diameter
function withLength(
  { w, d }: { w: number | null; d: number | null },
  { length, diameter }: { length: number | null; diameter: number | null },
  silent: { w: boolean; d: boolean },
  type: Type | null,
) {
  if (length == null) {
    const isRound = diameter != null && silent.w && silent.d;
    return isRound ? { w: diameter, d: diameter } : { w, d };
  }
  if (!type) return { w, d };
  // A bed's length runs front to back; anything else is as wide as it is long
  if (type === 'bed') return { w, d: silent.d ? length : d };
  if (silent.w) return { w: length, d };
  if (silent.d && w != null) return { w: Math.max(length, w), d: Math.min(length, w) };
  return { w, d };
}

// ---------- which number belongs to which side ----------
function namedNumbers(line: Token[]): { side: NamedSide; number: NumberToken }[] {
  // "W x D x H: 84 x 38 x 33 in", or the other way round: as many sides as numbers, in the same order
  const runs = runsOf(line);
  if (runs.length === 2) {
    const sides = runs.find((r) => r.t === 'side')?.list;
    const numbers = runs.find((r) => r.t === 'number')?.list;
    if (sides && numbers && sides.length > 1 && sides.length === numbers.length) {
      const unit = numbers.findLast((n) => n.unit)?.unit ?? null; // "84 x 38 x 33 in": one unit for all three
      const inUnit = (n: NumberToken) => (n.unit ? n : { ...n, unit, value: toNumber(n.raw, unit === 'mm') });
      return sides.map(({ side }, i) => ({ side, number: inUnit(numbers[i]) }));
    }
  }

  // "Width: 84 in" or "84 in W": the number right beside the side's name
  const near = line.filter((k) => k.t !== 'colon');
  const sideComesFirst = near.find((k) => k.t === 'number' || k.t === 'side')?.t === 'side';
  return near.flatMap((k, i) => {
    if (k.t !== 'side') return [];
    const before = asNumber(near[i - 1]);
    const after = asNumber(near[i + 1]);
    const number = sideComesFirst ? (after ?? before) : (before ?? after);
    return number ? [{ side: k.side, number }] : [];
  });
}
const asNumber = (k: Token | undefined) => (k?.t === 'number' ? k : null);

// Numbers or sides that hang together: "84 x 38 x 33" is one run of three
type Run = { t: 'number'; list: NumberToken[] } | { t: 'side'; list: SideToken[] };
function runsOf(line: Token[]): Run[] {
  const runs: Run[] = [];
  let isJoined = false; // by an "x"
  for (const k of line) {
    if (k.t !== 'number' && k.t !== 'side') {
      isJoined = k.t === 'times';
      continue;
    }
    const run = isJoined ? runs.at(-1) : undefined;
    if (run?.t === 'number' && k.t === 'number') run.list.push(k);
    else if (run?.t === 'side' && k.t === 'side') run.list.push(k);
    else runs.push(k.t === 'number' ? { t: 'number', list: [k] } : { t: 'side', list: [k] });
    isJoined = false;
  }
  return runs;
}

// ---------- three numbers without sides ----------
// "228 x 95 x 83 cm", and no word on which is which: we don't choose, the person does. The numbers stay as printed, in the page's order.
// null unless there is exactly one such triple; the same one twice is still one.
const ROUGH = String.raw`\d[\d.,]*(?:[\s-]+\d+\/\d+|\s*[½¼¾⅛⅜⅝⅞⅓⅔])?\s*(?:mm|cm|m|inches|in|ft|["”″'’]{1,2})?\.?`;
const TRIPLE = new RegExp([ROUGH, ROUGH, ROUGH].join(String.raw`\s*[x×✕✖*]\s*`), 'i');
const LONGEST_QUOTE = 80; // characters
const LARGEST = 10_000;

export function readLoose(lines: string[]): Loose | null {
  const triples: Loose[] = [];
  for (const line of split(lines)) {
    const runs = runsOf(aboutTheWhole(line.text, null));
    if (runs.some((r) => r.t === 'side')) continue;
    for (const run of runs) {
      if (run.t !== 'number' || run.list.length < 3) continue;
      const triple = asTriple(run.list, line);
      if (!triple) return null; // there is something here we can't quote plainly
      triples.push(triple);
    }
  }
  const different = new Set(triples.map((t) => t.n.join()));
  const units = new Set(triples.flatMap((t) => t.unit ?? []));
  if (different.size !== 1 || units.size > 1) return null;
  return triples.find((t) => t.unit) ?? triples[0];
}

function asTriple(numbers: NumberToken[], line: Line): Loose | null {
  const units = new Set(numbers.flatMap((k) => k.unit ?? []));
  if (numbers.length !== 3 || units.size > 1 || numbers.some((k) => k.isRange || !k.raw)) return null;
  const unit = [...units][0] ?? line.headingUnit ?? theOnly(line.units);
  const n = numbers.map((k) => toNumber(k.raw, unit === 'mm')) as Loose['n'];
  if (!n.every((value) => value > 0 && value < LARGEST)) return null;

  const quote = line.raw.replace(/\s+/g, ' ').trim();
  const text = quote.length <= LONGEST_QUOTE ? quote : TRIPLE.exec(quote)?.[0].trim();
  return text && text.length <= LONGEST_QUOTE ? { text, n, unit } : null;
}

// ---------- lines ----------
// What these name is never the piece's own size, whatever comes before the number
export const BOX =
  /\b(box|boxes|boxed|packag\w*|pack|packed|cartons?|crates?|shipping|parcels?|interior|inside|inner|internal)\b/;

type Line = {
  raw: string;
  text: string; // in plain letters
  units: Unit[]; // the units it names
  headingUnit: Unit | null; // "Dimensions (cm)" over the list
};

// The lines, split up and in plain letters, without what belongs to the box
function split(lines: string[]): Line[] {
  let isBoxed = false; // below a heading like "Packaging"
  const kept = lines
    .flatMap((l) => l.split(/[;\n•]+/))
    .map((raw) => ({ raw, text: plain(raw).replace(/\s+/g, ' ').trim() }))
    .filter(({ text }) => {
      if (/\d/.test(text)) return !isBoxed || /\b(overall|assembled)\b/.test(text);
      if (/[a-z]/.test(text)) isBoxed = BOX.test(text);
      return true;
    });
  const headings = kept.filter(({ text }) => !/\d/.test(text));
  const headingUnit = theOnly(headings.flatMap(({ text }) => unitsIn(text)));
  return kept.map((l) => ({ ...l, units: unitsIn(l.text), headingUnit }));
}

// Small letters, and one way to write each mark
function plain(s: string) {
  return (
    s
      .toLowerCase()
      // "84wwidth": a letter and its word run together
      .replace(
        /([wdhl])(?=(?:width|depth|height|length)(?!\s*:))(?:(?<=w)width|(?<=d)depth|(?<=h)height|(?<=l)length)/g,
        ' $1 ',
      )
      .replace(/[“”″‟]|''|’’|′′/g, '"')
      .replace(/[’‘′`]/g, "'")
      .replace(/[×✕✖]/g, 'x')
      .replace(/[–—−]/g, '-')
      .replace(/\u00a0/g, ' ')
      .replace(/[*_\\]+/g, ' ')
      // "Depth including cushions" is the whole sofa's, cushions and all
      .replace(
        /\b(height|depth|width)\s+(?:including|incl\.?|with)\s+(?:back\s+)?(?:cushions?|pillows?|legs|feet)(?![a-z])/g,
        '$1',
      )
      .replace(/\(\s*([wdhl]|width|depth|height|length)\s*\)/g, ' $1 ') // "228 cm (W)"
      .replace(/(\d)\s*([wdhl])(?=\s*(?:x|,|;|\d|$))/g, '$1 $2 ')
      .replace(/\b([wdhl])(\d)/g, '$1 $2')
      .replace(/(["'])(?=[a-z])/g, '$1 ')
      // "140/200 cm" is a table that extends
      .replace(
        /\b(\d{2,})\s*(mm|cm|in|")?\s*\/\s*(?!(?:16|32|64)\s*(?:in|"))(\d{2,})\s*(mm|cm|in|")/g,
        (all, a, unitA, b, unitB) => (!unitA || unitA === unitB ? `${a}-${b}${unitB}` : all),
      )
  );
}

// ---------- units ----------
const UNIT = String.raw`(?:millimet(?:er|re)s?|centimet(?:er|re)s?|met(?:er|re)s?|inch(?:es)?|feet|foot|mm|cms?|m|in|ft|"|')(?![a-z])\.?`;
const UNIT_IN_PLACE = new RegExp(
  String.raw`(?:\d["½¼¾⅛⅜⅝⅞]?\s*|\(|\bin\s|\d\s*[wdhl]\s+)(${UNIT})`, // after a number, or in "(cm)", "in cm"
  'g',
);
const unitsIn = (text: string) => [...text.matchAll(UNIT_IN_PLACE)].map((m) => unitOf(m[1]));
const theOnly = (units: Unit[]) => (new Set(units).size === 1 ? units[0] : null);

function unitOf(word: string): Unit {
  if (/^mm|^milli/.test(word)) return 'mm';
  if (word.startsWith('c')) return 'cm';
  if (word.startsWith('m')) return 'm';
  return /^[i"]/.test(word) ? 'in' : 'ft';
}

// ---------- words and numbers ----------
type NumberToken = { t: 'number'; value: number; raw: string; unit: Unit | null; isRange: boolean };
type SideToken = { t: 'side'; side: NamedSide };
type Token = NumberToken | SideToken | { t: 'times' | 'colon' | 'part' | 'whole' | 'other' };

const TOKEN = new RegExp(
  [
    String.raw`(?<feet>\d+)\s*(?:'|ft\.?|feet|foot)\s*-?\s*(?<inches>${NUMBER})\s*(?:"|in(?:ch(?:es)?)?\b\.?)`,
    String.raw`(?<num>${NUMBER})(?:\s*(?<range>-|to\b)\s*${NUMBER})?\s*(?<unit>${UNIT})?(?<on>\s*(?:-|to\b)\s*(?=\d))?`,
    String.raw`(?<sides>\b[wdhl](?:\s*[x*\/]\s*[wdhl])+\b)`,
    String.raw`(?<side>\b(?:width|wide|depth|deep|height|high|tall|length|long|diameter|diam|dia|[wdhl])(?![a-z])\.?|ø)`,
    String.raw`(?<times>[x*\/])(?![a-z])`,
    String.raw`(?<colon>[:=|]|\((?:in|cm|mm|m|inches)\))`,
    String.raw`(?<word>[a-z]+)`,
    String.raw`(?<other>[^\s])`,
  ].join('|'),
  'gi',
);

// A part of the piece, or its box: whatever follows is not the size of the whole, until the page says "overall" or starts a new line
const PART = wordsLike(`
  seats? arms? armrests? backrest legs? rails? slats? cushions? pillows? mattress drawers? shelves doors? leaf
  headboard footboard shade base cord cable pot screen clearance under extended folded open opened between from weight
  box boxes boxed packag\\w* pack packed cartons? crates? shipping parcels? interior inside inner internal`);
const WHOLE = wordsLike(
  'overall total assembled general product dimensions? sizes? measurements? external outer',
);
const SURELY_WHOLE = wordsLike('overall total assembled'); // "seat dimensions" are still the seat's
function wordsLike(list: string) {
  return new RegExp(`^(${list.trim().split(/\s+/).join('|')})$`);
}

// The words of one line that are about the whole piece. `unit`: for a number that has none of its own.
function aboutTheWhole(line: string, unit: Unit | null): Token[] {
  let isPart = false;
  return tokens(line, unit).filter((k) => {
    if (k.t === 'part') isPart = true;
    if (k.t === 'whole') isPart = false;
    return !isPart;
  });
}

function tokens(line: string, defaultUnit: Unit | null): Token[] {
  const out: Token[] = [];
  let part = ''; // the part last named, until its number has come
  let rangeGoesOn = false; // "29 in - 48 in": both ends belong to the range
  for (const { groups } of withoutRepeats(line).matchAll(TOKEN)) {
    const g = groups!;
    if (g.feet) {
      const inches = +g.feet * 12 + toNumber(g.inches);
      out.push({ t: 'number', value: inches, raw: '', unit: 'in', isRange: false });
      part = '';
    } else if (g.num) {
      const unit = g.unit ? unitOf(g.unit) : defaultUnit;
      const isRange = rangeGoesOn || !!g.range || !!g.on;
      out.push({ t: 'number', value: toNumber(g.num, unit === 'mm'), raw: g.num, unit, isRange });
      rangeGoesOn = !!g.on;
      part = '';
    } else if (g.sides) {
      for (const letter of g.sides.match(/[wdhl]/g)!) {
        out.push({ t: 'side', side: sideOf(letter) }, { t: 'times' });
      }
    } else if (g.side) {
      out.push({ t: 'side', side: sideOf(g.side) });
    } else if (g.times) {
      out.push({ t: 'times' });
    } else if (g.colon) {
      out.push({ t: 'colon' });
    } else if (g.word && PART.test(g.word)) {
      if (!BOX.test(part)) part = g.word;
      out.push({ t: 'part' });
    } else {
      const isWhole = !!g.word && WHOLE.test(g.word);
      const endsPart = !part || (SURELY_WHOLE.test(g.word) && !BOX.test(part));
      out.push({ t: isWhole && endsPart ? 'whole' : 'other' });
    }
  }
  return out;
}

// "(213 cm)" and "(213 x 97 x 84 cm)" after a number repeat a size in another unit
const SIZE = new RegExp(String.raw`${NUMBER}\s*(?:${UNIT})?`, 'g');
function withoutRepeats(line: string) {
  return line.replace(/\(([^()]*)\)/g, (all, inside: string, at: number) => {
    const comesAfterNumber = /\d/.test(line.slice(0, at));
    const isOnlySizes = /\d/.test(inside) && !inside.replace(SIZE, '').replace(/[x\s]/g, '');
    return comesAfterNumber && isOnlySizes ? ' ' : all;
  });
}

function sideOf(word: string): NamedSide {
  if (/^(ø|dia)/.test(word)) return 'diameter';
  if (word.startsWith('l')) return 'length';
  if (word.startsWith('t')) return 'h'; // tall
  return word[0] as Side;
}
