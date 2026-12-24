// The shapes that are stored: a room's openings, pieces and fittings, and what is known of a linked product. Lengths are metres.
import { v } from 'convex/values';

const n = v.number(), s = v.string(), maybe = v.optional;
export const opening = v.object({ id: s, type: s, edge: n, start: n, width: n, y: n, h: n }); // a door, window or gap in wall `edge`

const piece = { id: s, type: s, name: s, x: n, z: n, rot: n, w: n, d: n, h: n, color: s, price: n, locked: v.boolean(), sku: maybe(s), replaces: maybe(s) };
export const item = v.object({ ...piece, mine: maybe(v.object({ item: v.object(piece), at: v.union(s, v.null()) })) }); // mine: your own piece that a new one took the place of

export const fitting = v.object({ id: s, kind: s, name: s, x: n, z: n, rot: n, w: n, d: n, h: n, power: n, lift: maybe(n), light: maybe(s), added: maybe(v.boolean()) }); // a light or screen that belongs to the house

const orNot = (x: typeof n) => v.union(x, v.null());
export const product = { name: s, shop: s, type: v.union(s, v.null()), price: orNot(n), currency: v.union(s, v.null()), w: orNot(n), d: orNot(n), h: orNot(n), color: s, sizeFrom: v.union(v.literal('page'), v.literal('you'), v.null()) };
