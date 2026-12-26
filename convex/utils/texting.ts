// What a text message to HouseOS means, and the words that go back. Whether a piece fits is worked out by web/core.js, the same as in the page.
import { Core, type CatalogPiece, type House, type Room } from './core';
import { cleanUrl } from './address.ts';

export const WELCOME =
  'Got it, this chat knows your house now. Send me a shop’s link to a sofa, a table or a bed and I’ll tell you if it fits. Send “forget” to undo this.';
export const HELP =
  'I tell you if furniture fits your home. First send me your house’s link: open your house in HouseOS, press Share this house, and copy the link that can edit. Then send any shop’s link.';

type Meaning =
  { kind: 'house'; slug: string } | { kind: 'shop'; url: string } | { kind: 'forget' } | { kind: 'other' };

const START = /^\/start(?:@\w+)?\s+([\w-]{8,64})$/; // Telegram sends this when someone opens the bot by our button
const HOUSE = /[?&]house=([\w-]{8,64})/;

// The bot's name as it stands in its t.me link, or null when none is set
export const telegramBot = (name = '') => (/^\w{5,32}$/.test(name) ? name : null);

// `message` is Photon's. Anything but a text is "other".
export function understand(message: unknown): Meaning {
  const content = (message as { content?: { type?: unknown; text?: unknown } } | null)?.content;
  if (content?.type !== 'text' || typeof content.text !== 'string') return { kind: 'other' };
  const text = content.text.trim();
  if (/^(forget|stop)\W*$/i.test(text)) return { kind: 'forget' };
  const slug = (START.exec(text) ?? HOUSE.exec(text))?.[1];
  if (slug) return { kind: 'house', slug };
  const link = /https:\/\/\S+/i.exec(text)?.[0].replace(/[)\]>.,!?'"”’]+$/, '');
  const shop = link && cleanUrl(link);
  return shop ? { kind: 'shop', url: shop.url } : { kind: 'other' };
}

// Does this piece fit the home, and can it be carried in?
export function verdict(floors: House['floors'], product: CatalogPiece): string {
  const piece = Core.asItem(product, { id: 'new' });
  const size = [piece.w, piece.d, piece.h].map((m) => Math.round(m * 100)).join(' × ');
  const what = `${product.name} (${size} cm)`;
  const kind = product.type === 'tv' ? 'TV' : product.type;

  const [best] = Core.whereFits(
    floors.flatMap((f) => f.rooms),
    piece,
  );
  if (!best) return `${what}: there is no ${kind} in your home to swap it for, so try it in a room yourself.`;
  const { room, old, v: tried } = best;
  const where = `the ${Core.inWords(room.name)}`;
  const mine = `your ${Core.inWords(old.name)}`;
  if (!tried) return `${what}: ${mine} in ${where} is locked, so I didn’t try to swap it.`;

  const rooms = floors.find((f) => f.rooms.includes(room))?.rooms ?? [];
  const stuck = (Core.wayIn(rooms, room, piece)?.spare ?? 0) < 0;
  if (tried.fits) {
    const answer = stuck ? 'It fits the room, but not the way in.' : 'It fits.';
    return `${answer} ${what} can take the place of ${mine} in ${where}. ${carriedIn(rooms, room, piece)}`;
  }
  const why = tried.why ? ` ${Core.reason(rooms, room, tried.why, tried.at)}` : '';
  if (best.spot) {
    return `Not where ${mine} is, but ${what} fits in another spot in ${where}.${why} ${carriedIn(rooms, room, piece)}`;
  }
  return `It doesn’t fit. I tried ${what} in place of ${mine} in ${where}.${why}`;
}

function carriedIn(rooms: Room[], room: Room, piece: Parameters<typeof Core.wayIn>[2]): string {
  const way = Core.wayIn(rooms, room, piece);
  if (!way) return 'I didn’t check the doors: I can’t tell how it is packed or how you would get in.';
  const cm = Math.round(Math.abs(way.spare) * 100);
  const door = way.to
    ? `the doorway between the ${Core.inWords(way.room.name)} and the ${Core.inWords(way.to.name)}`
    : `the door into the ${Core.inWords(way.room.name)}`;
  if (way.spare < 0) return `It won’t go through ${door}: carried straight, it is ${cm} cm too big.`;
  const partly = way.partial ? ' I couldn’t check the rest of the way in.' : '';
  return `It goes through ${door}, the tightest I know of, with ${cm} cm to spare if carried straight.${partly}`;
}
