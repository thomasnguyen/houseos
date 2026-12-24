// The kinds of furniture we know: which sizes a real one can have, how to tell a kind from its name, and the plain colour we draw it in.
// Pure functions, tested in test/sizes.test.mjs.

type Range = [least: number, most: number]; // metres
type Side = 'w' | 'd' | 'h'; // side to side, front to back, floor to top

const RANGES = {
  sofa: { w: [1.1, 5], d: [0.6, 3.2], h: [0.4, 1.4] },
  armchair: { w: [0.45, 1.6], d: [0.45, 1.9], h: [0.45, 1.5] },
  chair: { w: [0.3, 0.95], d: [0.3, 1], h: [0.4, 1.6] },
  'coffee table': { w: [0.3, 2.2], d: [0.3, 1.6], h: [0.2, 0.7] },
  'dining table': { w: [0.55, 4], d: [0.55, 2.2], h: [0.6, 1.2] },
  nightstand: { w: [0.2, 1.1], d: [0.2, 0.8], h: [0.25, 1] },
  desk: { w: [0.6, 2.8], d: [0.35, 1.8], h: [0.6, 1.4] },
  shelf: { w: [0.2, 4], d: [0.1, 0.9], h: [0.3, 3] },
  sideboard: { w: [0.5, 3.2], d: [0.25, 0.8], h: [0.35, 1.6] },
  bed: { w: [0.7, 2.4], d: [1.2, 2.7], h: [0.15, 2.4] },
  lamp: { w: [0.05, 2], d: [0.05, 2], h: [0.1, 2.6] },
  rug: { w: [0.4, 6], d: [0.4, 6], h: [0.001, 0.1] },
  tv: { w: [0.4, 2.8], d: [0.01, 0.6], h: [0.25, 1.7] },
  plant: { w: [0.05, 2.5], d: [0.05, 2.5], h: [0.05, 3] },
} satisfies Record<string, Record<Side, Range>>;

export type Type = keyof typeof RANGES;
export const TYPES = Object.keys(RANGES) as Type[];
export const isType = (v: unknown): v is Type => typeof v === 'string' && TYPES.includes(v as Type);

export function plausible(type: Type, side: Side, metres: unknown): metres is number {
  const [least, most] = RANGES[type][side];
  return typeof metres === 'number' && metres >= least && metres <= most;
}

// ---------- a size somebody typed ----------
const CM = 0.01;
const INCH = 0.0254;

// What to say when a typed size can't be right. null: it can. Sizes arrive in metres, but people type centimetres or inches, so we say it back
// the way they typed it: numbers that come out plain in centimetres were typed so, and else those that come out plain in inches.
export function oddSize(type: Type, w: number, d: number, h: number): string | null {
  const sides = [
    { side: 'w', metres: w, word: 'wide' },
    { side: 'd', metres: d, word: 'deep' },
    { side: 'h', metres: h, word: 'high' },
  ] as const;
  const odd = sides.find(({ side, metres }) => !plausible(type, side, metres));
  if (!odd) return null;

  const article = /^[aeiou]/.test(type) ? 'an' : 'a';
  const thing = `${article} ${type === 'tv' ? 'TV' : type}`;
  const all = [w, d, h];
  const inCm = arePlain(all, CM, 0.1);
  const inInches = !inCm && (arePlain(all, INCH, 0.1) || arePlain(all, INCH, 0.125));
  if (!inCm && !inInches) {
    return `${odd.metres} m ${odd.word} doesn’t look right for ${thing}. Sizes are in metres.`;
  }

  const typed = inCm ? { unit: CM, name: 'cm' } : { unit: INCH, name: 'inches' };
  const other = inCm ? { unit: INCH, name: 'inches' } : { unit: CM, name: 'cm' };
  const n = Math.round((odd.metres / typed.unit) * 1000) / 1000;
  const problem = `${n} ${typed.name} ${odd.word} doesn’t look right for ${thing}.`;
  const meantOther = sides.every(({ side, metres }) =>
    plausible(type, side, (metres / typed.unit) * other.unit),
  );
  return meantOther ? `${problem} Did you mean ${n} ${other.name}?` : problem;
}

