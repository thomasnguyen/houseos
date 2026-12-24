// What fits, decided on the server. This is a bridge to web/core.js, the very file the browser runs: neither side has rules of its own, so a
// changed browser, a language model and a shop's page all get the same answer. rooms.ts asks it before every save, products.ts for every link.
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
  check(room: Room, o: { baseline: Room }): Issue[]; tryHere(room: Room, id: string, it: Piece): { fits: boolean; at: Piece; why: Issue | null };
  reason(rooms: Room[], room: Room, s: Issue, i: Piece): string; asItem(p: CatalogPiece, at?: Partial<Piece>): Piece;
  roomsOf(h: House): Room[]; loadCatalog(list: unknown): CatalogPiece[]; limitIn(request: string): number | null; SCAN_MOST: { rooms: number; pieces: number; corners: number };
};
export const Core = CoreJs as unknown as Core;
export const CATALOG = Core.loadCatalog(sampleCatalog);

export const toRoom = (r: Doc<'rooms'>): Room => ({ id: r.roomId, name: r.name, source: r.source, height: r.height, poly: r.poly, openings: r.openings, wall: r.wall, floor: r.ground, items: r.items, fittings: r.fittings });
export function toHouse(house: Doc<'houses'>, rooms: Doc<'rooms'>[]): House {
  const sorted = [...rooms].sort((a, b) => a.order - b.order);
  return { version: 2, name: house.name, floors: house.floors.map((f, k) => ({ ...f, rooms: sorted.filter((r) => r.floor === k).map(toRoom) })) };
}

// May the room change from `was` to `next`? null: yes. Undo may bring back a scan whose pieces overlapped from the start, so a layout that is
// fine next to the room as it was `first` saved is fine too.
export function refusal(next: Room, was: Room, first: Piece[]): string | null {
  const built = (l: Piece[]) => JSON.stringify(l.filter((i) => i.type === 'fixture').map((i) => [i.id, i.x, i.z, i.rot, i.w, i.d, i.h]).sort());
  if (built(next.items) !== built(was.items)) return 'What is built in stays where it is.';
  const issue = Core.check(next, { baseline: was })[0];
  return issue && Core.check(next, { baseline: { ...was, items: first } }).length ? `${issue.text}.` : null;
}

// Would this product fit where that piece stands now? `reason` is a sentence for the person: "That blocks the door to the kitchen."
export function fitInPlaceOf(rooms: Room[], roomId: string, pieceId: string, product: CatalogPiece): { fits: boolean; reason: string | null } {
  const room = rooms.find((r) => r.id === roomId), old = room?.items.find((i) => i.id === pieceId);
  if (!room || !old || old.type === 'fixture') return { fits: false, reason: 'Pick a piece for it to replace.' };
  const { fits, at, why } = Core.tryHere(room, old.id, Core.asItem(product, { id: 'new' }));
  return { fits, reason: fits || !why ? null : Core.reason(rooms, room, why, at) };
}
