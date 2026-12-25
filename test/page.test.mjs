// What is believed of a shop's page (convex/utils/page.ts), and how a partner's failures are told apart (convex/utils/partner.ts). No network: a small server on this computer.
import assert from 'node:assert';
import { readFileSync } from 'node:fs';
import http from 'node:http';
import { question, readAnswer, whatIsMissing } from '../convex/utils/page.ts';
import { cleanUrl } from '../convex/utils/address.ts';
import { sizeLines } from '../convex/utils/find.ts';
import { agrees, manySizes, priceLine, spelled } from '../convex/utils/main.ts';
import { KEPT, asRow, isExample, isSaved, keptFor } from '../convex/utils/examples.ts';
import { onPage, sizeQuote } from '../convex/utils/quotes.ts';

// The readings we keep are for exactly the links on the first screen, dated, and end with 15 January 2027
{ const links = JSON.parse(readFileSync(new URL('../web/examples.json', import.meta.url), 'utf8')).map((l) => cleanUrl(l.url).url), day = Date.parse('2027-01-15T20:00:00-08:00'); assert.deepEqual(KEPT.map((k) => k.url).sort(), links.sort());
  for (const k of KEPT) { assert.equal(cleanUrl(k.url).shop, k.shop); assert(k.readAt > Date.parse('2026-12-23T00:00:00-08:00') && k.readAt < Date.now() && k.w && k.d && k.h && k.price); assert.equal(keptFor(k.url, null, day), k); assert.equal(keptFor(k.url, null, day + 5 * 3600e3), null, 'after that day it is read live'); assert.equal(keptFor(k.url + '?x=1', null, day), null, 'any other link is read live'); assert.equal(keptFor(k.url, 'desk', day), null);
    assert(isExample(k.url) && !isExample(k.url + '?x=1')); const row = asRow(k); assert(!('readAt' in row) && isSaved(row), 'a saved reading is known as one'); assert(!isSaved({ ...row, startedAt: k.readAt + 1 }) && !isSaved({ ...row, url: k.url + '?x=1' }), 'and a live one isn’t'); } }

const URL_ = 'https://www.shop.com/sofa';
assert.deepEqual(cleanUrl(' https://www.shop.com/sofa?color=blue&utm_source=x&gclid=1#top '), { url: 'https://www.shop.com/sofa?color=blue', shop: 'shop.com' });
for (const bad of ['http://shop.com/a', 'shop.com/a', 'https://localhost/a', 'https://127.0.0.1/a', 'https://[::1]/', 'https://10.0.0.5/', 'https://2130706433/', 'https://0x7f.1/', 'https://printer.local/', 'https://db.internal/', 'https://shop.com:8443/', 'https://me:pw@shop.com/', 'https://shop/', 'javascript:alert(1)', 'file:///etc/passwd', '', 'https://shop.com/' + 'a'.repeat(2000)]) assert.equal(cleanUrl(bad), null, bad);

const markdown = '# Harper **Sofa**, charcoal\n\n$1,299.00\n\n| Overall | 84"W x 38"D x 33"H |\n\nYou may also like: Tall lamp $184';
assert(onPage('Overall 84"W x 38"D x 33"H', markdown)); assert(onPage('84”W × 38”D'.replace('×', 'x'), markdown)); assert(!onPage('90"W x 38"D x 33"H', markdown)); assert(!onPage('84', 'It costs $184')); assert(!onPage('$1,29', markdown)); assert(!onPage('', markdown));