// Are these lengths whole steps of this unit, as when somebody typed them in it?
function arePlain(lengths: number[], unit: number, step: number) {
  return lengths.every((metres) => {
    const steps = metres / unit / step;
    return metres < 20 && Math.abs(steps - Math.round(steps)) * step * unit < 0.0001;
  });
}

// ---------- which kind it is ----------
// The first that matches, so "coffee table" comes before "table" and "sofa table" is no sofa
const NAMES: [RegExp, Type][] = [
  [/\b(coffee|cocktail) tables?\b/, 'coffee table'],
  [/\b(night ?stands?|bedside tables?|end tables?|side tables?)\b/, 'nightstand'],
  [/\b(dining|kitchen) tables?\b/, 'dining table'],
  [
    /\b(sideboards?|credenzas?|buffets?|dressers?|chests? of drawers|\d-drawer (chest|dresser))\b/,
    'sideboard',
  ],
  [/\b(media (consoles?|units?|cabinets?)|tv (stands?|units?|benches|bench|consoles?))\b/, 'sideboard'],
  [/\b(book ?cases?|book ?shel(f|ves)|shelving units?|shelf units?|wardrobes?)\b/, 'shelf'],
  [/\b(floor|table|desk|standing) lamps?\b/, 'lamp'],
  [/\bdesk chairs?|office chairs?|dining chairs?|side chairs?\b/, 'chair'],
  [/\b(sofas?|couch(es)?|love ?seats?|sectionals?|settees?)\b/, 'sofa'],
  [/\b(arm ?chairs?|accent chairs?|lounge chairs?|club chairs?|swivel chairs?|recliners?)\b/, 'armchair'],
  [/\b(area rugs?|rugs?)\b/, 'rug'],
  [/\b(desks?)\b/, 'desk'],
  [/\b(beds?|bed frames?)\b/, 'bed'],
  [/\b(chairs?)\b/, 'chair'],
  [/\b(lamps?)\b/, 'lamp'],
  [/\b(tvs?|televisions?)\b/, 'tv'],
  [/\b(potted plants?|plants?)\b/, 'plant'],
];
export function typeFrom(name: string): Type | null {
  const words = name.toLowerCase();
  const match = NAMES.find(([pattern]) => pattern.test(words));
  return match ? match[1] : null;
}

// ---------- the colour we draw it in: the nearest plain one, only for the picture ----------
const NO_COLOUR = '#b9aea4';
const COLOURS: [RegExp, string][] = [
  [/\b(charcoal|graphite|anthracite)\b/, '#45484d'],
  [/\b(black|ebony)\b/, '#2b2c2f'],
  [/\b(navy|indigo)\b/, '#2f3f5f'],
  [/\b(teal|petrol)\b/, '#2f6b6d'],
  [/\b(sage|olive)\b/, '#8a9574'],
  [/\b(green|emerald|forest)\b/, '#4f7257'],
  [/\b(rust|terracotta|orange)\b/, '#b0603a'],
  [/\b(burgundy|wine|plum)\b/, '#6f3346'],
  [/\b(pink|blush|rose)\b/, '#d3a3a0'],
  [/\b(red)\b/, '#a23b35'],
  [/\b(mustard|yellow|ochre|gold|brass)\b/, '#cf9d38'],
  [/\b(blue|denim)\b/, '#5f7ea3'],
  [/\b(walnut|espresso|chocolate)\b/, '#6b4a35'],
  [/\b(cognac|tan|camel|caramel|brown|leather)\b/, '#8f5f3c'],
  [/\b(oak|pine|birch|natural|wood)\b/, '#c79a68'],
  [/\b(beige|oat|sand|linen|cream|ivory|taupe)\b/, '#d8ccb8'],
  [/\b(white|snow)\b/, '#eeebe4'],
  [/\b(silver|light gr[ea]y)\b/, '#b9bcc0'],
  [/\b(gr[ea]y|slate)\b/, '#7f868c'],
];
export function colourFrom(words: string, otherwise = NO_COLOUR): string {
  const lower = words.toLowerCase();
  const match = COLOURS.find(([pattern]) => pattern.test(lower));
  return match ? match[1] : otherwise;
}
