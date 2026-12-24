// The tables. A house is split into its rooms, so two people working in two rooms never get in each other's way.
import { defineSchema, defineTable } from 'convex/server';
import { v } from 'convex/values';
import { fitting, item, opening, product } from './shapes';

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
  }).index('by_houseId_and_url', ['houseId', 'url']).index('by_url', ['url']),

  // One question to Ask, and its checked answer in the shape ask.js gives. Kept for a day.
  asks: defineTable({
    houseId: v.id('houses'), roomId: v.string(), request: v.string(), selected: v.union(v.string(), v.null()), startedAt: v.number(),
    status: v.union(v.literal('thinking'), v.literal('ready'), v.literal('failed')), message: v.optional(v.string()), answer: v.optional(v.any()),
  }).index('by_startedAt', ['startedAt']),
});