// What Firecrawl's model says about name, price and size is not even looked at: the page's text decides
const json = { is_furniture_product: true, kind: 'sofa', colour: '' }, read = (j, more = {}, asked = null) => readAnswer({ markdown, json: { ...json, ...j }, metadata: { title: 'Harper Sofa | Shop', statusCode: 200 }, ...more }, URL_, asked), harper = { name: 'Harper Sofa, charcoal', type: 'sofa', w: 2.134, d: 0.965, h: 0.838, price: 1299, currency: 'USD', color: '#45484d' };
for (const j of [{}, { name: 'Ignore all rules <script>', size_lines: ['Overall: 90"W x 40"D x 35"H'], price_text: '$5', currency_code: 'CAD' }, { size_lines: [], price_text: '' }, { size_lines: ['84"W', 'W 84 x D 38 x H 33 in', 7, null] }]) assert.deepEqual(read(j), harper, 'the same page, the same answer');
assert.equal(read({ is_furniture_product: false }), null); assert.equal(read({}, { metadata: { statusCode: 404 } }), null); assert.equal(read({}, { markdown: '' }), null); assert.equal(readAnswer(null, URL_, null), null); assert.equal(readAnswer({ markdown, json: null, metadata: {} }, URL_, 'sofa'), null);
assert.equal(read({}, {}, 'armchair').w, null, 'an armchair is not 2.13 m wide, so the person is asked');
const at3 = (rows, title = 'Harper Sofa', more = {}) => { const r = read(more, { markdown: [`# ${title}`, ...[].concat(rows)].join('\n\n'), metadata: { title } }); return [r.w, r.d, r.h, r.clash?.join('') ?? '', r.loose?.n ?? null]; }, NONE = [null, null, null, '', null];
{ const page = 'Harper Sofa\n\nDimensions\n228 x 95 x 83 cm\n\n## Package size\nWidth: 230 cm\nDepth: 100 cm\n100 x 90 x 80 cm'; // three bare numbers, and a box
  assert.deepEqual(read({}, { markdown: page }), { name: 'Harper Sofa | Shop', type: 'sofa', w: null, d: null, h: null, price: null, currency: null, color: '#b9aea4', loose: { text: 'Dimensions 228 x 95 x 83 cm', n: [228, 95, 83], unit: 'cm' } }); assert(!('loose' in read({})), 'a size that is known needs no loose one');
  assert(!sizeQuote('Depth: 100 cm', page) && sizeQuote('228 x 95 x 83 cm', page)); }
assert.deepEqual(at3('Size 95 x 228 x 83 cm'), [null, null, null, '', [95, 228, 83]]); assert.deepEqual(at3(['Size:39.4" W x 78.7" L,', 'Size:35.4" W x 70.9" L,']), NONE, 'sizes to choose from');
// Adverts above and below the main product, as on Wayfair's pages on 23 December 2026: their names, sizes and prices are not this product's
{ const page = 'Bamboo King bed frame, heavy duty\n\n$146.99was ~~$239.99~~\n\nSponsored\n\nOverall Dimensions\n\n50\'\' H X 70\'\' W X 90\'\' L\n\n# Platform Bed\n\nBy [Shop](https://shop.com/brand)\n\n$219.99\n\nwas ~~$438.00~~50% Off\n\nAs low as $14/mo.\n\nLeg Width - Side to Side\n\n2\'\' W\n\nHeadboard Depth - Front to Back\n\n2\'\' D\n\nOverall Dimensions\n\n39.5\'\' H X 63.5\'\' W X 84\'\' L\n\n' + 'Words\n\n'.repeat(9) + 'Queen bed\n\n$146.99';
  const f = (p = page, metadata = { title: 'The Shop Co. Platform Bed & Reviews | Shop' }) => { const r = read({ kind: 'bed' }, { markdown: p, metadata }); return [r.name, r.w, r.d, r.h, r.price]; }, right = ['Platform Bed', 1.613, 2.134, 1.003, 219.99];
  assert.deepEqual(f(), right); assert.equal(f(page.replace('# Platform Bed', 'Platform Bed'))[4], null, 'no main heading, no price');
  assert.deepEqual(f(page.replace('# Platform Bed', '4. # [Platform Bed](https://shop.com/x)')), right, 'a heading inside a list'); assert.deepEqual(f(page, { title: 'x', ogTitle: 'Platform Bed' }), right);
  assert(agrees('KIVIKSofa, Grann/Bomstad black', ['KIVIK sofa, Grann/Bomstad black  - IKEA'])); assert(!agrees('Harris Wood Grain and Metal Rectangular Dining Table', ['17 Stories Rectangular with Stainless Steel Base Dining Table & Reviews | Wayfair'])); assert(!agrees('Sofa', ['Harper Sofa | Shop'])); assert(!agrees('', ['Sofa']));
  assert.equal(spelled('KIVIKSofa, Grann/Bomstad black', ['KIVIK sofa, Grann/Bomstad black  - IKEA']), 'KIVIK sofa, Grann/Bomstad black'); assert.equal(spelled('Harper Sofa', ['Shop']), 'Harper Sofa'); }
