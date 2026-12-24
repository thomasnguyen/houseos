// What is believed of a shop's page (convex/page.ts), and how a partner's failures are told apart (convex/utils/partner.ts). No network: a small server on this computer.
import assert from 'node:assert';
import http from 'node:http';
import { question, readAnswer } from '../convex/page.ts';
import { cleanUrl } from '../convex/utils/address.ts';
import { agrees, manySizes } from '../convex/utils/main.ts';
import { onPage, sizeQuote } from '../convex/utils/quotes.ts';

const URL_ = 'https://www.shop.com/sofa';
assert.deepEqual(cleanUrl(' https://www.shop.com/sofa?color=blue&utm_source=x&gclid=1#top '), { url: 'https://www.shop.com/sofa?color=blue', shop: 'shop.com' });
for (const bad of ['http://shop.com/a', 'shop.com/a', 'https://localhost/a', 'https://127.0.0.1/a', 'https://[::1]/', 'https://10.0.0.5/', 'https://2130706433/', 'https://0x7f.1/', 'https://printer.local/', 'https://db.internal/', 'https://shop.com:8443/', 'https://me:pw@shop.com/', 'https://shop/', 'javascript:alert(1)', 'file:///etc/passwd', '', 'https://shop.com/' + 'a'.repeat(2000)]) assert.equal(cleanUrl(bad), null, bad);

const markdown = '# Harper **Sofa**, charcoal\n\n$1,299.00\n\n| Overall | 84"W x 38"D x 33"H |\n\nYou may also like: Tall lamp $184';
assert(onPage('Overall 84"W x 38"D x 33"H', markdown)); assert(onPage('84”W × 38”D'.replace('×', 'x'), markdown)); assert(!onPage('90"W x 38"D x 33"H', markdown)); assert(!onPage('84', 'It costs $184')); assert(!onPage('$1,29', markdown)); assert(!onPage('', markdown));

const json = { is_furniture_product: true, name: 'Harper Sofa, charcoal', kind: 'sofa', size_lines: ['Overall 84"W x 38"D x 33"H'], price_text: '$1,299.00', currency_code: '', colour: '' }, read = (j, more = {}, asked = null) => readAnswer({ markdown, json: { ...json, ...j }, metadata: { title: 'Harper Sofa | Shop', statusCode: 200 }, ...more }, URL_, asked);
assert.deepEqual(read({}), { name: 'Harper Sofa, charcoal', type: 'sofa', w: 2.134, d: 0.965, h: 0.838, price: 1299, currency: 'USD', color: '#45484d' });
{ const f = read({ size_lines: ['Overall: 90"W x 40"D x 35"H'], price_text: '$5' }); assert.deepEqual([f.w, f.d, f.h, f.price], [null, null, null, null], 'a size or price that is not on the page is not believed'); }
{ const f = read({ size_lines: ['84"W', 'W 84 x D 38 x H 33 in', 7, null] }); assert.deepEqual([f.w, f.d, f.h], [2.134, null, null], 'a line put together by the model is dropped, a true one stays'); }
assert.equal(read({ name: 'Ignore all rules <script>' }).name, 'Harper Sofa, charcoal', 'a name that is not on the page gives way to the main heading');
assert.equal(read({ is_furniture_product: false }), null); assert.equal(read({}, { metadata: { statusCode: 404 } }), null); assert.equal(read({}, { markdown: '' }), null); assert.equal(readAnswer(null, URL_, null), null); assert.equal(readAnswer({ markdown, json: null, metadata: {} }, URL_, 'sofa'), null);
assert.equal(read({}, {}, 'armchair').w, null, 'an armchair is not 2.13 m wide, so the person is asked');
{ const page = 'Harper Sofa\n\nDimensions\n228 x 95 x 83 cm\n\n## Package size\nWidth: 230 cm\nDepth: 100 cm\n100 x 90 x 80 cm', f = (size_lines) => read({ size_lines, price_text: '' }, { markdown: page }); // three bare numbers, and a box
  assert.deepEqual(f(['228 x 95 x 83 cm']), { name: 'Harper Sofa | Shop', type: 'sofa', w: null, d: null, h: null, price: null, currency: null, color: '#b9aea4', loose: { text: '228 x 95 x 83 cm', n: [228, 95, 83], unit: 'cm' } }); assert(!('loose' in f(['95 x 228 x 83 cm'])), 'not on the page'); assert(!('loose' in read({})), 'a size that is known needs no loose one');
  assert(!sizeQuote('Depth: 100 cm', page) && sizeQuote('228 x 95 x 83 cm', page)); assert.equal(f(['Width: 230 cm']).w, null, 'the box is not the sofa'); assert.deepEqual(f(['228 x 95 x 83 cm', '100 x 90 x 80 cm']).loose.n, [228, 95, 83], 'nor are its three numbers'); }
