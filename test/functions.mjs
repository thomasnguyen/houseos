// Every function a browser can call, and what a view-only link may do with it. A new one must be added here, or test/access.test.mjs fails.
//   look   a view-only link gets the same answer as the link that can edit
//   edit   changes the house, costs money, or belongs to the people editing it: a view-only link is refused
//   none   takes no house's link at all
// `args` makes a call that is right in every other way, so a refusal can only be about the link. tools/play-convex.mjs makes the same calls to a
// real Convex. `h` is { slug, visitor, house, room, piece, productId, askId }.
const door = ({ slug, visitor }) => ({ slug, visitor });

export const PUBLIC = {
  'houses.get': { use: 'look', args: ({ slug }) => ({ slug }) },
  'presence.beat': { use: 'look', args: (h) => ({ ...door(h), roomId: h.room.id, pieceId: h.piece.id }) },
  'presence.list': { use: 'look', args: ({ slug }) => ({ slug }) },
  'products.list': { use: 'look', args: ({ slug }) => ({ slug }) },

  'houses.viewLink': { use: 'edit', args: ({ slug }) => ({ slug }) },
  'houses.resetViewLink': { use: 'edit', args: ({ slug }) => ({ slug }) },
  'houses.prepareEditLink': { use: 'edit', args: ({ slug }) => ({ slug }) },
  'houses.cancelEditLink': { use: 'edit', args: ({ slug }) => ({ slug }) },
  'houses.finishEditLink': { use: 'edit', args: ({ slug }) => ({ slug }) },
  'rooms.save': {
    use: 'edit',
    args: ({ room, version, ...h }) => ({
      ...door(h),
      roomId: room.id,
      items: room.items,
      fittings: room.fittings,
      wall: '#123456',
      baseVersion: version,
    }),
  },
  'products.read': { use: 'edit', args: (h) => ({ ...door(h), url: 'https://www.shop.example.com/sofa' }) },
  'products.get': { use: 'edit', args: ({ slug, productId }) => ({ slug, productId }) },
  'products.fit': {
    use: 'edit',
    args: ({ slug, productId, room, piece }) => ({ slug, productId, roomId: room.id, pieceId: piece.id }),
  },
  'products.setSize': {
    use: 'edit',
    args: ({ productId, ...h }) => ({ ...door(h), productId, type: 'sofa', w: 1.9, d: 0.9, h: 0.8 }),
  },
  'asks.start': {
    use: 'edit',
    args: ({ room, ...h }) => ({ ...door(h), roomId: room.id, request: 'Make it cosier' }),
  },
  'asks.get': { use: 'edit', args: ({ slug, askId }) => ({ slug, askId }) },
  'voice.token': { use: 'edit', args: door },

  'houses.create': { use: 'none', args: ({ visitor, house }) => ({ visitor, house }) },
  'status.get': { use: 'none', args: () => ({}) },
};

// The web addresses the server answers by itself. None of them takes a house's link.
export const ROUTES = ['GET /health', 'POST /photon/webhook'];

// Three of the refusals come in another shape, because the page shows them where an answer would stand
export const LOOK_ONLY = 'This link is only for looking. Ask for the link that can edit.';
export const isRefused = (answer) =>
  !!answer &&
  [answer.message, answer.reason].includes(LOOK_ONLY) &&
  (answer.ok === false ? answer.kind === 'look' : answer.status === 'failed' || answer.fits === false);
