// The size and price reader for linked furniture (convex/utils/sizes.ts), on the ways real shops write them. Lines are made up in the shops' formats.
import assert from 'node:assert';
import { oddSize, typeFrom, colourFrom, plausible } from '../convex/utils/pieces.ts';
import { readPrice } from '../convex/utils/prices.ts';
import { readSize, readLoose } from '../convex/utils/sizes.ts';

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

// "Overall" beats the sizes to choose from and the parts next to it, but not another "Overall"
size(['39.4" W x 78.7" L', '35.4" W x 70.9" L', "Overall Dimensions 30.3'' H X 78.7'' W X 39.4'' D"], [1.999, 1.001, 0.77], 'dining table'); size(['Overall: 42"w x 78.75"d x 46.75"h', 'Side rails: 1"w x 74.5"d x 5.5"h'], [1.067, 2, 1.187], 'bed');
size(['Overall: 84"W x 38"D x 33"H', 'Overall: 96"W x 38"D x 33"H'], [null, 0.965, 0.838]); size(['Overall height: 33"', 'Width: 84"', 'Depth: 38"'], SOFA); size(['Overall width: 84-96"', 'Length: 84"', 'Depth: 38"'], [null, 0.965, null]);

// one unit speaks for the numbers without one, unless it is about another part. "Package dimensions" are the package's
size('Width: 84"\nDepth: 38\nHeight: 33', SOFA); size('Width: 84 Depth: 38 Height: 33\nSeat height: 45 cm', [null, null, null], 'armchair'); size('Package dimensions: 84"W x 38"D x 33"H', [null, null, null]);
size(['Package size', '84"W x 38"D x 33"H'], [null, null, null]); size(['Package', 'Width: 90"', 'Dimensions', 'Overall: 84"W x 38"D x 33"H'], SOFA); size('2.280 x 950 x 830 mm (W x D x H)', EU);

// Words copied from IKEA's and Article's pages on 23 December 2026
size(['Width 89 3/8 "', 'Depth 37 3/8 "', 'Height 32 5/8 "'], [2.27, 0.949, 0.829]); size(['Width89 3/8 "', 'Depth37 3/8 "', 'Height32 5/8 "'], [2.27, 0.949, 0.829]); size(['Height including back cushions36 1/4 "', 'Width88 1/4 "', 'Depth36 1/4 "'], [2.242, 0.921, 0.921]);
size(['Max. length 66 7/8 "', 'Min. length 47 1/4 "', 'Width 31 1/2 "', 'Height 29 1/2 "'], [0.8, null, 0.749], 'dining table'); size(['Length 82 1/4 "', 'Width 63 "', 'Footboard height 12 5/8 "', 'Headboard height 36 1/4 "'], [1.6, 2.089, null], 'bed');
size('General Dimensions 32.5"H x 90"W x 36"D', [2.286, 0.914, 0.826]); size('General Dimensions 45"H x 79.25"W x 82.75"D', [2.013, 2.102, 1.143], 'bed'); size('General Dimensions 30"H x 37.5"- 57.25"W x 37.5"D', [null, 0.953, 0.762], 'dining table');
for (const t of ['Box Dimensions 23"H x 38"W x 94"L', 'Shipping Dimensions: 23"H x 38"W x 94"L', 'Box outer dimensions 23"H x 38"W x 94"D', 'Package overall size: 38"W x 94"D', 'Carton size 38"W x 40"D', 'Box product dimensions 38"W x 40"D', 'Interior Frame Dimensions 76.5"W x 80"D']) size(t, [null, null, null]);
size('General Dimensions 32.5"H x 90"W x 36"D Box Dimensions 23"H x 38"W x 94"L', [2.286, 0.914, 0.826]); size('Box Dimensions 23"H x 38"W x 94"L Overall 32.5"H x 90"W x 36"D', [2.286, 0.914, 0.826]); size('Width 893/8 "', [null, null, null], null);

