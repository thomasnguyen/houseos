// Everything a browser sends goes through here first. core.js rebuilds each house, room and piece field by field, so nothing unknown is stored,
// and no text or list can be longer than it should be.
import { CATALOG, Core, type CatalogPiece, type Fitting, type House, type Piece, type Room } from '../core';

export const MOST_PIECES = 80, MOST_FITTINGS = 40; // in one room; core.js keeps no more than 80 pieces
type Loose = Record<string, unknown>;
const list = (v: unknown) => (Array.isArray(v) ? v.filter((i): i is Loose => !!i && typeof i === 'object') : []);
const num = (v: unknown, least: number, most: number, other: number) => (typeof v === 'number' && isFinite(v) ? Math.min(most, Math.max(least, v)) : other);
const hex = (v: unknown): v is string => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v);
const id = (v: unknown) => String(v).slice(0, 80);
const LINKS = ['id', 'sku', 'replaces']; // the names pieces are known by. Cut before core.js looks, which makes sure no two are the same
const short = (i: Loose): Loose => ({ ...i, ...Object.fromEntries(LINKS.flatMap((k) => (i[k] ? [[k, id(i[k])]] : []))) });

// Pieces as core.js would load them. It drops `mine` (your own piece, kept while a new one stands in its place), so that is cleaned the same way here.
export function cleanItems(shell: Room, raw: unknown): Piece[] {
  const given = list(raw).map(short), read = (items: unknown[]) => Core.normalise({ ...shell, items }).items;
  return read(given).map((i, k) => {
    const mine = given[k]?.mine as Loose | undefined, own = mine && read(list([mine.item]).map(short))[0];
    return { ...i, ...(own ? { mine: { item: own, at: typeof mine!.at === 'string' ? mine!.at.slice(0, 80) : null } } : {}) };
  });
}
export function cleanFittings(raw: unknown): Fitting[] {
  return list(raw).slice(0, MOST_FITTINGS).map((f) => ({
    id: id(f.id), kind: id(f.kind), name: String(f.name ?? 'Light').slice(0, 60), x: num(f.x, -1e3, 1e3, 0), z: num(f.z, -1e3, 1e3, 0), rot: num(f.rot, -100, 100, 0),
    w: num(f.w, 0.01, 6, 0.3), d: num(f.d, 0.01, 6, 0.3), h: num(f.h, 0.01, 6, 0.3), power: num(f.power, 0, 5, 1),
    ...(f.lift === undefined ? {} : { lift: num(f.lift, 0, 6, 0) }), ...(hex(f.light) ? { light: f.light } : {}), ...(f.added ? { added: true } : {}),
  }));
}

// A piece with a sku is what our own records say it is, whatever the browser sent; any other piece is the person's own and has no price.
export const asKnown = (i: Piece, known: CatalogPiece): Piece => ({ ...i, type: known.type, name: known.name.slice(0, 60), w: known.w, d: known.d, h: Math.max(0.01, known.h), price: known.price });
const inCatalog = (i: Piece): Piece => { const known = CATALOG.find((c) => c.sku === i.sku), { sku, ...own } = i; return known ? asKnown(i, known) : { ...own, price: 0 }; };

// A whole new house. Throws an Error with words for the person when it can't be used. It has no links yet, so only the catalog's skus count.
export function cleanHouse(raw: unknown): House {
  const floors = list((raw as Loose | null)?.floors), rooms = floors.flatMap((f) => list(f.rooms)), most = Core.SCAN_MOST;
  if (!rooms.length) throw new Error('This house has no rooms.');
  if (rooms.length > most.rooms || rooms.some((r) => list(r.openings).length > 200 || (Array.isArray(r.poly) && r.poly.length > most.corners)) || rooms.reduce((n, r) => n + list(r.items).length, 0) > most.pieces) throw new Error('This house is too big to share.');
  if ([...rooms, ...floors].some((r) => String(r.id ?? '').length > 80)) throw new Error('This house couldn’t be read.');
  const given = new Map(rooms.map((r) => [String(r.id), r])), house = Core.normaliseHouse(raw);
  if (house.left) throw new Error(`${house.left[0]} has no usable walls.`);
  for (const r of Core.roomsOf(house)) {
    const was = given.get(r.id); r.source = id(r.source); r.openings = r.openings.map((o) => ({ ...o, id: id(o.id), edge: Number(o.edge) }));
    r.items = (was ? cleanItems(r, was.items) : r.items).map((i) => ({ ...inCatalog(i), ...(i.mine ? { mine: { ...i.mine, item: inCatalog(i.mine.item) } } : {}) })); r.fittings = cleanFittings(was?.fittings);
  }
  return house;
}
