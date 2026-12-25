// Which product is the page about? Shops put adverts and "similar items" above and below their own product, with names and prices that look just
// as real. The page's title and its main heading say which one is meant. Pure functions, tested in
// test/page.test.mjs. When this can't be settled, the price is left out rather than taken from a neighbour.
import { bare } from './quotes.ts';
import type { Size } from './sizes.ts';

const letters = (s: string) => bare(s).replace(/[^\p{L}\p{N}]/gu, '');

// The main product's heading, and the page from there on. null: no heading says what the title says.
export function mainOf(page: string, titles: string[]): { name: string; rest: string } | null {
  const headings = [...page.matchAll(/^[ \t]*(?:\d+\.|[-*+•])?[ \t]*(#{1,3})[ \t]+(.+)$/gm)]
    .map((m) => ({ level: m[1].length, name: withoutMarks(m[2]), at: m.index }))
    .filter((h) => agrees(h.name, titles));
  const highest = Math.min(...headings.map((h) => h.level));
  const main = headings.find((h) => h.level === highest);
  return main ? { name: main.name, rest: page.slice(main.at) } : null;
}

// A link's words without its address, and no bold marks
function withoutMarks(row: string) {
  return row
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/[*_\\]+/g, '')
    .trim();
}

// Do most words of this name stand in one of the titles? "Bamboo King bed frame" is not "Platform Bed & Reviews".
export function agrees(name: string, titles: string[]): boolean {
  const words = name.split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 2);
  if (!words.length) return false;
  return titles.some((title) => {
    const all = letters(title);
    const hits = words.filter((w) => all.includes(letters(w))).length;
    const isMost = hits * 3 >= words.length * 2;
    return isMost && (hits > 1 || all.startsWith(letters(name)));
  });
}

// The name as the title spells it, when only the spaces differ: some pages run "KIVIK" and "Sofa" together in the heading
export function spelled(name: string, titles: string[]): string {
  const wanted = letters(name);
  for (const title of titles) {
    const all = letters(title);
    const places = [...title.matchAll(/[\p{L}\p{N}]/gu)].map((m) => m.index); // where each letter stands in the title
    const at = all.indexOf(wanted);
    if (at < 0 || places.length !== all.length) continue;
    const inTitle = title.slice(places[at], places[at + wanted.length - 1] + 1);
    if (inTitle.split(' ').length > name.split(' ').length) return inTitle;
  }
  return name;
}

// "Shelter Sofa (59.25"–92")" is sold in several lengths, and the one size on the page is only one of them: ask which.
const LENGTHS = /(\d+(?:\.\d+)?)\s*(?:["”″]|cm|in\b)?\s*[–—-]\s*(\d+(?:\.\d+)?)\s*(["”″]|cm|in\b)/i;
export function manySizes(name: string, size: Size): Size {
  const match = LENGTHS.exec(name);
  if (!match || size.w == null || size.d == null) return size;
  const metres = /cm/i.test(match[3]) ? 0.01 : 0.0254;
  const shortest = +match[1];
  const longest = +match[2];
  const long = Math.max(size.w, size.d);
  const isOneOfThem = long >= shortest * metres - 0.01 && long <= longest * metres + 0.01;
  if (shortest >= longest || !isOneOfThem) return size;
  return size.w >= size.d ? { ...size, w: null } : { ...size, d: null };
}

// ---------- its price ----------
const MONEY = /[$€£¥₹]\s?\d|\d\s?(?:kr|€|£|USD|EUR|GBP|CAD|AUD)(?![a-z])/i;
const AMOUNT = String.raw`(?:[A-Z]{2,3}\s?)?[$€£¥₹]?\s?\d[\d.,' ]*(?:\s?(?:kr|€|£|[A-Z]{3})(?![a-z]))?`;
const NEAR = 40; // rows from the heading to the first price
const ROWS = 5; // rows a price may take

const OLD_PRICE_WORDS = String.raw`was|reg(?:ular)?|list|orig(?:inal)?(?:ly)?|compare at|rrp|msrp|save|you save`;
const NOT_THE_PRICE = new RegExp(
  [
    '~~.*?~~', // struck through
    String.raw`${AMOUNT}\s*off\b`,
    String.raw`\b(?:${OLD_PRICE_WORDS})\b\.?:?(?:\s*price)?:?\s*${AMOUNT}(?:\s*\(?\d+\s?%\)?)?`,
    String.raw`\(?-?\d+\s?%(?:\s*off)?\)?`,
  ].join('|'),
  'gi',
);
const PRICE_WORDS = 'now|our|sale|current|price|limited time offer|new|special|clearance';
const ONLY_A_PRICE = new RegExp(String.raw`^(?:${AMOUNT}|${PRICE_WORDS}|[\s:|*\\.,–-])+$`, 'i');

// The rows with the price right under the main heading, without what is struck through or was asked before. null: none.
export function priceLine(rest: string): string | null {
  const rows = rest.split('\n').filter((row) => row.trim());
  const below = rows.slice(1);
  const first = below.findIndex((row) => MONEY.test(row));
  if (first < 0 || first > NEAR) return null;
  const prices = below
    .slice(first, first + ROWS)
    .map(withoutOldPrices)
    .filter((row) => MONEY.test(row) && ONLY_A_PRICE.test(row));
  return prices.length ? prices.join(' | ') : null;
}

function withoutOldPrices(row: string) {
  return row
    .replace(/\u00a0/g, ' ')
    .replace(NOT_THE_PRICE, ' ')
    .replace(/^[ \t]*[-*+•][ \t]+/, '')
    .trim();
}

// ---------- is that price for one piece? ----------
const SEVERAL = '(?:[2-9]|[1-9]\\d|two|three|four|five|six|eight|ten|twelve)';
const SET = `(?:a )?(?:set|pack|pair|box) of ${SEVERAL}|${SEVERAL}[- ]pack|(?:a )?pair`;
const CHOICE =
  '(?:(?:select|selected|choose) )?(?:quantity|qty|set size|pack size|size|style|option|configuration)';

// "Austin Armchair, set of 2", "Table with set of 4 chairs"
const NAMES_SET = new RegExp(
  String.raw`^(?:${SET})\b|(?:set|pack|pair|box) of ${SEVERAL}\)?$|(?:with|and|plus|&|\+) (?:a )?set of ${SEVERAL} (?:[\w-]+ ){0,3}(?:chairs|stools|benches)$`,
  'i',
);
// "Quantity: Set of 2", "Quantity: 2", "Sold as a pair"
const SAYS_SET = new RegExp(
  String.raw`^(?:${CHOICE} ?:? ?(?:${SET})|(?:quantity|qty|set size|pack size) ?:? ?${SEVERAL}|(?:only )?sold (?:only )?(?:as|in) (?:${SET}s?)|(?:the )?price (?:shown )?(?:is )?(?:for|per) (?:${SET}|set))(?: (?:chairs|armchairs|stools|tables|nightstands|lamps|benches))?\.?$`,
  'i',
);
// A per-piece price is not the cost of buying one piece if the shop requires a multiple.
const MUST_BUY_SET = new RegExp(
  String.raw`^(?:(?:these |the )?(?:chairs|armchairs|stools|benches|tables|nightstands|lamps) (?:are )?)?(?:only )?sold(?: and shipped)? (?:only )?(?:as|in) (?:${SET}s?)(?:[.,;] (?:the )?price (?:shown )?is (?:shown )?per (?:chair|armchair|stool|bench|table|nightstand|lamp|piece|item))?\.?$`,
  'i',
);
const JUST_A_SET = new RegExp(String.raw`^\(?(?:(?:for|per|\/) ?)?(?:${SET}|per set)\)?$`, 'i');
const SAYS_ONE = new RegExp(String.raw`^${CHOICE} ?:? ?(?:individual|single|each|one|set of 1)\b`, 'i');
const OTHER_PRODUCTS =
  /^\s*#*\s*(?:you (?:may|might)|similar|related|recommended|customers|frequently|recently|more from|more like|complete the|shop the|pairs? well|goes with|sponsored|compare)\b/i;
const FAR = 200; // rows from the heading

// Does the page say the price buys a set, or a single piece cannot be bought? Rows about other products don't count.
export function isForSet(names: string[], rest: string, price: number): boolean {
  if (names.some((name) => name.split('|').some((part) => NAMES_SET.test(part.trim())))) return true;
  const rows = rest.split('\n').filter((row) => row.trim());
  const end = rows.findIndex((row, i) => i > 0 && OTHER_PRODUCTS.test(row));
  const own = rows
    .slice(1, end < 0 ? FAR : Math.min(end, FAR))
    .filter((row) => !/^\s*[-*+]?\s*\[ \]/.test(row)) // a box that isn't ticked
    .map((row) => withoutPrice(plainRow(row), price));
  // An explicit set price or selected set conflicts with a single choice; do not present that price as one piece.
  if (own.some((row) => SAYS_SET.test(row) || MUST_BUY_SET.test(row))) return true;
  if (own.some((row) => SAYS_ONE.test(row))) return false;
  return own.some((row) => JUST_A_SET.test(row));
}

function plainRow(row: string) {
  const text = withoutMarks(row).replace(/^\s*(?:[-+•]\s+)?(?:\[x\])?|[|#]+/gi, ' ');
  return text.replace(/\s+/g, ' ').trim();
}

// "Set of 2 $1,998" is about this price. "Set of 2 $1,998" beside a price of $999 isn't, and stays as it is.
function withoutPrice(row: string, price: number) {
  return row
    .replace(/[$€£¥₹]\s?(\d[\d,]*(?:\.\d+)?)/g, (all, amount) =>
      Number(amount.replace(/,/g, '')) === price ? '' : all,
    )
    .trim();
}

const DOLLARS = 'USD|CAD|AUD|NZD|SGD|HKD|TWD|BZD|JMD|TTD|MXN|COP|CLP|ARS|UYU';
const NAMED_DOLLARS = [
  new RegExp(String.raw`\b(?:[Pp]rices?|[Cc]urrency)\b[^\n]{0,40}?\b(${DOLLARS})\b`, 'g'), // "Prices in CAD"
  new RegExp(String.raw`[$]\s?\d[\d.,]*\s?(${DOLLARS})\b`, 'g'), // "$1,299 CAD"
];
// The money a "$" stands for, when the page says so next to a price or the word currency. null: it doesn't, or names several
export function moneyOf(page: string, meta: Record<string, unknown>): string | null {
  for (const code of [meta['og:price:currency'], meta['product:price:currency']]) {
    if (typeof code === 'string' && /^[A-Z]{3}$/.test(code)) return code;
  }
  const named = new Set(NAMED_DOLLARS.flatMap((pattern) => [...page.matchAll(pattern)].map((m) => m[1])));
  return named.size === 1 ? [...named][0] : null;
}