// three numbers without a word on which is which: handed on as printed, for the person to say. Never a size
const loose = (lines, n, unit, text) => { lines = [].concat(lines); const l = readLoose(lines); assert.deepEqual(l && [l.n, l.unit], n && [n, unit], `${JSON.stringify(lines)} gave ${JSON.stringify(l)}`); if (text) assert.equal(l.text, text); if (n) assert.deepEqual(readSize(lines, 'sofa'), { w: null, d: null, h: null }); };
loose('228 x 95 x 83 cm', [228, 95, 83], 'cm', '228 x 95 x 83 cm'); loose('Sofa (228 × 95 × 83 cm)', [228, 95, 83], 'cm'); loose('2.280 x 950 x 830 mm', [2280, 950, 830], 'mm'); loose(['Dimensions (cm)', '228 x 95 x 83'], [228, 95, 83], 'cm'); loose('228 x 95 x 83 cm (89.8 x 37.4 x 32.7 in)', [228, 95, 83], 'cm');
loose(['Dimensions: 228 x 95 x 83 cm', 'Size 228×95×83 cm'], [228, 95, 83], 'cm'); loose(['228 x 95 x 83', '228 x 95 x 83 cm'], [228, 95, 83], 'cm', '228 x 95 x 83 cm'); // the same one twice
loose(['228 x 95 x 83 cm', '200 x 95 x 83 cm'], null); loose(['228 x 95 x 83 cm', '95 x 228 x 83 cm'], null); loose('228 x 95 x 83 cm / 89.8 x 37.4 x 32.7 in', null); loose(['84 x 38 x 33 cm', '84 x 38 x 33 in'], null); // two: which one?
loose('228 x 95 x 83', [228, 95, 83], null); loose(['228 x 95 x 83', 'Seat height: 45 cm'], [228, 95, 83], null); // no unit, and another line's is not borrowed
for (const t of ['Package dimensions: 228 x 95 x 83 cm', 'Box: 90 x 40 x 35 in', 'Package size\n228 x 95 x 83 cm', 'Seat 60 x 22 x 18 in']) loose(t, null); loose(['Shipping box', '90 x 40 x 35 in'], null);
loose('89 3/4 x 37 3/8" x 32 5/8"', [89.75, 37.375, 32.625], 'in', '89 3/4 x 37 3/8" x 32 5/8"'); loose('89¾” × 37⅜” × 32⅝”', [89.75, 37.375, 32.625], 'in');
for (const t of ['228 x 95 cm', '2 x 228 x 95 x 83 cm', '228cm x 95cm x 33in', '29-48 x 60 x 30 in', '0 x 95 x 83 cm', '84 W x 38 D x 33 H in', `7'2" x 3'1" x 2'9"`, '']) loose(t, null);
{ const l = readLoose([`This handsome piece of furniture, made by people who care about wood, measures 228 x 95 x 83 cm, all told`]); assert.equal(l.text, '228 x 95 x 83 cm', 'a long line is quoted in part'); }

// a page can't keep the reader busy: no line takes long, however odd
for (const s of ['(' + '1'.repeat(900) + ' z', '(' + '1  '.repeat(300) + 'z', '1x'.repeat(450), '1-'.repeat(450), '1½'.repeat(450), 'w x '.repeat(220), '11' + ' '.repeat(900) + 'z']) { const t = Date.now(); readSize([s], 'sofa'); readLoose([s]); assert(Date.now() - t < 300, 'slow: ' + s.slice(0, 20)); }

// a typed size that can't be right is said back in the unit it was typed in. It arrives in metres, rounded as the page does
{ const typed = (unit, ...n) => n.map((v) => Math.round(v * unit * 1e4) / 1e4), cm = 0.01, inch = 0.0254;
  assert.equal(oddSize('sofa', ...typed(cm, 78, 35, 33)), '78 cm wide doesn’t look right for a sofa. Did you mean 78 inches?'); assert.equal(oddSize('sofa', ...typed(cm, 78, 90, 80)), '78 cm wide doesn’t look right for a sofa.');
  assert.equal(oddSize('sofa', ...typed(inch, 213, 97.5, 84)), '213 inches wide doesn’t look right for a sofa. Did you mean 213 cm?'); assert.equal(oddSize('armchair', ...typed(inch, 30.125, 200, 30)), '200 inches deep doesn’t look right for an armchair.');
  assert.equal(oddSize('sofa', 1.8, 90, 0.8), '90 m deep doesn’t look right for a sofa. Sizes are in metres.'); assert.equal(oddSize('sofa', ...typed(cm, 213, 97, 84)), null); assert.match(oddSize('sofa', NaN, 1, 1), /metres/); }