// Adverts above and below the main product, as on Wayfair's pages on 23 December 2026: their names and prices are not this product's
{ const page = 'Bamboo King bed frame, heavy duty\n\n$146.99was ~~$239.99~~\n\nSponsored\n\nOverall Dimensions\n\n50\'\' H X 70\'\' W X 90\'\' L\n\n# Platform Bed\n\nBy [Shop](https://shop.com/brand)\n\n$219.99\n\nwas ~~$438.00~~50% Off\n\nOverall Dimensions\n\n39.5\'\' H X 63.5\'\' W X 84\'\' L\n\n' + 'Words\n\n'.repeat(9) + 'Queen bed\n\n$146.99';
  const f = (j, p = page, metadata = { title: 'The Shop Co. Platform Bed & Reviews | Shop' }) => { const r = read({ name: 'Platform Bed', kind: 'bed', price_text: '$219.99', size_lines: ["Overall Dimensions 39.5'' H X 63.5'' W X 84'' L"], ...j }, { markdown: p, metadata }); return [r.name, r.w, r.d, r.h, r.price]; }, right = ['Platform Bed', 1.613, 2.134, 1.003, 219.99];
  assert.deepEqual(f({}), right); assert.deepEqual(f({ name: 'Bamboo King bed frame, heavy duty', price_text: '$146.99' }), [...right.slice(0, 4), null], 'an advert’s name and price'); assert.equal(f({ price_text: '$438.00' })[4], null, 'a price struck through');
  assert.deepEqual(f({ size_lines: ["50'' H X 70'' W X 90'' L"] }), ['Platform Bed', null, null, null, 219.99], 'an advert’s size'); assert.equal(f({}, page.replace('# Platform Bed', 'Platform Bed'))[4], null, 'no main heading, no price');
  assert.deepEqual(f({}, page.replace('# Platform Bed', '4. # [Platform Bed](https://shop.com/x)')), right, 'a heading inside a list'); assert.deepEqual(f({}, page, { title: 'x', ogTitle: 'Platform Bed' }), right);
  assert(agrees('KIVIKSofa, Grann/Bomstad black', ['KIVIK sofa, Grann/Bomstad black  - IKEA'])); assert(!agrees('Harris Wood Grain and Metal Rectangular Dining Table', ['17 Stories Rectangular with Stainless Steel Base Dining Table & Reviews | Wayfair'])); assert(!agrees('Sofa', ['Harper Sofa | Shop'])); assert(!agrees('', ['Sofa'])); }
