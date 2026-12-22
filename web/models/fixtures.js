// Which model stands in for a scanned item that isn't a product. One place for the app, the sheet and the tests.
//   const shapes = await loadShapes()                    // { fixtures: [...], borrowed: [...] } from fixtures.json
//   shapes.fixtures.find(f => f.kind === 'stove').model  // by kind: fridge, stove, oven, dishwasher, kitchen-sink, counter, washer,
//                                                        // toilet, bathtub, vanity, vanity-wide, basin, fireplace, stairs, stairs-top
//   shapeFor(item, catalog, shapes)                      // { model, w, d, h, turn (radians), tint } or null
// Scale a model by item size / the w, d, h given here. h is what a scanner measures (worktop, rim), so taps and kettles stand above it.
export const loadShapes = async () => (await fetch(new URL('./fixtures.json', import.meta.url))).json();

export function fixtureKind(i) {
  const n = String(i.name || '').toLowerCase(), has = r => r.test(n), long = Math.max(i.w, i.d);
  if (has(/shower/)) return null;
  if (has(/stair/)) return i.h < 1.3 ? 'stairs-top' : 'stairs';
  if (has(/dish/)) return 'dishwasher';
  if (has(/wash.?stand|vanity/)) return long > 1.05 ? 'vanity-wide' : 'vanity';
  if (has(/wash|dryer|laundry/)) return 'washer';
  if (has(/fridge|refrig|freezer/)) return 'fridge';
  if (has(/stove|cooker|hob|range|cooktop/)) return 'stove';
  if (has(/oven/)) return i.h > .8 ? 'stove' : 'oven';
  if (has(/toilet|wc/)) return 'toilet';
  if (has(/bath|tub/)) return 'bathtub';
  if (has(/fire ?place/)) return 'fireplace';
  // Worktop height and depth tell a kitchen or utility sink from a bathroom one.
  if (has(/sink|basin/)) return has(/kitchen/) || (i.h > .865 && i.d > .53) ? 'kitchen-sink' : long < .7 ? 'basin' : long > 1.05 ? 'vanity-wide' : 'vanity';
  if (has(/counter|cabinet|cupboard|worktop|island|unit/) && i.h < 1.3) return 'counter';
  return null;
}

// A borrowed shape may be stretched by about a third at most; past that it stops looking like furniture.
export const STRETCH = Math.log(1.35);
const TINT = new Set(['sofa', 'armchair', 'chair', 'coffee table', 'dining table', 'nightstand', 'desk', 'shelf', 'sideboard', 'bed']);
const LOOSE = { tv: [1, 0, 1], rug: [1, 1, 0], bed: [1, 1, .5] }; // a scan can't tell how deep a TV is or how thick a rug, and may miss a headboard
export function shapeFor(i, catalog, shapes) {
  if (i.type === 'fixture') {
    const kind = fixtureKind(i), f = kind && shapes.fixtures.find(f => f.kind === kind);
    // A scanned box doesn't say which end of the stairs is up. Our guess: they climb towards the box's front, or its right when it lies sideways.
    const turn = f && f.kind.startsWith('stairs') ? (i.w > i.d ? -Math.PI / 2 : Math.PI) : 0;
    return f ? { ...f, turn, tint: null } : null;
  }
  const use = LOOSE[i.type] || [1, 1, 1]; let best = null;
  [...catalog, ...shapes.borrowed].forEach(c => {
    if (!c.model || !(c.type === i.type || (i.type === 'dining table' && c.type === 'desk'))) return; // a scan calls every desk a table
    const r = [i.w / c.w, i.d / c.d, i.h / c.h].map((v, k) => use[k] * Math.abs(Math.log(v))), s = r[0] + r[1] + r[2] / 2 + (c.type === i.type ? 0 : .1);
    if (Math.max(...r) < STRETCH && (!best || s < best.s)) best = { s, c };
  });
  return best && { ...best.c, turn: 0, tint: TINT.has(i.type) ? i.color : null };
}