const price = (text, want, currency, url = 'https://shop.com/p', code) => assert.deepEqual(readPrice(text, url, code), { price: want, currency }, `${text} at ${url}`);
price('$1,299.00', 1299, 'USD'); price('USD 1299.5', 1299.5, 'USD'); price('Sale $999 Regular $1,299', 999, 'USD'); price('Now $649.99 Was $799.99', 649.99, 'USD'); price('$999 (20% off)', 999, 'USD'); price('US$ 1,299', 1299, 'USD', 'https://shop.ca/p');
price('1.299,00 €', 1299, 'EUR'); price('€1 299', 1299, 'EUR'); price('£899', 899, 'GBP'); price('CA$1,299', 1299, 'CAD'); price('$899', 899, 'CAD', 'https://www.shop.com/ca/en/p/1'); price('$899', 899, 'AUD', 'https://shop.com.au/p'); price('$899', 899, 'CAD', 'https://shop.com/p', 'CAD'); price('1 299 kr', 1299, 'SEK', 'https://shop.se/p', 'SEK');
for (const t of ['$1,299.00 $1,599.00', 'from $899', '$49/mo', '899', '$0', 'Call us', '', '$999 - $1,499', '99999999 USD']) price(t, null, null);
for (const t of ['Sale $999 - $1,499', 'Now $999–$1,499', 'Sale $999 to $1,499', 'Current price USD 999 — USD 1499', 'Sale $999-1499']) price(t, null, null);
for (const t of ['Sale $899 | $1,099', 'Sale $899 | Sale $1,099', 'Now $899 | $1,099']) price(t, null, null);
price('Regular $1,299 Sale $999', 999, 'USD'); price('Sale $999 Was $1,299', 999, 'USD');
for (const t of ['-$99.00', '−$99.00', '$-99.00', 'USD -99.00', 'Price: -$99.00', 'Price:-$99.00', 'Price:−$99.00', 'Price:$-99.00', 'Price=-$99.00', 'Sale -$99.00']) price(t, null, null);

// "$" and "¥" are many countries' money. When the page or its address points to one we don't know, there is no price
for (const t of ['USD £899', 'USD €899', 'EUR $899', 'CAD US$899', 'USD 899 CAD', 'GBP ₹899', 'USD ¥899']) price(t, null, null);
for (const t of ['COP $899', 'cop $899', '$899 COP', 'CNY $899', 'BRL $899', 'EUR 899 COP', 'CNY (¥899)']) price(t, null, null);
price('CNY ¥899', null, null, 'https://shop.co.jp/p');
// Check the runtime's independent currency-code inventory, including future additions.
{ const supported = new Set('USD CAD AUD NZD GBP EUR SEK NOK DKK CHF JPY INR SGD HKD MXN PLN'.split(' ')); for (const code of Intl.supportedValuesOf('currency')) if (!supported.has(code)) price(`${code} $899`, null, null); }
for (const [t, c] of [['USD $899', 'USD'], ['CAD CA$899', 'CAD'], ['GBP £899', 'GBP'], ['EUR €899', 'EUR'], ['JPY ¥899', 'JPY']]) price(t, 899, c);
price('$899', 899, 'USD', 'https://shop.co/p'); price('$899', 899, 'MXN', 'https://shop.com/es-mx/a'); price('¥9,900', 9900, 'JPY', 'https://shop.co.jp/a'); price('CA$899', 899, 'CAD', 'https://shop.com/p', 'USD');
for (const [t, url, code] of [['$899', 'https://shop.cl/p'], ['$899', 'https://shop.com.co/p'], ['$899', 'https://shop.com/p', 'COP'], ['$899', 'https://shop.com/p', 'EUR'], ['¥899', 'https://shop.cn/p'], ['£899', 'https://shop.com/p', 'USD']]) price(t, null, null, url, code);

assert.deepEqual(['KIVIK Sofa, beige', 'Harper Coffee Table', 'TV stand', 'Ergonomic Office Chair', 'Queen Bed Frame', 'Mid-century Dresser', 'Toaster'].map(typeFrom), ['sofa', 'coffee table', 'sideboard', 'chair', 'bed', 'sideboard', null]);
assert.equal(colourFrom('Plumas table, white oak'), '#c79a68'); assert.equal(colourFrom('Charcoal boucle'), '#45484d'); assert.match(colourFrom(''), /^#[0-9a-f]{6}$/); assert(!plausible('sofa', 'w', NaN) && !plausible('sofa', 'w', '2') && plausible('sofa', 'w', 2));
console.log('sizes: all good');
