// The size and price reader for linked furniture (convex/sizes.ts), on the ways real shops write them. Lines are made up in the shops' formats.
import assert from 'node:assert';
import { readSize, readPrice, typeFrom, colourFrom, plausible } from '../convex/sizes.ts';

const SOFA = [2.13, 0.97, 0.84], EU = [2.28, 0.95, 0.83], near = (a, b) => (b == null ? a === null : a !== null && Math.abs(a - b) < 0.006);
const size = (text, want, type = 'sofa') => { const s = readSize([].concat(text), type); assert(near(s.w, want[0]) && near(s.d, want[1]) && near(s.h, want[2]), `${JSON.stringify(text)} gave ${JSON.stringify(s)}, not ${want}`); };

// labels after, before, in a table, in a list
for (const t of ['Overall: 84"W x 38"D x 33"H', '84”w × 38”d × 33”h', "33'' H X 84'' W X 38'' D", '84 in. W x 38 in. D x 33 in. H', '84 W x 38 D x 33 H in', 'H x W x D: 33 x 84 x 38 in', '84 x 38 x 33 in (W x D x H)',
  '84"W (213 cm) x 38"D (97 cm) x 33"H (84 cm)', '| Width | 84" |\n| Depth | 38" |\n| Height | 33" |', 'Width: 84 inches\nDepth: 38 inches\nHeight: 33 inches\nWeight: 120 lbs', 'Dimensions in inches: 84w x 38d x 33h', 'Height 33", 84" W, 38" D', `7' W x 3'2" D x 2'9" H`]) size(t, SOFA);
for (const t of ['W 228 x D 95 x H 83 cm', 'W228 D95 H83 cm', 'HxWxD 83x228x95 cm', '228cm (W) x 95cm (D) x 83cm (H)', 'Width: 228 cm, Depth: 95 cm, Height: 83 cm', 'Width: 2280mm Depth: 950mm Height: 830mm', '2.280 mm W, 950 mm D, 830 mm H', 'Width 2,28 m; Depth 0,95 m; Height 0,83 m',
  'Total width 228 cm / 89.8 in, total depth 95 cm / 37.4 in, total height 83 cm / 32.7 in']) size(t, EU);
size(['Width: 89 3/4 "', 'Depth: 37 3/8 "', 'Height: 32 5/8 "'], [2.28, 0.949, 0.829]); size(['Dimensions (cm)', 'Width: 228', 'Depth: 95', 'Height: 83'], EU);
size('Width: 89¾" Depth: 37-3/8" Height including back cushions: 83 cm', [2.28, 0.949, 0.83]); size(`7'-2" W x 38" D x 33" H`, [2.184, 0.965, 0.838]);

// length: front to back on a bed, side to side on everything else. Round pieces are as deep as they are wide
size('Length: 200 cm, Width: 90 cm, Height: 45 cm', [0.9, 2, 0.45], 'bed'); size('35.4"L x 19.7"W x 17.7"H', [0.9, 0.5, 0.45], 'coffee table'); size('Length: 200 cm Width: 90 cm', [0.9, null, null], null);
size('Diameter: 35 3/8" Height: 17 3/4"', [0.9, 0.9, 0.45], 'coffee table'); size('60"H x 15"Dia.', [0.381, 0.381, 1.524], 'lamp'); size(`Width: 8' Length: 10' Pile height: 0.5"`, [3.05, 2.44, 0.013], 'rug');

// what must come out as "not known": no labels, no unit, ranges, two sizes, a part of the piece, the box, nonsense
size('228 x 95 x 83 cm', [null, null, null]); size('Width: 84 Depth: 38 Height: 33', [null, null, null]); size([], [null, null, null]); size('Ships in 3 to 5 days', [null, null, null]);
size('29-48" H x 60" W x 30" D', [1.524, 0.762, null], 'desk'); size('29" - 48" H x 60" W x 30" D', [1.524, 0.762, null], 'desk'); size('W: 140/200 cm x D: 90 cm', [null, 0.9, null], 'dining table');
size('Width: 84" Width: 96" Depth: 38" Height: 33"', [null, 0.965, 0.838]); size('Overall: 84"W x 38"D x 33"H Seat: 60"W x 22"D x 18"H', SOFA); size('Seat height: 18"', [null, null, null]);
size('Height: 78 cm Seat height: 45 cm Seat depth: 60 cm', [null, null, 0.78]); size('Package width: 84" Package depth 20"', [null, null, null]); size('Height backrest: 64 cm', [null, null, null]);
size('8400"W x 38"D x 33"H', [null, 0.965, 0.838]); size('Width: 84 cm Depth: 38 cm Height: 33 cm', [null, null, null]); size('Width: -84" Depth: 0"', [null, null, null]);

const price = (text, want, currency, url = 'https://shop.com/p', code) => assert.deepEqual(readPrice(text, url, code), { price: want, currency }, `${text} at ${url}`);
price('$1,299.00', 1299, 'USD'); price('USD 1299.5', 1299.5, 'USD'); price('Sale $999 Regular $1,299', 999, 'USD'); price('Now $649.99 Was $799.99', 649.99, 'USD'); price('$999 (20% off)', 999, 'USD'); price('US$ 1,299', 1299, 'USD', 'https://shop.ca/p');
price('1.299,00 €', 1299, 'EUR'); price('€1 299', 1299, 'EUR'); price('£899', 899, 'GBP'); price('CA$1,299', 1299, 'CAD'); price('$899', 899, 'CAD', 'https://www.shop.com/ca/en/p/1'); price('$899', 899, 'AUD', 'https://shop.com.au/p'); price('$899', 899, 'CAD', 'https://shop.com/p', 'CAD'); price('1 299 kr', 1299, 'SEK', 'https://shop.se/p', 'SEK');
for (const t of ['$1,299.00 $1,599.00', 'from $899', '$49/mo', '899', '$0', 'Call us', '', '$999 - $1,499', '99999999 USD']) price(t, null, null);

assert.deepEqual(['KIVIK Sofa, beige', 'Harper Coffee Table', 'TV stand', 'Ergonomic Office Chair', 'Queen Bed Frame', 'Mid-century Dresser', 'Toaster'].map(typeFrom), ['sofa', 'coffee table', 'sideboard', 'chair', 'bed', 'sideboard', null]);
assert.equal(colourFrom('Charcoal boucle'), '#45484d'); assert.match(colourFrom(''), /^#[0-9a-f]{6}$/); assert(!plausible('sofa', 'w', NaN) && !plausible('sofa', 'w', '2') && plausible('sofa', 'w', 2));
console.log('sizes: all good');
