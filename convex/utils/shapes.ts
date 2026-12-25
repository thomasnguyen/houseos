// The shapes of a house, as Convex validators. `stored...` is what the tables hold (schema.ts). `sent...` is what a browser may send: the same
// names and types, but a field may be left out, because older pages and hand-written scans don't know every one. clean.ts fills those in.
// An unknown field or a wrong type is refused before any of our code runs. Lengths are metres, turns are radians.
import { v } from 'convex/values';

const text = v.string();
const number = v.number();
const flag = v.boolean();
const textOrNull = v.union(v.string(), v.null());
const outline = v.array(v.array(v.number())); // corners, each [x, z]

// ---------- stored ----------
const pieceFields = {
  id: text,
  type: text,
  name: text,
  x: number,
  z: number,
  rot: number,
  w: number,
  d: number,
  h: number,
  color: text,
  price: number,
  locked: flag,
  lift: v.optional(number), // how high it hangs, for a piece on a wall
  sku: v.optional(text),
  replaces: v.optional(text),
};
// `mine`: the person's own piece, kept while a new one stands in its place. `at` is where the new one stood then.
export const storedPiece = v.object({
  ...pieceFields,
  mine: v.optional(v.object({ item: v.object(pieceFields), at: textOrNull })),
});

// A door, window or gap in wall number `edge`
export const storedOpening = v.object({
  id: text,
  type: text,
  edge: number,
  start: number,
  width: number,
  y: number,
  h: number,
});

// A light or a screen that belongs to the house: never priced, never checked for fit
export const storedFitting = v.object({
  id: text,
  kind: text,
  name: text,
  x: number,
  z: number,
  rot: number,
  w: number,
  d: number,
  h: number,
  power: number,
  lift: v.optional(number),
  light: v.optional(text),
  added: v.optional(flag),
});

// ---------- sent by a browser ----------
const sentPlainPiece = v.object(pieceFields).partial();
export const sentPiece = sentPlainPiece.extend({
  mine: v.optional(v.object({ item: sentPlainPiece, at: v.optional(textOrNull) })),
});
export const sentFitting = storedFitting.partial();
const sentOpening = storedOpening.partial().extend({
  edge: v.optional(v.union(number, text)), // some scan files write the wall's number as text
});
const sentRoom = v.object({
  id: v.optional(text),
  name: v.optional(text),
  source: v.optional(v.union(text, number)), // kept from a scan file as it was written; clean.ts makes it text
  height: v.optional(number),
  ceiling: v.optional(v.union(number, v.null())),
  poly: v.optional(outline),
  openings: v.optional(v.array(sentOpening)),
  wall: v.optional(text),
  floor: v.optional(text),
  items: v.optional(v.array(sentPiece)),
  fittings: v.optional(v.array(sentFitting)),
});
export const sentHouse = v.object({
  version: v.optional(number),
  name: v.optional(text),
  floors: v.array(v.object({ id: v.optional(text), name: v.optional(text), rooms: v.array(sentRoom) })),
  skipped: v.optional(number), // core.js notes here which rooms of a scan it couldn't use
  left: v.optional(v.array(text)),
});

// ---------- a size read from a shop's page ----------
// Three numbers the page gives without saying which is which
export const looseSize = v.object({
  text,
  n: v.array(number),
  unit: v.union(v.literal('mm'), v.literal('cm'), v.literal('m'), v.literal('in'), v.literal('ft'), v.null()),
});

// ---------- an answer from Ask, in the shape ask.js gives ----------
const change = v.object({
  step: number,
  kind: text,
  id: textOrNull,
  sku: textOrNull,
  name: textOrNull,
  reason: text,
  price: number,
  from: v.union(storedPiece, text, v.null()), // a piece, or the old colour or floor
  to: v.union(storedPiece, text, v.null()),
});
const refusedChange = v.object({
  kind: text,
  id: textOrNull,
  sku: textOrNull,
  name: textOrNull,
  code: text,
  why: text,
});
const moneyOrNull = v.union(v.number(), v.null());
export const askAnswer = v.object({
  status: v.union(v.literal('none'), v.literal('partly'), v.literal('done')),
  reply: text,
  changes: v.array(change),
  refused: v.array(refusedChange),
  total: v.object({
    before: number,
    after: number,
    change: number,
    bought: number,
    budget: moneyOrNull,
    left: moneyOrNull,
    limit: moneyOrNull,
  }),
  room: v.object({
    id: text,
    name: text,
    source: text,
    poly: outline,
    height: number,
    ceiling: v.optional(v.union(number, v.null())),
    openings: v.array(storedOpening),
    items: v.array(storedPiece),
    wall: text,
    floor: text,
  }),
  tries: number,
  seconds: number,
});
