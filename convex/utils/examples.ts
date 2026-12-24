// The example links on the first screen (web/examples.json). Pressing one reads the shop's page like any other link, but once a day at most for
// the whole site (limits.ts). These are the readings we fall back on when that can't be done: when it fails, was tried already today, or there
// is no key. They were really read from the shops' pages through Firecrawl on the evening of 23 December 2026 (Pacific time), and the card says
// that it shows a saved reading and its date. A reading goes in here only from a live answer.
const UNTIL = Date.parse('2027-01-16T08:00:00Z'); // the end of 15 January, Pacific time. Older than that, a price helps nobody

type Kept = {
  url: string;
  shop: string;
  readAt: number;
  name: string;
  type: string;
  price: number;
  currency: string;
  w: number;
  d: number;
  h: number;
  color: string;
};

export const isExample = (url: string) => KEPT.some((k) => k.url === url);

// The saved reading of this page, if it is one of the examples and hasn't run out
export function keptFor(url: string, type: string | null, now: number): Kept | null {
  if (now >= UNTIL) return null;
  return KEPT.find((k) => k.url === url && (!type || k.type === type)) ?? null;
}

// Is this row such a saved reading? Its time gives it away: no live reading was made in that same millisecond.
export const isSaved = (row: { url: string; startedAt: number }) =>
  KEPT.some((k) => k.url === row.url && k.readAt === row.startedAt);

// A saved reading, as a row of the products table
export function asRow({ readAt, ...facts }: Kept) {
  return { ...facts, startedAt: readAt, status: 'ready' as const, sizeFrom: 'page' as const };
}

export const KEPT: Kept[] = [
  {
    url: 'https://www.ikea.com/us/en/p/kivik-sofa-grann-bomstad-black-80519531/',
    shop: 'ikea.com',
    readAt: 1798085534527,
    name: 'KIVIK sofa, Grann/Bomstad black',
    type: 'sofa',
    price: 1299,
    currency: 'USD',
    w: 2.27,
    d: 0.949,
    h: 0.829,
    color: '#2b2c2f',
  },
  {
    url: 'https://www.article.com/product/22557/timber-90-sofa-olio-green',
    shop: 'article.com',
    readAt: 1798085551675,
    name: 'Timber 90" Sofa - Olio Green',
    type: 'sofa',
    price: 1299,
    currency: 'USD',
    w: 2.286,
    d: 0.914,
    h: 0.826,
    color: '#4f7257',
  },
  {
    url: 'https://www.crateandbarrel.com/lounge-2-piece-sectional-sofa-with-chaise-lounge/s321221',
    shop: 'crateandbarrel.com',
    readAt: 1798085542151,
    name: 'Lounge 2-Piece Sectional Sofa with Chaise Lounge',
    type: 'sofa',
    price: 3698,
    currency: 'USD',
    w: 3.175,
    d: 1.626,
    h: 0.635,
    color: '#b9aea4',
  },
];