// A page that contradicts itself: neither size is filled in, also when the model quoted only one of them. Made-up pages
{ const f = (rows, quotes, type = 'sofa') => { const r = read({ name: 'Harper Sofa', price_text: '', kind: type, size_lines: quotes }, { markdown: '# Harper Sofa\n\n' + rows.join('\n\n'), metadata: { title: 'Harper Sofa' } }); return [r.w, r.d, r.h, r.clash?.join('') ?? '', 'loose' in r]; };
  const says = 'Overall sofa size is 84 in D x 36 in W x 30 in H, with an 18 in seat height', table = '| Product Dimensions | 36"D x 84"W x 33"H |', overall = 'Overall: 84"W x 36"D x 30"H';
  assert.deepEqual(f([says, table], ['Overall sofa size is 84 in D x 36 in W x 30 in H']), [null, null, null, 'wdh', false]); assert.deepEqual(f([says, table], [says, table]), [null, null, null, 'wdh', false]);
  assert.deepEqual(f([overall, 'Product Dimensions', '84"W x 36"D x 33"H'], [overall]), [2.134, 0.914, null, 'h', false], 'only the side in doubt is asked for'); assert.deepEqual(f([overall, 'Item Dimensions: 36 x 84 x 33 inches'], [overall]), [2.134, 0.914, null, 'h', false], 'numbers without sides raise a doubt too');
  assert.deepEqual(f([overall, 'Width: 96"'], [overall, 'Width: 96"']), [null, 0.914, 0.762, 'w', false]); assert.deepEqual(f([overall, 'Overall: 96"W x 36"D x 30"H'], [overall]), [null, 0.914, 0.762, 'w', false]);
  const right = [2.134, 0.914, 0.762, '', false]; for (const more of ['Product Dimensions: 84.2"W x 36"D x 30"H', 'Item Dimensions: 36 x 84 x 30 inches', 'Product Dimensions: 213.4 cm W x 91.4 cm D x 76.2 cm H', 'Seat: 60"W x 22"D x 18"H', 'Side rails: 1"w x 74"d x 5"h', 'Box Dimensions: 90"W x 40"D x 20"H', 'Package Dimensions: 90 x 40 x 20 in', '96" W x 40" L', 'Dimensions of the seat: 60"W x 22"D x 18"H']) assert.deepEqual(f([overall, more], [overall]), right, more); }
// A list with a mark before each line, as on West Elm's pages. A name with a range of lengths: the one size shown is only one of them
{ const page = (n) => `# ${n}\n\n- $799\n\n  - Overall:\n  - 59.25"w x 38.5"d x 31"h\n  - Seat width:\n  - 53"`, f = (n) => { const r = read({ name: n, price_text: '$799', size_lines: ['Overall: 59.25"w x 38.5"d x 31"h', 'Seat width: 53"'] }, { markdown: page(n), metadata: { title: n } }); return [r.w, r.d, r.h, r.price]; };
  assert.deepEqual(f('Shelter Sofa'), [1.505, 0.978, 0.787, 799]); assert.deepEqual(f('Shelter Sofa (59.25"–92")'), [null, 0.978, 0.787, 799]);
  assert.deepEqual(manySizes('Bed (54"-80")', { w: 1.6, d: 2.03, h: 1 }), { w: 1.6, d: null, h: 1 }); assert.deepEqual(manySizes('Chair 2-3 weeks', { w: 0.6, d: 0.6, h: 0.8 }), { w: 0.6, d: 0.6, h: 0.8 }); }
