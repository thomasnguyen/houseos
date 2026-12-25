// What we ask Firecrawl for, and what we read out of its answer. Pure functions (test/page.test.mjs).
// Name, price and size come from the page's own text by plain rules (utils/main.ts, find.ts, sizes.ts, prices.ts), so the same page text always
// gives the same ones. Firecrawl's language model only says whether the page sells one piece of furniture, and hints at its kind and colour.
import { sizeLines } from './utils/find.ts';
import { isForSet, mainOf, manySizes, moneyOf, priceLine, spelled } from './utils/main.ts';
import { TYPES, colourFrom, isType, typeFrom, type Type } from './utils/pieces.ts';
import { readPrice } from './utils/prices.ts';
import { readLoose, readSizes, type Loose, type Size } from './utils/sizes.ts';

export type Found = Size & {
  name: string;
  type: Type | null;
  price: number | null;
  currency: string | null;
  priceIssue?: 'set'; // the shown price does not establish the cost of buying one piece
  color: string;
  loose?: Loose; // three numbers the page gives without saying which is which
  clash?: ('w' | 'd' | 'h')[]; // sides about which the page says two different things
};

// ---------- what we ask ----------
const PROMPT = [
  'This is a page from a shop.',
  "The main product is the one the page's title and main heading name.",
  'Answer about it only: adverts, sponsored and similar items stand above and below it.',
  'If the page does not state something, leave it empty.',
].join(' ');
const SCHEMA = {
  type: 'object',
  required: ['is_furniture_product'],
  properties: {
    is_furniture_product: {
      type: 'boolean',
      description: 'true only if the page sells one particular piece of furniture, lamp, rug, TV or plant',
    },
    kind: { type: 'string', enum: [...TYPES, 'other'], description: 'Which of these it is' },
    colour: { type: 'string', description: 'The selected colour, as the page names it' },
  },
};
export const question = (url: string) => ({
  url,
  formats: ['markdown', { type: 'json', prompt: PROMPT, schema: SCHEMA }],
  onlyMainContent: false,
  timeout: 60_000,
  maxAge: 86_400_000,
});

// ---------- what we believe ----------
const LONGEST = 600_000; // characters
const NO_PRICE = { price: null, currency: null };
type Scraped = { markdown?: unknown; json?: Record<string, unknown>; metadata?: Record<string, unknown> };

// null: this is not a page with one piece of furniture on it. `asked`: the kind the person said it is, which beats the page.
export function readAnswer(data: unknown, url: string, asked: Type | null): Found | null {
  const { markdown, json, metadata } = (data ?? {}) as Scraped;
  const model = json ?? {}; // what Firecrawl's model answered
  const meta = metadata ?? {};
  const page = typeof markdown === 'string' ? markdown.slice(0, LONGEST) : '';
  const isError = Number(meta.statusCode ?? 200) >= 400;
  const isFurniture = model.is_furniture_product === true || asked;
  if (!page || isError || !isFurniture) return null;

  // Which product is this page about?
  const titles = [oneLine(meta.title, 200), oneLine(meta.ogTitle, 200)].filter(Boolean);
  const title = titles[0] ?? '';
  const main = mainOf(page, titles);
  const rest = main?.rest ?? page;
  const name = (main ? spelled(oneLine(main.name, 120), titles) : title).slice(0, 60).trim();
  if (!name) return null;
  const type = asked ?? typeFrom(name) ?? typeFrom(title) ?? (isType(model.kind) ? model.kind : null);

  const lines = sizeLines(rest);
  const { size: read, clash } = readSizes(lines, type);
  const size = manySizes(main?.name ?? name, read);
  const hasNoSize = !size.w && !size.d && !size.h && !clash.length;
  const loose = hasNoSize ? readLoose(lines) : null;

  const cost = main && priceLine(rest); // no main heading, no price: it could be a neighbour's
  const onPage = cost ? readPrice(cost, url, moneyOf(page, meta)) : NO_PRICE;
  const set = !!onPage.price && isForSet([name, ...titles], rest, onPage.price);
  const price = set ? NO_PRICE : onPage;
  return {
    name,
    type,
    ...size,
    ...price,
    ...(set ? { priceIssue: 'set' as const } : {}),
    color: colourFrom(name, '') || colourFrom(oneLine(model.colour, 60)),
    ...(loose ? { loose } : {}),
    ...(clash.length ? { clash } : {}),
  };
}

function oneLine(v: unknown, most: number) {
  if (typeof v !== 'string') return '';
  const text = v.replace(/[<>\p{Cc}]/gu, ' ').replace(/\s+/g, ' ');
  return text.trim().slice(0, most);
}

// What the person has to tell us before the piece can be tried, as sentences. null: nothing, the page said it all.
type Facts = Size & { type: string | null; clash?: Found['clash'] };
export function whatIsMissing({ type, w, d, h, clash = [] }: Facts) {
  const sides = [
    { side: 'w', metres: w, words: 'how wide it is' },
    { side: 'd', metres: d, words: 'how deep it is' },
    { side: 'h', metres: h, words: 'how high it is' },
  ] as const;
  const givenTwice = sides.filter(({ side }) => clash.includes(side)).map(({ words }) => words);
  const notGiven: string[] = sides
    .filter((s) => !s.metres && !clash.includes(s.side))
    .map(({ words }) => words);
  if (!type) notGiven.unshift('what kind of piece it is');

  const sentences: string[] = [];
  if (givenTwice.length) {
    sentences.push(`The page gives two different sizes for ${inWords(givenTwice, 'and')}.`);
  }
  if (notGiven.length) sentences.push(`We couldn’t tell from the page ${inWords(notGiven, 'or')}.`);
  return sentences.join(' ') || null;
}

// "a, b and c"
function inWords(list: string[], word: 'and' | 'or') {
  if (list.length < 2) return list.join();
  return `${list.slice(0, -1).join(', ')} ${word} ${list.at(-1)}`;
}
