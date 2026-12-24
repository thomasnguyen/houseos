// Reads sizes and prices out of words copied from a shop's page. Pure functions, tested in test/sizes.test.mjs.
// The rule: never guess. A number counts only when the page says which side it is (width, depth, height, W, D, H ...) and in which unit.
// Two answers that disagree, a range ("29-48 in"), or a seat's or a box's size give nothing, and the person is asked instead.
// Three numbers with no word on which is which are passed on as they stand (readLoose), for the person to say.

export type Type = 'sofa' | 'armchair' | 'chair' | 'coffee table' | 'dining table' | 'nightstand' | 'desk' | 'shelf' | 'sideboard' | 'bed' | 'lamp' | 'rug' | 'tv' | 'plant';
export type Loose = { text: string; n: [number, number, number]; unit: 'mm' | 'cm' | 'm' | 'in' | 'ft' | null }; // three numbers whose sides the page doesn't name
export type Size = { w: number | null; d: number | null; h: number | null }; // metres: side to side, front to back, floor to top

// ---------- which numbers a real piece can have, in metres: [least, most] ----------
const RANGE: Record<Type, { w: number[]; d: number[]; h: number[] }> = {
  sofa: { w: [1.1, 5], d: [0.6, 3.2], h: [0.4, 1.4] },
  armchair: { w: [0.45, 1.6], d: [0.45, 1.9], h: [0.45, 1.5] },
  chair: { w: [0.3, 0.95], d: [0.3, 1], h: [0.4, 1.6] },
  'coffee table': { w: [0.3, 2.2], d: [0.3, 1.6], h: [0.2, 0.7] },
  'dining table': { w: [0.55, 4], d: [0.55, 2.2], h: [0.6, 1.2] },
  nightstand: { w: [0.2, 1.1], d: [0.2, 0.8], h: [0.25, 1] },
  desk: { w: [0.6, 2.8], d: [0.35, 1.8], h: [0.6, 1.4] },
  shelf: { w: [0.2, 4], d: [0.1, 0.9], h: [0.3, 3] },
  sideboard: { w: [0.5, 3.2], d: [0.25, 0.8], h: [0.35, 1.6] },
  bed: { w: [0.7, 2.4], d: [1.2, 2.7], h: [0.15, 2.4] },
  lamp: { w: [0.05, 2], d: [0.05, 2], h: [0.1, 2.6] },
  rug: { w: [0.4, 6], d: [0.4, 6], h: [0.001, 0.1] },
  tv: { w: [0.4, 2.8], d: [0.01, 0.6], h: [0.25, 1.7] },
  plant: { w: [0.05, 2.5], d: [0.05, 2.5], h: [0.05, 3] },
};
export const TYPES = Object.keys(RANGE) as Type[];
export const isType = (v: unknown): v is Type => typeof v === 'string' && TYPES.includes(v as Type);
export const plausible = (type: Type, side: 'w' | 'd' | 'h', v: unknown): v is number =>
  typeof v === 'number' && isFinite(v) && v >= RANGE[type][side][0] && v <= RANGE[type][side][1];

// What to say when a typed size can't be right. null: it can. Sizes arrive in metres, but people type centimetres or inches, so we say it back the
// way they typed it: numbers that come out plain in centimetres were typed so, and else those that come out plain in inches.
export function oddSize(type: Type, w: number, d: number, h: number): string | null {
  const all = [['w', w, 'wide'], ['d', d, 'deep'], ['h', h, 'high']] as const, odd = all.find(([side, n]) => !plausible(type, side, n)); if (!odd) return null;
  const thing = `${/^[aeiou]/.test(type) ? 'an' : 'a'} ${type === 'tv' ? 'TV' : type}`, plain = (unit: number, step: number) => all.every(([, n]) => n < 20 && Math.abs(n / unit / step - Math.round(n / unit / step)) * step * unit < 0.0001);
  const cm = plain(0.01, 0.1), inch = !cm && (plain(0.0254, 0.1) || plain(0.0254, 0.125)); if (!cm && !inch) return `${odd[1]} m ${odd[2]} doesn’t look right for ${thing}. Sizes are in metres.`;
  const from = cm ? 0.01 : 0.0254, to = cm ? 0.0254 : 0.01, n = Math.round((odd[1] / from) * 1000) / 1000, other = all.every(([side, v]) => plausible(type, side, (v / from) * to)); // would all three be right in the other unit?
  return `${n} ${cm ? 'cm' : 'inches'} ${odd[2]} doesn’t look right for ${thing}.${other ? ` Did you mean ${n} ${cm ? 'inches' : 'cm'}?` : ''}`;
}