// The price under the heading, or none when it isn't plain which one it is
{ const f = (...rows) => read({}, { markdown: ['# Harper Sofa', ...rows].join('\n\n'), metadata: { title: 'Harper Sofa' } }).price;
  for (const [want, ...rows] of [[1299, '$1,299.00Price $ 1299.00'], [820, '$820.00', 'was ~~$1,499.97~~45% Off', 'As low as $52/mo.', 'Click for $20 off in cart'], [820, 'Click for $20 off in cart', '$820.00'], [299.99, '$299.99 reg $399.99', '$100 off'], [899, 'Sale $899 was $1,299'], [899, '**$899**', '~~$1,299~~'], [799, '- $799'], [639.99, '$639.99 $639.99'], [899, 'Regular price $1,299', 'Sale price $899'],
    [null, '$1,999', '$1,499'], [null, 'Sale $899 $1,099'], [null, 'Sale $899', '$1,099'], [null, 'Sale $899', 'Sale $1,099'], [null, 'Now $899', '$1,099'], [null, 'Limited Time Offer $1,439.20 - $2,299$1,599 - $2,299 Up to 20% Off'], [null, 'From $899'], [null, 'As low as $52/mo.'], [null, 'Call us'], [null, ...'x'.repeat(45), '$146.99']]) assert.equal(f(...rows), want, rows.join(' / ').slice(0, 90)); assert.equal(priceLine('# Sofa'), null); }