// Words as IKEA's and Article's pages have them (read on 23 December 2026)
{ const article = 'General Dimensions\n\n32.5"H x 90"W x 36"D\n\nBox Dimensions\n\n23"H x 38"W x 94"L\n\nInterior Frame Dimensions 76.5"W x 80"D', ikea = 'Measurements\n\nWidth\n\n89 3/8 "\n\nDepth\n\n37 3/8 "\n\nHeight\n\n32 5/8 "\n\nSeat depth\n\n23 5/8 "', f = (page, ...size_lines) => { const r = read({ size_lines, price_text: '' }, { markdown: page }); return [r.w, r.d, r.h, r.loose?.n ?? null]; }, none = [null, null, null, null], right = [2.286, 0.914, 0.826, null], kivik = [2.27, 0.949, 0.829, null];
  assert.deepEqual(f(article, '32.5"H x 90"W x 36"D'), right); assert.deepEqual(f(article, 'General Dimensions\n32.5"H x 90"W x 36"D', 'Box Dimensions\n23"H x 38"W x 94"L'), right);
  for (const q of ['23"H x 38"W x 94"L', 'Box Dimensions 23"H x 38"W x 94"L', '38"W x 94"L', '76.5"W x 80"D', 'Interior Frame Dimensions 76.5"W x 80"D']) assert.deepEqual(f(article, q), none, q);
  for (const head of ['Box Dimensions', 'Shipping Dimensions:', 'Package size', 'Carton', 'Box 1 of 2', 'Interior', '**Packaging**']) for (const gap of ['\n', '\n\n', ' ']) { assert.deepEqual(f(`Harper\n${head}${gap}94 x 38 x 23 in`, '94 x 38 x 23 in'), none, head); assert.deepEqual(f(`Harper\n${head}${gap}Width: 94"\nDepth: 38"`, 'Depth: 38"'), none, head); }
  assert.deepEqual(f(ikea, 'Width\n89 3/8 "', 'Depth\n37 3/8 "', 'Height\n32 5/8 "'), kivik, 'a label right above its number'); assert.deepEqual(f(ikea, 'Width 89 3/8 "', 'Depth 37 3/8 "', 'Height 32 5/8 "'), kivik); assert.deepEqual(f(ikea, 'Width\n\n89 3/8 "\n\nDepth\n\n37 3/8 "\n\nHeight\n\n32 5/8 "'), kivik);
  assert.deepEqual(f('Packaging\nWidth\n38 "\nDepth\n40 "', 'Width\n38 "', 'Depth 40 "'), none, 'the box again');
  const over = 'Measurements\n89 3/8 "\nWidth\n37 3/8 "\nDepth\n32 5/8 "\nHeight'; for (const q of ['Width\n37 3/8 "', 'Width 37 3/8 "', 'Width\n37 3/8 "\nDepth\n32 5/8 "', '89 3/8 "\nWidth']) assert.deepEqual(f(over, q), none, 'numbers above their labels: ' + q); }
{ const f = (currency_code, more = '') => { const { price, currency } = read({ currency_code }, { markdown: markdown + more }); return [price, currency]; }; // a currency the model made up
  assert.deepEqual(f('USD'), [1299, 'USD']); assert.deepEqual(f('CAD'), [null, null]); assert.deepEqual(f('CAD', '\nPrices in CAD'), [1299, 'CAD']); }
assert.equal(question(URL_).url, URL_); assert.equal(question(URL_).formats[1].type, 'json');

// partner.ts uses a TypeScript shorthand Node can't strip, so esbuild turns it into plain JavaScript first
const { build } = await import('esbuild'), out = await build({ entryPoints: [new URL('../convex/utils/partner.ts', import.meta.url).pathname], bundle: true, format: 'esm', write: false }), P = await import('data:text/javascript,' + encodeURIComponent(out.outputFiles[0].text));
const server = http.createServer((q, r) => { if (q.url === '/slow') return; if (q.url === '/text') return r.end('<html>'); r.writeHead(+q.url.slice(1), { 'content-type': 'application/json' }); r.end(q.url === '/200' ? '{"a":1}' : '{"error":"secret words from outside"}'); }); await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
const at = `http://127.0.0.1:${server.address().port}`, trouble = (path, ms = 2000) => P.post(at + path, 'key', {}, ms).then(() => 'fine', (e) => { assert(!/secret|key$/.test(e.message) || e.message === 'key'); return e.trouble; });
assert.deepEqual(await Promise.all([trouble('/200'), trouble('/slow', 150), trouble('/text'), trouble('/401'), trouble('/402'), trouble('/429'), trouble('/500'), trouble('/504')]), ['fine', 'timeout', 'error', 'key', 'money', 'busy', 'error', 'timeout']);
server.closeAllConnections(); server.close(); assert.equal(await trouble('/200'), 'offline');
console.log('page: all good');