// ---------- numbers ----------
const FRACTION: Record<string, number> = { '½': 1 / 2, '¼': 1 / 4, '¾': 3 / 4, '⅛': 1 / 8, '⅜': 3 / 8, '⅝': 5 / 8, '⅞': 7 / 8, '⅓': 1 / 3, '⅔': 2 / 3 };
const NUMBER = String.raw`\d+(?:[.,]\d+)*(?:[\s-]+\d{1,2}\/\d{1,2}(?!\d)|\s*[½¼¾⅛⅜⅝⅞⅓⅔])?`;
// "1,299.00", "1.299,00", "1 299" and "37 3/8" → a number. `three`: is a lone comma or dot before three digits a thousands mark?
export function toNumber(raw: string, three = false): number {
  let extra = 0;
  const s = raw
    .replace(/[\s-]+(\d+)\/(\d+)$/, (_, a, b) => { extra = +b ? +a / +b : NaN; return ''; })
    .replace(/\s*([½¼¾⅛⅜⅝⅞⅓⅔])$/, (_, f) => { extra = FRACTION[f]; return ''; })
    .replace(/[\s\u00a0']/g, '');
  const marks = s.match(/[.,]/g) || [], last = Math.max(s.lastIndexOf(','), s.lastIndexOf('.'));
  const mixed = new Set(marks).size > 1, lone = marks.length === 1, tail = s.length - last - 1;
  const decimal = marks.length > 0 && (mixed || (lone && !(tail === 3 && three && !/^0/.test(s))));
  const n = decimal ? +`${s.slice(0, last).replace(/[.,]/g, '')}.${s.slice(last + 1)}` : +s.replace(/[.,]/g, '');
  return n + extra;
}

// ---------- sizes ----------
const METRES: Record<string, number> = { mm: 0.001, cm: 0.01, m: 1, in: 0.0254, ft: 0.3048 };
const UNIT = String.raw`(?:millimet(?:er|re)s?|centimet(?:er|re)s?|met(?:er|re)s?|inch(?:es)?|feet|foot|mm|cms?|m|in|ft|"|')(?![a-z])\.?`;
const unitOf = (u: string) => (/^mm|^milli/.test(u) ? 'mm' : /^c/.test(u) ? 'cm' : /^m/.test(u) ? 'm' : /^(i|")/.test(u) ? 'in' : 'ft');
// A part of the piece, or its box: whatever follows is not the size of the whole, until the page says "overall" or starts a new line.
const PART = /^(seats?|arms?|armrests?|backrest|legs?|rails?|slats?|cushions?|pillows?|box|boxes|boxed|packag\w*|pack|packed|cartons?|crates?|shipping|parcels?|mattress|drawers?|shelves|interior|inside|inner|internal|clearance|under|doors?|headboard|footboard|shade|base|cord|cable|pot|screen|extended|folded|open|opened|between|from|leaf|weight)$/;
const WHOLE = /^(overall|total|assembled|general|product|dimensions?|sizes?|measurements?|external|outer)$/, SURE = /^(overall|total|assembled)$/; // "seat dimensions" are still the seat's
export const BOX = /\b(box|boxes|boxed|packag\w*|pack|packed|cartons?|crates?|shipping|parcels?|interior|inside|inner|internal)\b/; // what these name is never the piece's own size, whatever comes before the number
type Side = 'w' | 'd' | 'h' | 'l' | 'o'; // l: length, o: diameter
const sideOf = (s: string): Side => (/^(ø|dia)/.test(s) ? 'o' : ({ w: 'w', d: 'd', h: 'h', t: 'h', l: 'l' } as const)[s[0] as 'w']);
type Token = { t: 'num'; v: number; raw: string; unit: string | null; range: boolean } | { t: 'side'; s: Side } | { t: 'x' } | { t: 'colon' } | { t: 'part' } | { t: 'whole' } | { t: 'other' };

const TOKEN = new RegExp([
  String.raw`(?<feet>\d+)\s*(?:'|ft\.?|feet|foot)\s*-?\s*(?<inches>${NUMBER})\s*(?:"|in(?:ch(?:es)?)?\b\.?)`,
  String.raw`(?<num>${NUMBER})(?:\s*(?<range>-|to\b)\s*${NUMBER})?\s*(?<unit>${UNIT})?(?<on>\s*(?:-|to\b)\s*(?=\d))?`,
  String.raw`(?<sides>\b[wdhl](?:\s*[x*\/]\s*[wdhl])+\b)`,
  String.raw`(?<side>\b(?:width|wide|depth|deep|height|high|tall|length|long|diameter|diam|dia|[wdhl])(?![a-z])\.?|ø)`,
  String.raw`(?<x>[x*\/])(?![a-z])`,
  String.raw`(?<colon>[:=|]|\((?:in|cm|mm|m|inches)\))`,
  String.raw`(?<word>[a-z]+)`,
  String.raw`(?<other>[^\s])`,
].join('|'), 'gi');

const plain = (s: string) => s.toLowerCase().replace(/([wdhl])(?=(?:width|depth|height|length)(?!\s*:))(?:(?<=w)width|(?<=d)depth|(?<=h)height|(?<=l)length)/g, ' $1 ').replace(/[“”″‟]|''|’’|′′/g, '"').replace(/[’‘′`]/g, "'").replace(/[×✕✖]/g, 'x').replace(/[–—−]/g, '-').replace(/\u00a0/g, ' ').replace(/[*_\\]+/g, ' ')
  .replace(/\b(height|depth|width)\s+(?:including|incl\.?|with)\s+(?:back\s+)?(?:cushions?|pillows?|legs|feet)(?![a-z])/g, '$1') // the whole sofa, cushions and all
  .replace(/\(\s*([wdhl]|width|depth|height|length)\s*\)/g, ' $1 ') // "228 cm (W)"
  .replace(/(\d)\s*([wdhl])(?=\s*(?:x|,|;|\d|$))/g, '$1 $2 ').replace(/\b([wdhl])(\d)/g, '$1 $2').replace(/(["'])(?=[a-z])/g, '$1 ')
  .replace(/\b(\d{2,})\s*(mm|cm|in|")?\s*\/\s*(?!(?:16|32|64)\s*(?:in|"))(\d{2,})\s*(mm|cm|in|")/g, (all, a, u, b, v) => (!u || u === v ? `${a}-${b}${v}` : all)); // "140/200 cm" is a table that extends

const ONE = new RegExp(String.raw`${NUMBER}\s*(?:${UNIT})?`, 'g');
function tokens(line: string, sole: string | null): Token[] {
  // "(213 cm)" and "(213 x 97 x 84 cm)" after a number repeat a size in another unit
  let on = false, own = ''; // own: the part last named, until its number has come. on: "29 in - 48 in", both ends belong to the range
  const s = line.replace(/\(([^()]*)\)/g, (all, inside: string, at: number) => (/\d/.test(inside) && /\d/.test(line.slice(0, at)) && !inside.replace(ONE, '').replace(/[x\s]/g, '') ? ' ' : all)), out: Token[] = [];
  for (const m of s.matchAll(TOKEN)) {
    const g = m.groups!;
    if (g.feet) out.push({ t: 'num', v: +g.feet * 12 + toNumber(g.inches), raw: '', unit: 'in', range: false }), own = '';
    else if (g.num) { const unit = g.unit ? unitOf(g.unit) : sole; out.push({ t: 'num', v: toNumber(g.num, unit === 'mm'), raw: g.num, unit, range: on || !!g.range || !!g.on }); on = !!g.on; own = ''; }
    else if (g.sides) for (const c of g.sides.match(/[wdhl]/g)!) out.push({ t: 'side', s: sideOf(c) }, { t: 'x' });
    else if (g.side) out.push({ t: 'side', s: sideOf(g.side) });
    else if (g.x) out.push({ t: 'x' });
    else if (g.colon) out.push({ t: 'colon' });
    else if (g.word) { if (PART.test(g.word)) { if (!BOX.test(own)) own = g.word; out.push({ t: 'part' }); } else out.push({ t: WHOLE.test(g.word) && (!own || (SURE.test(g.word) && !BOX.test(own))) ? 'whole' : 'other' }); }
    else out.push({ t: 'other' });
  }
  return out;
}

// Numbers or sides that hang together: "84 x 38 x 33" is one run of three
function runsOf(all: Token[]) {
  const runs: { t: 'num' | 'side'; list: Token[] }[] = []; let joined = false;
  for (const k of all) {
    if (k.t === 'num' || k.t === 'side') { const r = runs[runs.length - 1]; if (r && r.t === k.t && joined) r.list.push(k); else runs.push({ t: k.t, list: [k] }); joined = false; } else joined = k.t === 'x';
  }
  return runs;
}

// The lines, split up and in plain letters, without what belongs to the box. `sole` is the unit for a number that has none of its own.
const unitsIn = (l: string) => [...l.matchAll(new RegExp(String.raw`(?:\d["½¼¾⅛⅜⅝⅞]?\s*|\(|\bin\s|\d\s*[wdhl]\s+)(${UNIT})`, 'g'))].map((m) => unitOf(m[1]));
const only = (units: string[]) => (new Set(units).size === 1 ? units[0] : null);
function split(lines: string[]) {
  let boxed = false;
  const all = lines.flatMap((l) => l.split(/[;\n•]+/)).map((raw) => ({ raw, text: plain(raw).replace(/\s+/g, ' ').trim() })).filter(({ text }) => {
    if (/\d/.test(text)) return !boxed || /\b(overall|assembled)\b/.test(text);
    if (/[a-z]/.test(text)) boxed = BOX.test(text); return true;
  });
  const heading = all.filter((l) => !/\d/.test(l.text)).flatMap((l) => unitsIn(l.text)); // "Dimensions (cm)" over the list
  return all.map((l) => ({ ...l, units: unitsIn(l.text), heading: only(heading) }));
}
// The words of one line that are about the whole piece
function whole(line: string, sole: string | null): Token[] {
  let part = false; return tokens(line, sole).filter((k) => { if (k.t === 'part') part = true; if (k.t === 'whole') part = false; return !part; });
}

type Side3 = 'w' | 'd' | 'h';
export function measure(lines: string[], type: Type | null): Size & { clash: Side3[] } {
  const nothing = () => ({ seen: { w: [], d: [], h: [], l: [], o: [] } as Record<Side, number[]>, unclear: new Set<Side>() }), any = nothing(), top = nothing(), parts = split(lines); let sure = false; // top: from a line that starts with "Overall"
  const other = only(parts.filter((l) => !tokens(l.text, null).some((k) => k.t === 'part')).flatMap((l) => l.units)); // the one unit the page uses for the whole piece
  const take = (s: Side, n: Token) => {
    if (n.t !== 'num') return;
    for (const f of sure ? [any, top] : [any]) if (n.range || !n.unit || !isFinite(n.v) || n.v <= 0) f.unclear.add(s); else f.seen[s].push(n.v * METRES[n.unit]);
  };
  for (const line of parts) {
    sure = /^(product )?(overall|total|assembled)\b/.test(line.text);
    const all = whole(line.text, line.units.length ? only(line.units) : line.heading ?? other);
    // "W x D x H: 84 x 38 x 33 in", or the other way round: as many sides as numbers, in the same order
    const runs = runsOf(all);
    if (runs.length === 2 && runs[0].t !== runs[1].t && runs[0].list.length > 1 && runs[0].list.length === runs[1].list.length) {
      const [sides, nums] = runs[0].t === 'side' ? [runs[0].list, runs[1].list] : [runs[1].list, runs[0].list], unit = nums.map((n) => (n.t === 'num' ? n.unit : null)).findLast(Boolean) ?? null;
      sides.forEach((s, i) => { const n = nums[i]; if (s.t === 'side' && n.t === 'num') take(s.s, n.unit ? n : { ...n, unit, v: toNumber(n.raw, unit === 'mm') }); });
      continue;
    }
    // "Width: 84 in" or "84 in W": the number right beside the side's name
    const near = all.filter((k) => k.t !== 'colon'), first = near.find((k) => k.t === 'num' || k.t === 'side');
    near.forEach((k, i) => {
      if (k.t !== 'side') return;
      const before = near[i - 1]?.t === 'num' ? near[i - 1] : null, after = near[i + 1]?.t === 'num' ? near[i + 1] : null, n = before && after ? (first!.t === 'side' ? after : before) : before || after;
      if (n) take(k.s, n);
    });
  }
  // What "Overall" says beats sizes to choose from. Lines about the whole piece that disagree with it are looked for in readSizes
  const told = (s: Side) => top.seen[s].length > 0 || top.unclear.has(s), flat = told('w') && told('d'), from = (s: Side) => (told(s) || (flat && (s === 'l' || s === 'o')) ? top : any);
  const silent = (s: Side) => !from(s).seen[s].length && !from(s).unclear.has(s); // no line says anything about this side
  const one = (s: Side) => { const l = from(s).seen[s]; return !l.length || from(s).unclear.has(s) || Math.max(...l) - Math.min(...l) > 0.012 + Math.min(...l) * 0.01 ? null : l[0]; }; // two sizes on one page: which one is it?
  let w = one('w'), d = one('d'); const h = one('h'), l = one('l'), o = one('o');
  if (o != null && w == null && d == null && l == null && silent('w') && silent('d')) w = d = o; // round
  if (l != null && type) { // a bed's length runs front to back; anything else is as wide as it is long
    if (type === 'bed') { if (d == null && silent('d')) d = l; } else if (w == null && silent('w')) w = l; else if (d == null && silent('d') && w != null) [w, d] = [Math.max(l, w), Math.min(l, w)];
  }
  const now = { w, d, h };
  return { ...now, clash: (['w', 'd', 'h'] as const).filter((s) => now[s] == null && from(s).seen[s].length > 1 && !from(s).unclear.has(s)) };
}

const differ = (a: number, b: number) => Math.abs(a - b) > 0.012 + Math.min(a, b) * 0.01; // more than rounding
// Does this line speak of the whole piece? All three sides, one side by its name ("Width: 96 in"), or words that say so. Two bare sides may be a size to choose from.
const SPEAKS = /\b(overall|assembled|general|product|item)\b|\bdimensions?\b/;
// The size, and the sides about which the page says two different things. Those are never filled in, whatever "Overall" says.
export function readSizes(lines: string[], type: Type | null): { size: Size; clash: Side3[] } {
  const { clash: twice, ...got } = measure(lines, type), clash = new Set(twice), sides = ['w', 'd', 'h'] as const;
  for (const line of split(lines)) {
    const one = measure([line.raw], type), said = sides.filter((s) => one[s] != null), sure = SPEAKS.test(line.text);
    if (said.length === 3 || sure || (said.length === 1 && /^(width|depth|height)\b/.test(line.text))) for (const s of said) if (got[s] != null && differ(one[s]!, got[s]!)) clash.add(s);
    // "Item dimensions: 35 x 87 x 23 in" doesn't say which is which, but each of our numbers has to be among them
    const bare = sure && !said.length ? readLoose([line.raw]) : null, unit = bare?.unit;
    if (bare && unit) for (const s of sides) if (got[s] != null && !bare.n.some((n) => !differ(n * METRES[unit], got[s]!))) clash.add(s);
  }
  const fine = (s: Side3) => { const v = got[s]; return v != null && !clash.has(s) && (type ? plausible(type, s, v) : v <= 6) ? Math.round(v * 1000) / 1000 : null; };
  return { size: { w: fine('w'), d: fine('d'), h: fine('h') }, clash: sides.filter((s) => clash.has(s)) };
}
export const readSize = (lines: string[], type: Type | null): Size => readSizes(lines, type).size;

// "228 x 95 x 83 cm", and no word on which is which: we don't choose, the person does. The numbers stay as printed, in the page's order.
// null unless there is exactly one such triple; the same one twice is still one.
const ROUGH = String.raw`\d[\d.,]*(?:[\s-]+\d+\/\d+|\s*[½¼¾⅛⅜⅝⅞⅓⅔])?\s*(?:mm|cm|m|inches|in|ft|["”″'’]{1,2})?\.?`, TRIPLE = new RegExp(`${ROUGH}\\s*[x×✕✖*]\\s*${ROUGH}\\s*[x×✕✖*]\\s*${ROUGH}`, 'i'), MOST_TEXT = 80;
export function readLoose(lines: string[]): Loose | null {
  const found = new Map<string, Loose[]>();
  for (const line of split(lines)) {
    const runs = runsOf(whole(line.text, null)); if (runs.some((r) => r.t === 'side')) continue;
    for (const { list } of runs) {
      if (list.length < 3) continue;
      const nums = list.filter((k) => k.t === 'num'), units = [...new Set(nums.flatMap((k) => k.unit ?? []))], unit = (units[0] ?? line.heading ?? only(line.units)) as Loose['unit'];
      const n = nums.map((k) => toNumber(k.raw, unit === 'mm')), quote = line.raw.replace(/\s+/g, ' ').trim(), text = quote.length <= MOST_TEXT ? quote : TRIPLE.exec(quote)?.[0].trim() ?? '';
      if (list.length !== 3 || units.length > 1 || nums.some((k) => k.range || !k.raw) || !n.every((v) => v > 0 && v < 10_000) || !text || text.length > MOST_TEXT) return null; // there is something here we can't quote plainly
      const key = n.join(), same = found.get(key); if (same) same.push({ text, n: n as Loose['n'], unit }); else found.set(key, [{ text, n: n as Loose['n'], unit }]);
    }
  }
  const [one, ...more] = [...found.values()]; if (!one || more.length || new Set(one.flatMap((l) => l.unit ?? [])).size > 1) return null;
  return one.find((l) => l.unit) ?? one[0];
}

// ---------- prices ----------
const CODES = ['USD', 'CAD', 'AUD', 'NZD', 'GBP', 'EUR', 'SEK', 'NOK', 'DKK', 'CHF', 'JPY', 'INR', 'SGD', 'HKD', 'MXN', 'PLN'];
const DOLLARS: [RegExp, string][] = [[/\bUS\s?\$|\$\s?US\b/i, 'USD'], [/\b(?:CA|C)\s?\$|\$\s?CA\b/i, 'CAD'], [/\b(?:AU|A)\s?\$/i, 'AUD'], [/\bNZ\s?\$/i, 'NZD'], [/\bHK\s?\$/i, 'HKD'], [/\bS\s?\$/, 'SGD'], [/\bMX\s?\$/i, 'MXN']];
const LANDS: [RegExp, string][] = [[/\.ca$|\/(en|fr)[-_]ca(\/|$)|\/ca\/(en|fr)(\/|$)/i, 'CAD'], [/\.au$|\/(en[-_])?au(\/|$)/i, 'AUD'], [/\.nz$|\/(en[-_])?nz(\/|$)/i, 'NZD'], [/\.sg$|\/(en[-_])?sg(\/|$)/i, 'SGD'], [/\.hk$/i, 'HKD'], [/\.mx$|\/(es[-_])?mx(\/|$)/i, 'MXN']];

// Two-letter endings that shops all over the world use. Any other one is a country, whose "$" or "¥" may be another money than ours.
const ANYWHERE = /(^|\.)(?!com?\.)[a-z0-9-]+\.(us|co|io|ai|me|tv|shop|store|[a-z]{3,})$/;

// The words around a price, the page's address, and the currency code the page gives, if any → an amount only when there is exactly one.
export function readPrice(text: string, url: string, code?: string | null): { price: number | null; currency: string | null } {
  const none = { price: null, currency: null }, s = text.replace(/\u00a0|\u202f/g, ' ');
  if (/per month|\/\s?mo\b|monthly|a month|\bfrom\b|starting at|deposit/i.test(s)) return none; // not what the piece costs
  const said = CODES.find((c) => new RegExp(`\\b${c}\\b`, 'i').test(s)), given = CODES.find((c) => c === String(code ?? '').toUpperCase()), odd = /^[a-z]{3}$/i.test(code ?? '') && !given; let currency: string | null = said ?? null;
  if (!currency && odd) return none; // the page names a money we don't know, so its "$" isn't one of ours
  if (!currency && s.includes('$')) {
    const u = (() => { try { return new URL(url); } catch { return null; } })(), land = u && LANDS.find(([r]) => r.test(u.hostname) || r.test(u.pathname));
    currency = DOLLARS.find(([r]) => r.test(s))?.[1] ?? (given ? (/D$|MXN/.test(given) ? given : null) : land ? land[1] : u && ANYWHERE.test(u.hostname) ? 'USD' : null);
  }
  if (!currency) currency = s.includes('£') ? 'GBP' : s.includes('€') ? 'EUR' : s.includes('₹') ? 'INR' : /\bkr\b/i.test(s) && given && /SEK|NOK|DKK/.test(given) ? given : s.includes('¥') && (given === 'JPY' || /^https?:\/\/[^/]+\.jp(\/|$)/i.test(url)) ? 'JPY' : null;
  if (!currency || (given && !said && !currency.endsWith('D') && currency !== given)) return none;
  const amounts = [...s.matchAll(/(?<![\d.,])(\d{1,3}(?:[ ,.']\d{3})+(?:[.,]\d{1,2})?|\d+(?:[.,]\d{1,2})?)(?![\d]|\s?%)/g)].map((m) => ({ v: toNumber(m[1], true), at: m.index, end: m.index + m[0].length }));
  // A sale or current price can itself be a range. Do not pick its first endpoint as the price of this piece.
  if (amounts.some((a, i) => i > 0 && /^\s*(?:-|–|—|to)\s*(?:(?:US|CA|AU|NZ|HK|MX|S)?\s?[$£€¥₹]|(?:USD|CAD|AUD|NZD|GBP|EUR)\s*)?\s*$/i.test(s.slice(amounts[i - 1].end, a.at)))) return none;
  const now = /\b(?:now|sale(?: price)?|current(?: price)?)\b\D{0,12}(?=\d)/i.exec(s), pick = now && amounts.find((a) => a.at === now.index + now[0].length);
  const price = pick ? pick.v : new Set(amounts.map((a) => a.v)).size === 1 ? amounts[0].v : null;
  return price != null && price > 0 && price < 1e6 ? { price: Math.round(price * 100) / 100, currency } : none;
}

// ---------- what it is ----------
const KINDS: [RegExp, Type][] = [ // the first that matches, so "coffee table" comes before "table" and "sofa table" is no sofa
  [/\b(coffee|cocktail) tables?\b/, 'coffee table'], [/\b(night ?stands?|bedside tables?|end tables?|side tables?)\b/, 'nightstand'], [/\b(dining|kitchen) tables?\b/, 'dining table'],
  [/\b(sideboards?|credenzas?|buffets?|dressers?|media (consoles?|units?|cabinets?)|tv (stands?|units?|benches|bench|consoles?)|chests? of drawers|\d-drawer (chest|dresser))\b/, 'sideboard'],
  [/\b(book ?cases?|book ?shel(f|ves)|shelving units?|shelf units?|wardrobes?)\b/, 'shelf'], [/\b(floor|table|desk|standing) lamps?\b/, 'lamp'], [/\bdesk chairs?|office chairs?|dining chairs?|side chairs?\b/, 'chair'],
  [/\b(sofas?|couch(es)?|love ?seats?|sectionals?|settees?)\b/, 'sofa'], [/\b(arm ?chairs?|accent chairs?|lounge chairs?|club chairs?|swivel chairs?|recliners?)\b/, 'armchair'],
  [/\b(area rugs?|rugs?)\b/, 'rug'], [/\b(desks?)\b/, 'desk'], [/\b(beds?|bed frames?)\b/, 'bed'], [/\b(chairs?)\b/, 'chair'], [/\b(lamps?)\b/, 'lamp'], [/\b(tvs?|televisions?)\b/, 'tv'], [/\b(potted plants?|plants?)\b/, 'plant'],
];
export const typeFrom = (name: string): Type | null => KINDS.find(([r]) => r.test(name.toLowerCase()))?.[1] ?? null;

// ---------- the colour we draw it in: the nearest plain one, only for the picture ----------
const COLOURS: [RegExp, string][] = [[/charcoal|graphite|anthracite/, '#45484d'], [/black|ebony/, '#2b2c2f'], [/navy|indigo/, '#2f3f5f'], [/teal|petrol/, '#2f6b6d'], [/sage|olive/, '#8a9574'], [/green|emerald|forest/, '#4f7257'], [/rust|terracotta|orange/, '#b0603a'], [/burgundy|wine|plum/, '#6f3346'], [/pink|blush|rose/, '#d3a3a0'], [/red/, '#a23b35'], [/mustard|yellow|ochre|gold|brass/, '#cf9d38'], [/blue|denim/, '#5f7ea3'], [/walnut|espresso|chocolate/, '#6b4a35'], [/cognac|tan|camel|caramel|brown|leather/, '#8f5f3c'], [/oak|pine|birch|natural|wood/, '#c79a68'], [/beige|oat|sand|linen|cream|ivory|taupe/, '#d8ccb8'], [/white|snow/, '#eeebe4'], [/silver|light gr[ea]y/, '#b9bcc0'], [/gr[ea]y|slate/, '#7f868c']];
export const colourFrom = (words: string, other = '#b9aea4') => COLOURS.find(([r]) => new RegExp(`\\b(${r.source})\\b`).test(words.toLowerCase()))?.[1] ?? other;
