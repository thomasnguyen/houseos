// Everything a browser sends goes through here first. core.js rebuilds each house, room and piece field by field, so nothing unknown is stored,
// and no text or list can be longer than it should be.
import type { Infer } from 'convex/values';
import { CATALOG, Core, type CatalogPiece, type Fitting, type House, type Piece, type Room } from '../core';
import type { sentFitting, sentHouse, sentPiece } from './shapes.ts';

export const MOST_PIECES = 80; // in one room; core.js keeps no more either
const MOST_FITTINGS = 40;
const MOST_OPENINGS = 200;
const LONGEST_ID = 80;

type SentPiece = Infer<typeof sentPiece>;
type SentFitting = Infer<typeof sentFitting>;
type SentHouse = Infer<typeof sentHouse>;

// A whole new house. Throws an Error with words for the person when it can't be used. It has no links yet, so only the catalog's skus count.
export function cleanHouse(sent: SentHouse): House {
  const sentRooms = sent.floors.flatMap((f) => f.rooms);
  checkCounts(sentRooms);
  if ([...sentRooms, ...sent.floors].some((r) => (r.id ?? '').length > LONGEST_ID)) {
    throw new Error('This house couldn’t be read.');
  }

  const house = Core.normaliseHouse(sent);
  if (house.left) throw new Error(`${house.left[0]} has no usable walls.`);
  const rooms = Core.roomsOf(house);
  checkExtent(rooms);

  const sentById = new Map(sentRooms.map((r) => [String(r.id), r]));
  for (const room of rooms) {
    const original = sentById.get(room.id);
    room.source = shortId(room.source);
    room.openings = room.openings.map((o) => ({ ...o, id: shortId(o.id), edge: Number(o.edge) }));
    const items = original ? cleanItems(room, original.items ?? []) : room.items;
    room.items = items.map(withCatalogFacts);
    room.fittings = cleanFittings(original?.fittings ?? []);
  }
  return house;
}

function checkCounts(rooms: SentHouse['floors'][number]['rooms']) {
  if (!rooms.length) throw new Error('This house has no rooms.');
  const most = Core.SCAN_MOST;
  const pieces = rooms.reduce((n, r) => n + (r.items?.length ?? 0), 0);
  const crowded = rooms.some(
    (r) => (r.openings?.length ?? 0) > MOST_OPENINGS || (r.poly?.length ?? 0) > most.corners,
  );
  if (rooms.length > most.rooms || pieces > most.pieces || crowded) {
    throw new Error('This house is too big to share.');
  }
}

// core.js looks for a way through a room on a grid of 10 cm, so a room kilometres wide would use up the server's memory at every save
function checkExtent(rooms: Room[]) {
  const { x0, x1, z0, z1 } = Core.bounds(rooms);
  const across = Core.SCAN_MOST.across;
  if (!(x1 - x0 <= across && z1 - z0 <= across)) throw new Error('This house is too big to share.');
}

// Pieces as core.js would load them. It drops `mine` (your own piece, kept while a new one stands in its place), so that is cleaned the same way.
export function cleanItems(room: Room, sent: SentPiece[]): Piece[] {
  const load = (items: SentPiece[]) => Core.normalise({ ...room, items: items.map(withShortIds) }).items;
  return load(sent).map((piece, k) => {
    const mine = sent[k].mine;
    if (!mine) return piece;
    const [item] = load([mine.item]);
    return { ...piece, mine: { item, at: mine.at?.slice(0, LONGEST_ID) ?? null } };
  });
}

// The names pieces are known by are cut before core.js looks, which then makes sure no two are the same
function withShortIds(piece: SentPiece): SentPiece {
  const short = { ...piece };
  for (const key of ['id', 'sku', 'replaces'] as const) {
    if (short[key]) short[key] = shortId(short[key]);
  }
  return short;
}

export function cleanFittings(sent: SentFitting[]): Fitting[] {
  return sent.slice(0, MOST_FITTINGS).map((f) => ({
    id: shortId(f.id),
    kind: shortId(f.kind),
    name: (f.name ?? 'Light').slice(0, 60),
    x: within(f.x, -1000, 1000, 0),
    z: within(f.z, -1000, 1000, 0),
    rot: within(f.rot, -100, 100, 0),
    w: within(f.w, 0.01, 6, 0.3),
    d: within(f.d, 0.01, 6, 0.3),
    h: within(f.h, 0.01, 6, 0.3),
    power: within(f.power, 0, 5, 1),
    ...(f.lift === undefined ? {} : { lift: within(f.lift, 0, 6, 0) }),
    ...(isColour(f.light) ? { light: f.light } : {}),
    ...(f.added ? { added: true } : {}),
  }));
}

// A piece with a sku is what our own records say it is, whatever the browser sent
export function asKnown(piece: Piece, known: CatalogPiece): Piece {
  return {
    ...piece,
    type: known.type,
    name: known.name.slice(0, 60),
    w: known.w,
    d: known.d,
    h: Math.max(0.01, known.h),
    price: known.price,
  };
}

function withCatalogFacts(piece: Piece): Piece {
  const { mine, ...rest } = piece;
  const checked = inCatalog(rest);
  return mine ? { ...checked, mine: { ...mine, item: inCatalog(mine.item) } } : checked;
}

// Any piece that isn't in the catalog is the person's own and has no price
function inCatalog(piece: Piece): Piece {
  const known = CATALOG.find((c) => c.sku === piece.sku);
  if (known) return asKnown(piece, known);
  const { sku, ...own } = piece;
  return { ...own, price: 0 };
}

const shortId = (id: unknown) => String(id).slice(0, LONGEST_ID);
export const isColour = (v: unknown): v is string => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v);

function within(value: number | undefined, least: number, most: number, otherwise: number) {
  if (value === undefined || !isFinite(value)) return otherwise;
  return Math.min(most, Math.max(least, value));
}