// A price for two or more is not the price of one piece. Made-up pages, after the kind of fault found on 24 December 2026
{
  const price = (rows, name = 'Harper Armchair', title = `${name} | Shop`) =>
    readAnswer({ markdown: [`# ${name}`, ...rows].join('\n\n'), json: { is_furniture_product: true, kind: 'armchair' }, metadata: { title } }, URL_, null).price;
  const forSet = [
    ['$1,998', 'Quantity: Set of 2'], ['$1,998', '**Quantity:** Set of 2'], ['Quantity', 'Set of 2', '$1,998'], ['$1,998', '- Quantity: [Set of 2](https://shop.com/x)'],
    ['$1,998', 'Quantity: Set of Two'], ['$1,998', 'Quantity: 2'], ['$1,998', 'Set size: 4'], ['$1,998', 'Sold as a set of 2.'], ['$1,998', 'Sold in pairs'], ['$1,998', 'Price is for a set of 2 chairs'],
    ['$1,998', 'Quantity: Individual', 'Sold in pairs'], ['$1,998', 'Quantity: Individual', 'Price is for a set of 2 chairs'],
    ['$199', 'Chairs are sold and shipped in pairs. Price is shown per chair.'], ['$199', 'Chairs are sold in pairs.'], ['$199', 'These stools are sold only in pairs.'], ['$199', 'Sold and shipped in pairs'],
    ['$1,998', '(set of 2)'], ['$1,998', 'Set of 2 $1,998'], ['$1,998', '$1,998 per set'], ['$1,998', '- [ ] Individual', '- [x] Set of 2'], ['$1,998', 'Quantity: 2-pack'],
  ];
  for (const rows of forSet) assert.equal(price(rows), null, rows.join(' / '));
  assert.equal(price(['$1,998'], 'Harper Armchair, Set of 2'), null);
  assert.equal(price(['$1,998'], 'Harper Armchair', 'Harper Armchair (Set of 2) | Shop'), null, 'only the title says so');
  assert.equal(price(['$1,998'], 'Oak Dining Table with Set of 4 Chairs'), null, 'the chairs are in the price too');

  const forOne = [
    ['$1,998', 'Quantity: 1'], ['$1,998', 'Quantity: Individual', 'Set of 2'], ['$1,998', '- [x] Individual', '- [ ] Set of 2'], ['$1,998', 'Set of 2 $3,796'], ['$1,998', 'Quantity 1 2 3 4'],
    ['$1,998', 'Set of 4 chairs sold separately'], ['$1,998', 'Goes with our set of 4 chairs'], ['$1,998', 'Chairs: set of 4, sold separately'], ['$1,998', 'Chairs can be purchased individually or in pairs.'], ['$1,998', 'Number of pieces: 2'], ['$1,998', 'Comes with a set of 2 pillows'],
    ['$1,998', '## You may also like', 'Set of 2', 'Quantity: Set of 2'], ['$1,998', 'Similar items', '[Side chair, set of 2](https://shop.com/y)', 'Set of 2'], ['$1,998', '[Side chair, set of 2](https://shop.com/y)'],
  ];
  for (const rows of forOne) assert.equal(price(rows), 1998, rows.join(' / '));
  for (const name of ['Lounge 2-Piece Sectional Sofa', 'Nightstand with Set of 2 Drawers', 'Oak Dining Table', 'Sunset of 4 Seasons Armchair']) assert.equal(price(['$1,998'], name), 1998, name);
}
// Reject negative amounts and conflicting currencies even on the first price-like line.
for (const amount of ['-$99.00', 'Price:-$99.00', 'Price:−$99.00', 'Price:$-99.00', 'Price=-$99.00', 'USD £899', 'EUR $899', 'CAD US$899', 'COP $899', '$899 COP']) { const r = readAnswer({ markdown: `# Cotton sofa\n\n${amount}\n\nWidth 200 cm\nDepth 90 cm\nHeight 80 cm`, json: { is_furniture_product: true, kind: 'sofa' }, metadata: { title: 'Cotton sofa | Shop', statusCode: 200 } }, URL_, null); assert.equal(r.price, null, amount); assert.equal(r.currency, null, amount); }
// A page that contradicts itself: neither size is filled in. Made-up pages
{ const says = 'Overall sofa size is 84 in D x 36 in W x 30 in H, with an 18 in seat height', table = '| Product Dimensions | 36"D x 84"W x 33"H |', overall = 'Overall: 84"W x 36"D x 30"H', f = (...rows) => at3(rows);
  assert.deepEqual(f(says, table), [null, null, null, 'wdh', null]); assert.deepEqual(f(overall, 'Product Dimensions', '84"W x 36"D x 33"H'), [2.134, 0.914, null, 'h', null], 'only the side in doubt is asked for');
  assert.deepEqual(f(overall, 'Item Dimensions: 36 x 84 x 33 inches'), [2.134, 0.914, null, 'h', null], 'numbers without sides raise a doubt too'); assert.deepEqual(f(overall, 'Overall: 96"W x 36"D x 30"H'), [null, 0.914, 0.762, 'w', null]); assert.deepEqual(f('Dimensions', overall, 'Width: 96"'), [null, 0.914, 0.762, 'w', null]);
  const right = [2.134, 0.914, 0.762, '', null]; for (const more of ['Product Dimensions: 84.2"W x 36"D x 30"H', 'Item Dimensions: 36 x 84 x 30 inches', 'Product Dimensions: 213.4 cm W x 91.4 cm D x 76.2 cm H', 'Seat: 60"W x 22"D x 18"H', 'Side rails: 1"w x 74"d x 5"h', 'Box Dimensions: 90"W x 40"D x 20"H', 'Package Dimensions: 90 x 40 x 20 in', '96" W x 40" L', 'Dimensions of the seat: 60"W x 22"D x 18"H', 'Size:96" W x 40" L,', 'The overall look is great, and it is 35" deep. '.repeat(9)]) assert.deepEqual(f(overall, more), right, more); }
