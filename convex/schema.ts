// What is stored. A house is split into its rooms, so two people working in two rooms never get in each other's way.
import { defineSchema, defineTable } from 'convex/server';
import { v } from 'convex/values';

// ---------- shapes. Lengths are metres ----------
const n = v.number(), s = v.string(), maybe = v.optional;
const opening = v.object({ id: s, type: s, edge: n, start: n, width: n, y: n, h: n }); // a door, window or gap in wall `edge`

const piece = { id: s, type: s, name: s, x: n, z: n, rot: n, w: n, d: n, h: n, color: s, price: n, locked: v.boolean(), sku: maybe(s), replaces: maybe(s) };
const item = v.object({ ...piece, mine: maybe(v.object({ item: v.object(piece), at: v.union(s, v.null()) })) }); // mine: your own piece that a new one took the place of

const fitting = v.object({ id: s, kind: s, name: s, x: n, z: n, rot: n, w: n, d: n, h: n, power: n, lift: maybe(n), light: maybe(s), added: maybe(v.boolean()) }); // a light or screen that belongs to the house

const orNot = (x: typeof n) => v.union(x, v.null());
const product = { name: s, shop: s, type: v.union(s, v.null()), price: orNot(n), currency: v.union(s, v.null()), w: orNot(n), d: orNot(n), h: orNot(n), color: s, sizeFrom: v.union(v.literal('page'), v.literal('you'), v.null()),
  loose: maybe(v.object({ text: s, n: v.array(n), unit: v.union(v.literal('mm'), v.literal('cm'), v.literal('m'), v.literal('in'), v.literal('ft'), v.null()) })), // three numbers the page gives without saying which is which
};

// ---------- tables ----------
export default defineSchema({
  // One saved house. The slug in its link is the only key to it.
  houses: defineTable({ slug: v.string(), name: v.string(), floors: v.array(v.object({ id: v.string(), name: v.string() })) }).index('by_slug', ['slug']),

  // One room. `version` goes up with every save. `first` is how it was when the house was saved, so undo can always go back there.
  rooms: defineTable({
    houseId: v.id('houses'), roomId: v.string(), floor: v.number(), order: v.number(), version: v.number(),
    name: v.string(), source: v.string(), height: v.number(), poly: v.array(v.array(v.number())), openings: v.array(opening),
    wall: v.string(), ground: v.string(), items: v.array(item), fittings: v.array(fitting), first: v.array(item),
  }).index('by_houseId_and_roomId', ['houseId', 'roomId']),

  // Who is looking at a house now. `visitor` is that browser's secret; other people only ever see `publicId`.
  presence: defineTable({
    houseId: v.id('houses'), visitor: v.string(), publicId: v.string(), name: v.string(), colour: v.string(),
    roomId: v.union(v.string(), v.null()), pieceId: v.union(v.string(), v.null()), seenAt: v.number(),
  }).index('by_houseId_and_visitor', ['houseId', 'visitor']).index('by_seenAt', ['seenAt']),

  // A piece of furniture read from a shop's page by Firecrawl.
  products: defineTable({
    houseId: v.id('houses'), url: v.string(), startedAt: v.number(), message: v.optional(v.string()),
    status: v.union(v.literal('reading'), v.literal('ready'), v.literal('needs_size'), v.literal('failed')), ...product,
  }).index('by_houseId_and_url', ['houseId', 'url']).index('by_url', ['url', 'status', 'sizeFrom']),

  // One question to Ask, and its checked answer in the shape ask.js gives. Kept for a day.
  asks: defineTable({
    houseId: v.id('houses'), roomId: v.string(), request: v.string(), selected: v.union(v.string(), v.null()), startedAt: v.number(),
    status: v.union(v.literal('thinking'), v.literal('ready'), v.literal('failed')), message: v.optional(v.string()), answer: v.optional(v.any()),
  }).index('by_startedAt', ['startedAt']),
});
