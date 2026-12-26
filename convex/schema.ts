// HouseOS on Convex. Paste a shop's link and find out if the real piece fits your home, before you buy it.
//   products  a shop's page, read once by Firecrawl for every house that asked, and believed only where plain code can point at the words
//   rooms     a house is split into its rooms, so two people working in two rooms never get in each other's way. Each save carries a version
//   asks      what someone typed or said, and an answer that has already passed the same fit check as a hand-made change
//   kept      the houses someone who signed in chose to find again on another device
//   presence  who is here and what they hold, live
// Every screen is a subscription, so a change shows up everywhere at once. Every argument is validated (utils/shapes.ts), every paid call is limited three ways (utils/limits.ts),
// and every id a browser sends is checked against the link it came with (utils/access.ts).
import { defineSchema, defineTable } from 'convex/server';
import { v } from 'convex/values';
import { looseSize, storedFitting, storedOpening, storedPiece } from './utils/shapes.ts';

const textOrNull = v.union(v.string(), v.null());
const numberOrNull = v.union(v.number(), v.null());

export default defineSchema({
  // One saved house. The slug in its link is the key to it. `viewSlug` opens the same house only to look, and is made when someone asks for it.
  houses: defineTable({
    slug: v.string(),
    viewSlug: v.optional(v.string()),
    pendingEditSlug: v.optional(v.string()),
    name: v.string(),
    remembers: v.optional(v.boolean()), // Supermemory was sent a request from here, and nobody has cleared it since
    forgotten: v.optional(v.number()), // how often what it remembered was cleared. Part of the name it is kept under (memory.ts)
    floors: v.array(v.object({ id: v.string(), name: v.string() })),
  })
    .index('by_slug', ['slug'])
    .index('by_viewSlug', ['viewSlug'])
    .index('by_pendingEditSlug', ['pendingEditSlug']),

  // One room. `version` goes up with every save. `first` is how it was when the house was saved, so undo can always go back there.
  rooms: defineTable({
    houseId: v.id('houses'),
    roomId: v.string(),
    floor: v.number(), // which floor of the house
    order: v.number(), // its place on that floor
    version: v.number(),
    name: v.string(),
    source: v.string(),
    height: v.number(),
    ceiling: v.optional(v.union(v.number(), v.null())),
    poly: v.array(v.array(v.number())),
    openings: v.array(storedOpening),
    wall: v.string(),
    ground: v.string(), // what the floor is made of
    items: v.array(storedPiece),
    fittings: v.array(storedFitting),
    first: v.array(storedPiece),
  }).index('by_houseId_and_roomId', ['houseId', 'roomId']),

  // Who is looking at a house now. `visitor` is that browser's secret; other people only ever see `publicId`.
  presence: defineTable({
    houseId: v.id('houses'),
    visitor: v.string(),
    publicId: v.string(),
    name: v.string(), // theirs, or one the server gave them
    colour: v.string(),
    face: v.optional(v.string()), // one of the pictures in web/faces
    roomId: textOrNull,
    pieceId: textOrNull,
    looking: v.optional(v.boolean()), // came by a view-only link
    seenAt: v.number(),
  })
    .index('by_houseId_and_visitor', ['houseId', 'visitor'])
    .index('by_seenAt', ['seenAt']),

  // A piece of furniture read from a shop's page by Firecrawl. Sizes are metres.
  products: defineTable({
    houseId: v.id('houses'),
    url: v.string(),
    startedAt: v.number(),
    message: v.optional(v.string()),
    status: v.union(v.literal('reading'), v.literal('ready'), v.literal('needs_size'), v.literal('failed')),
    name: v.string(),
    shop: v.string(),
    type: textOrNull,
    price: numberOrNull,
    currency: textOrNull,
    priceIssue: v.optional(v.literal('set')),
    w: numberOrNull,
    d: numberOrNull,
    h: numberOrNull,
    color: v.string(),
    sizeFrom: v.union(v.literal('page'), v.literal('you'), v.null()),
    loose: v.optional(looseSize),
  })
    .index('by_houseId_and_url', ['houseId', 'url'])
    .index('by_url', ['url', 'status', 'sizeFrom']),

  // One question to Ask, and its checked answer. Kept for a day.
  asks: defineTable({
    houseId: v.id('houses'),
    roomId: v.string(),
    request: v.string(),
    selected: textOrNull,
    memory: v.optional(v.string()), // where Supermemory has this house's earlier requests, if there are any
    startedAt: v.number(),
    status: v.union(v.literal('thinking'), v.literal('ready'), v.literal('failed')),
    message: v.optional(v.string()),
    // Loose on purpose: answers saved before the shape was written down must not block a deploy. asks.finish checks each new one.
    answer: v.optional(v.any()),
  }).index('by_startedAt', ['startedAt']),

  // A house in someone's account (accounts.ts). `userId` is WorkOS's id for the person: no name and no email address is stored. `slug` is the edit
  // link they held when they kept it, so replacing the link ends the account's access.
  kept: defineTable({
    userId: v.string(),
    houseId: v.id('houses'),
    slug: v.string(),
  }).index('by_userId_and_houseId', ['userId', 'houseId']),

  // A chat with HouseOS on someone's phone, and the house it is about. `slug` is the link that was sent, so replacing the link ends the chat's access.
  chats: defineTable({
    spaceId: v.string(), // Photon's name for the chat
    slug: v.string(),
  }).index('by_spaceId', ['spaceId']),
});