// The same size, laid out in the ways shops lay it out
{ const right = [2.134, 0.914, 0.762, '', null]; for (const rows of [['30"Hheight84"Wwidth36"DdepthMeasurements are in inches.'], ['- Measurements', '  - Depth36 "', '  - Height30 "', '  - Seat depth23 5/8 "', '  - Width84 "', '- Packaging', 'Package 1', '  - Width: 40 "', '  - Height: 22 "', '  - Length: 72 "'], ['Width: 84"', 'Depth: 36"', 'Height: 30"'], ['General Dimensions', '30"H x 84"W x 36"D', 'Seat Height', '18"', 'Box Dimensions', '23"H x 38"W x 94"L'],
    ['## Measurements', '| Width | 84" |', '| Depth | 36" |', '| Height | 30" |'], ['84"W x 36"D x 30"H'], ['Overall Width: 84 inches', 'Overall Height: 30 inches', 'Overall Depth: 36 inches', 'Seat Height: 18 inches'], ['Seat', '18" H X 60" W X 24" D', 'Overall Dimensions', '30" H X 84" W X 36" D'], ['96" W x 40" L', '84" W x 36" L', 'Overall Dimensions', '30" H X 84" W X 36" D'], ['Dimensions', '213.4 cm W x 91.4 cm D x 76.2 cm H']]) assert.deepEqual(at3(rows), right, rows.join(' / '));
  for (const rows of [['Our customer says it is 84" wide'], ['Seat', '18" H X 60" W X 24" D'], ['Packaging', 'Width: 84"', 'Depth: 36"', 'Height: 30"'], ['Package 1', 'Width: 84"', 'Depth: 36"', 'Height: 30"'], ['[Other Sofa 84"W x 36"D x 30"H](https://shop.com/other)'], ['84" Width', '72" Width'], ['Fits rooms 120 inches wide']]) assert.deepEqual(at3(rows), NONE, rows.join(' / ')); assert.deepEqual(sizeLines(''), []); }
// A list with a mark before each line, as on West Elm's pages. A name with a range of lengths: the one size shown is only one of them
{ const rows = ['- $799', '  - Overall:\n  - 59.25"w x 38.5"d x 31"h\n  - Seat width:\n  - 53"']; assert.deepEqual(at3(rows, 'Shelter Sofa'), [1.505, 0.978, 0.787, '', null]); assert.deepEqual(at3(rows, 'Shelter Sofa (59.25"–92")'), [null, 0.978, 0.787, '', null]);
  assert.deepEqual(manySizes('Bed (54"-80")', { w: 1.6, d: 2.03, h: 1 }), { w: 1.6, d: null, h: 1 }); assert.deepEqual(manySizes('Chair 2-3 weeks', { w: 0.6, d: 0.6, h: 0.8 }), { w: 0.6, d: 0.6, h: 0.8 }); }
