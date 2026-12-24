// The bridge to web/core.js, the same file the browser runs: it alone decides what fits. Also cleans every house and room that comes in
// (core.js rebuilds each one field by field, so nothing unknown is stored), and puts a house back together from its rooms.
import type { Doc } from './_generated/dataModel';
import CoreJs from '../web/core.js';
import sampleCatalog from '../web/catalog.json';

export type Piece = Doc<'rooms'>['items'][number];
export type Fitting = Doc<'rooms'>['fittings'][number];
export type Room = { id: string; name: string; source: string; height: number; poly: number[][]; openings: Doc<'rooms'>['openings']; wall: string; floor: string; items: Piece[]; fittings: Fitting[] };
export type House = { version: number; name: string; floors: { id: string; name: string; rooms: Room[] }[] };
type Issue = { id: string; kind: string; text: string; other?: string };
export type CatalogPiece = { sku: string; name: string; type: string; price: number; w: number; d: number; h: number; color: string; tags: string[] };
type Core = {
  normalise(r: unknown): Room; normaliseHouse(h: unknown): House & { left?: string[] };
  check(room: Room, o: { baseline: Room }): Issue[]; newIssues(room: Room, it: Piece, others: Piece[], was?: Piece): Issue[];
  inSpot(room: Room, id: string, it: Piece): Piece | null; swapPiece(room: Room, id: string, it: Piece): { room: Room; why: Issue | null };
  reason(rooms: Room[], room: Room, s: Issue, i: Piece): string; asItem(p: CatalogPiece, at?: Partial<Piece>): Piece;
  roomsOf(h: House): Room[]; loadCatalog(list: unknown): CatalogPiece[]; limitIn(request: string): number | null; SCAN_MOST: { rooms: number; pieces: number; corners: number };
};
export const Core = CoreJs as unknown as Core;
export const CATALOG = Core.loadCatalog(sampleCatalog);
export const MOST_PIECES = 80, MOST_FITTINGS = 40; // in one room; core.js keeps no more than 80 pieces

type Loose = Record<string, unknown>;
const list = (v: unknown) => (Array.isArray(v) ? v.filter((i): i is Loose => !!i && typeof i === 'object') : []);
const num = (v: unknown, least: number, most: number, other: number) => (typeof v === 'number' && isFinite(v) ? Math.min(most, Math.max(least, v)) : other);
const hex = (v: unknown): v is string => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v);
const id = (v: unknown) => String(v).slice(0, 80);

// Pieces as core.js would load them. It drops `mine` (your own piece, kept while a new one stands in its place), so that is cleaned the same way here.
export function cleanItems(shell: Room, raw: unknown): Piece[] {
  const given = list(raw), read = (items: unknown[]) => Core.normalise({ ...shell, items }).items;
  return read(given).map((i, k) => {
    const mine = given[k]?.mine as Loose | undefined, own = mine && read(list([mine.item]))[0];
    return { ...i, id: id(i.id), ...(own ? { mine: { item: own, at: typeof mine!.at === 'string' ? mine!.at.slice(0, 80) : null } } : {}) };
  });
}
export function cleanFittings(raw: unknown): Fitting[] {
  return list(raw).slice(0, MOST_FITTINGS).map((f) => ({
    id: id(f.id), kind: id(f.kind), name: String(f.name ?? 'Light').slice(0, 60), x: num(f.x, -1e3, 1e3, 0), z: num(f.z, -1e3, 1e3, 0), rot: num(f.rot, -100, 100, 0),
    w: num(f.w, 0.01, 6, 0.3), d: num(f.d, 0.01, 6, 0.3), h: num(f.h, 0.01, 6, 0.3), power: num(f.power, 0, 5, 1),
    ...(f.lift === undefined ? {} : { lift: num(f.lift, 0, 6, 0) }), ...(hex(f.light) ? { light: f.light } : {}), ...(f.added ? { added: true } : {}),
  }));
}
export function cleanHouse(raw: unknown): House {
  const given = new Map(list((raw as Loose | null)?.floors).flatMap((f) => list(f.rooms)).map((r) => [String(r.id), r])), house = Core.normaliseHouse(raw);
  if (house.left) throw new Error(`${house.left[0]} has no usable walls.`);
  for (const r of Core.roomsOf(house)) { const was = given.get(r.id); r.items = was ? cleanItems(r, was.items) : r.items; r.fittings = cleanFittings(was?.fittings); }
  return house;
}

export const toRoom = (r: Doc<'rooms'>): Room => ({ id: r.roomId, name: r.name, source: r.source, height: r.height, poly: r.poly, openings: r.openings, wall: r.wall, floor: r.ground, items: r.items, fittings: r.fittings });
export function toHouse(house: Doc<'houses'>, rooms: Doc<'rooms'>[]): House {
  const sorted = [...rooms].sort((a, b) => a.order - b.order);
  return { version: 2, name: house.name, floors: house.floors.map((f, k) => ({ ...f, rooms: sorted.filter((r) => r.floor === k).map(toRoom) })) };
}
