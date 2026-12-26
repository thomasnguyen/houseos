// What fits, decided on the server. This is a bridge to web/core.js, the very file the browser runs: neither side has rules of its own, so a
// changed browser, a language model and a shop's page all get the same answer. rooms.ts asks it before every save, products.ts for every link.
import type { Doc } from '../_generated/dataModel';
import CoreJs from '../../web/core.js';
import sampleCatalog from '../../web/catalog.json';

export type Piece = Doc<'rooms'>['items'][number];
export type Fitting = Doc<'rooms'>['fittings'][number];
export type Room = {
  id: string;
  name: string;
  source: string;
  height: number;
  ceiling?: number | null;
  poly: number[][];
  openings: Doc<'rooms'>['openings'];
  wall: string;
  floor: string;
  items: Piece[];
  fittings: Fitting[];
};
export type House = {
  version: number;
  name: string;
  floors: { id: string; name: string; rooms: Room[] }[];
};
export type CatalogPiece = {
  sku: string;
  name: string;
  type: string;
  price: number;
  w: number;
  d: number;
  h: number;
  color: string;
  tags: string[];
};
type Issue = { id: string; kind: string; text: string; other?: string };

// One room a piece was tried in, the best first. `v` is null when what stands there is locked; `spot` is another free place in the same room
type Tried = {
  room: Room;
  old: Piece;
  v: { fits: boolean; at: Piece; why: Issue | null } | null;
  spot: unknown;
};
// The tightest door on the easiest way in. `spare`: metres left there, below 0 when the piece is too big. `to`: null for outside
type WayIn = { spare: number; room: Room; to: Room | null; partial: boolean };

// The functions of core.js that the server uses
type CoreFunctions = {
  normalise(room: unknown): Room;
  normaliseHouse(house: unknown): House & { left?: string[] };
  roomsOf(house: House): Room[];
  bounds(rooms: Room[]): { x0: number; x1: number; z0: number; z1: number };
  check(room: Room, options: { baseline: Room }): Issue[];
  tryHere(room: Room, id: string, piece: Piece): { fits: boolean; at: Piece; why: Issue | null };
  reason(rooms: Room[], room: Room, issue: Issue, piece: Piece): string;
  whereFits(rooms: Room[], piece: Piece): Tried[];
  wayIn(rooms: Room[], room: Room, piece: Piece): WayIn | null;
  inWords(name: string): string;
  asItem(product: CatalogPiece, at?: Partial<Piece>): Piece;
  loadCatalog(list: unknown): CatalogPiece[];
  limitIn(request: string): number | null;
  foreignBudget(request: string): boolean;
  SCAN_MOST: { rooms: number; pieces: number; corners: number; across: number };
};
export const Core = CoreJs as unknown as CoreFunctions;
export const CATALOG = Core.loadCatalog(sampleCatalog);

export function toRoom(row: Doc<'rooms'>): Room {
  const { roomId, ground, name, source, height, ceiling, poly, openings, wall, items, fittings } = row;
  return {
    id: roomId,
    name,
    source,
    height,
    ceiling: ceiling ?? null,
    poly,
    openings,
    wall,
    floor: ground,
    items,
    fittings,
  };
}

export function toHouse(house: Doc<'houses'>, rows: Doc<'rooms'>[]): House {
  const sorted = [...rows].sort((a, b) => a.order - b.order);
  const floors = house.floors.map((floor, k) => ({
    ...floor,
    rooms: sorted.filter((row) => row.floor === k).map(toRoom),
  }));
  return { version: 2, name: house.name, floors };
}

// May the room change from `was` to `next`? null: yes. Otherwise the reason, for the person. Undo may bring back a scan whose pieces
// overlapped from the start, so a layout that is fine next to the room as it was `first` saved is fine too.
export function refusal(next: Room, was: Room, first: Piece[]): string | null {
  if (builtIn(next.items) !== builtIn(was.items)) return 'What is built in stays where it is.';
  const [issue] = Core.check(next, { baseline: was });
  if (!issue) return null;
  const asFirstSaved = Core.check(next, { baseline: { ...was, items: first } });
  return asFirstSaved.length ? `${issue.text}.` : null;
}

// Where every built-in piece stands, as text to compare
function builtIn(items: Piece[]) {
  const places = items.filter((i) => i.type === 'fixture').map((i) => [i.id, i.x, i.z, i.rot, i.w, i.d, i.h]);
  return JSON.stringify(places.sort());
}

// Would this product fit where that piece stands now? `reason` is a sentence for the person: "That blocks the door to the kitchen."
export function fitInPlaceOf(
  rooms: Room[],
  roomId: string,
  pieceId: string,
  product: CatalogPiece,
): { fits: boolean; reason: string | null } {
  const room = rooms.find((r) => r.id === roomId);
  const old = room?.items.find((i) => i.id === pieceId);
  if (!room || !old || old.type === 'fixture') {
    return { fits: false, reason: 'Pick a piece for it to replace.' };
  }
  const { fits, at, why } = Core.tryHere(room, old.id, Core.asItem(product, { id: 'new' }));
  return { fits, reason: fits || !why ? null : Core.reason(rooms, room, why, at) };
}