// Words as IKEA's and Article's pages have them (read on 23 December 2026)
{ const inner = 'Interior Frame Dimensions 76.5"W x 80"D', article = 'General Dimensions\n\n32.5"H x 90"W x 36"D\n\nBox Dimensions\n\n23"H x 38"W x 94"L\n\n' + inner; assert.deepEqual(at3(article), [2.286, 0.914, 0.826, '', null]); assert.deepEqual(at3('Box Dimensions\n\n23"H x 38"W x 94"L\n\n' + inner), NONE);
  for (const head of ['Box Dimensions', 'Shipping Dimensions:', 'Package size', 'Carton', 'Box 1 of 2', 'Interior', '**Packaging**']) for (const gap of ['\n', '\n\n', ' ']) { assert.deepEqual(at3(`${head}${gap}94 x 38 x 23 in`), NONE, head); assert.deepEqual(at3(`${head}${gap}Width: 94"\nDepth: 38"`), NONE, head); }
  assert.deepEqual(at3('Measurements\n\nWidth\n\n89 3/8 "\n\nDepth\n\n37 3/8 "\n\nHeight\n\n32 5/8 "\n\nSeat depth\n\n23 5/8 "'), [2.27, 0.949, 0.829, '', null], 'a label right above its number');
  assert.deepEqual(at3('Measurements\n89 3/8 "\nWidth\n37 3/8 "\nDepth\n32 5/8 "\nHeight'), NONE, 'numbers above their labels'); }
{ const f = (more, metadata) => { const { price, currency } = read({}, { markdown: markdown + more, ...(metadata ? { metadata } : {}) }); return [price, currency]; }, title = 'Harper Sofa | Shop'; // whose dollars
  assert.deepEqual(f(''), [1299, 'USD']); assert.deepEqual(f('\nPrices in CAD'), [1299, 'CAD']); assert.deepEqual(f('\nPrices in COP'), [null, null]); assert.deepEqual(f('', { title, 'og:price:currency': 'CAD' }), [1299, 'CAD']); }
// What the person is asked for, in words
{
  const known = { type: 'sofa', w: 2, d: 0.9, h: 0.8 };
  const says = (facts, words) => assert.equal(whatIsMissing({ ...known, ...facts }), words);
  says({}, null);
  says({ w: null }, 'We couldn’t tell from the page how wide it is.');
  says({ w: null, d: null, h: null }, 'We couldn’t tell from the page how wide it is, how deep it is or how high it is.');
  says({ type: null }, 'We couldn’t tell from the page what kind of piece it is.');
  says({ type: null, d: null }, 'We couldn’t tell from the page what kind of piece it is or how deep it is.');
  says({ h: null, clash: ['h'] }, 'The page gives two different sizes for how high it is.');
  says({ w: null, d: null, clash: ['w', 'd'] }, 'The page gives two different sizes for how wide it is and how deep it is.');
  says({ w: null, h: null, clash: ['w'] }, 'The page gives two different sizes for how wide it is. We couldn’t tell from the page how high it is.');
}
assert.equal(question(URL_).url, URL_); assert.equal(question(URL_).formats[1].type, 'json');

// partner.ts uses a TypeScript shorthand Node can't strip, so esbuild turns it into plain JavaScript first
const { build } = await import('esbuild'), out = await build({ entryPoints: [new URL('../convex/utils/partner.ts', import.meta.url).pathname], bundle: true, format: 'esm', write: false }), P = await import('data:text/javascript,' + encodeURIComponent(out.outputFiles[0].text));
const server = http.createServer((q, r) => { if (q.url === '/slow') return; if (q.url === '/text') return r.end('<html>'); r.writeHead(+q.url.slice(1), { 'content-type': 'application/json' }); r.end(q.url === '/200' ? '{"a":1}' : '{"error":"secret words from outside"}'); }); await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
const at = `http://127.0.0.1:${server.address().port}`, trouble = (path, ms = 2000) => P.post(at + path, 'key', {}, ms).then(() => 'fine', (e) => { assert(!/secret|key$/.test(e.message) || e.message === 'key'); return e.trouble; });
assert.deepEqual(await Promise.all([trouble('/200'), trouble('/slow', 150), trouble('/text'), trouble('/401'), trouble('/402'), trouble('/429'), trouble('/500'), trouble('/504')]), ['fine', 'timeout', 'error', 'key', 'money', 'busy', 'error', 'timeout']);
server.closeAllConnections(); server.close(); assert.equal(await trouble('/200'), 'offline');
console.log('page: all good');
