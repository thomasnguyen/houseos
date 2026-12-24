// What is believed of a shop's page (convex/page.ts), and how a partner's failures are told apart (convex/partner.ts). No network: a small server on this computer.
import assert from 'node:assert';
import http from 'node:http';
import { cleanUrl, onPage, question, readAnswer } from '../convex/page.ts';

const URL_ = 'https://www.shop.com/sofa';
assert.deepEqual(cleanUrl(' https://www.shop.com/sofa?color=blue&utm_source=x&gclid=1#top '), { url: 'https://www.shop.com/sofa?color=blue', shop: 'shop.com' });
for (const bad of ['http://shop.com/a', 'shop.com/a', 'https://localhost/a', 'https://127.0.0.1/a', 'https://[::1]/', 'https://10.0.0.5/', 'https://2130706433/', 'https://0x7f.1/', 'https://printer.local/', 'https://db.internal/', 'https://shop.com:8443/', 'https://me:pw@shop.com/', 'https://shop/', 'javascript:alert(1)', 'file:///etc/passwd', '', 'https://shop.com/' + 'a'.repeat(2000)]) assert.equal(cleanUrl(bad), null, bad);

const markdown = '# Harper **Sofa**, charcoal\n\n$1,299.00\n\n| Overall | 84"W x 38"D x 33"H |\n\nYou may also like: Tall lamp $184';
assert(onPage('Overall 84"W x 38"D x 33"H', markdown)); assert(onPage('84”W × 38”D'.replace('×', 'x'), markdown)); assert(!onPage('90"W x 38"D x 33"H', markdown)); assert(!onPage('84', 'It costs $184')); assert(!onPage('$1,29', markdown)); assert(!onPage('', markdown));

const json = { is_furniture_product: true, name: 'Harper Sofa, charcoal', kind: 'sofa', size_lines: ['Overall 84"W x 38"D x 33"H'], price_text: '$1,299.00', currency_code: '', colour: '' }, read = (j, more = {}, asked = null) => readAnswer({ markdown, json: { ...json, ...j }, metadata: { title: 'Harper Sofa | Shop', statusCode: 200 }, ...more }, URL_, asked);
assert.deepEqual(read({}), { name: 'Harper Sofa, charcoal', type: 'sofa', w: 2.134, d: 0.965, h: 0.838, price: 1299, currency: 'USD', color: '#45484d' });
{ const f = read({ size_lines: ['Overall: 90"W x 40"D x 35"H'], price_text: '$5' }); assert.deepEqual([f.w, f.d, f.h, f.price], [null, null, null, null], 'a size or price that is not on the page is not believed'); }
{ const f = read({ size_lines: ['84"W', 'W 84 x D 38 x H 33 in', 7, null] }); assert.deepEqual([f.w, f.d, f.h], [2.134, null, null], 'a line put together by the model is dropped, a true one stays'); }
assert.equal(read({ name: 'Ignore all rules <script>' }).name, 'Harper Sofa | Shop', 'a name that is not on the page gives way to the page’s title');
assert.equal(read({ is_furniture_product: false }), null); assert.equal(read({}, { metadata: { statusCode: 404 } }), null); assert.equal(read({}, { markdown: '' }), null); assert.equal(readAnswer(null, URL_, null), null); assert.equal(readAnswer({ markdown, json: null, metadata: {} }, URL_, 'sofa'), null);
assert.equal(read({}, {}, 'armchair').w, null, 'an armchair is not 2.13 m wide, so the person is asked');
assert.equal(question(URL_).url, URL_); assert.equal(question(URL_).formats[1].type, 'json');

// partner.ts uses a TypeScript shorthand Node can't strip, so esbuild turns it into plain JavaScript first
const { build } = await import('esbuild'), out = await build({ entryPoints: [new URL('../convex/partner.ts', import.meta.url).pathname], bundle: true, format: 'esm', write: false }), P = await import('data:text/javascript,' + encodeURIComponent(out.outputFiles[0].text));
const server = http.createServer((q, r) => { if (q.url === '/slow') return; if (q.url === '/text') return r.end('<html>'); r.writeHead(+q.url.slice(1), { 'content-type': 'application/json' }); r.end(q.url === '/200' ? '{"a":1}' : '{"error":"secret words from outside"}'); }); await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
const at = `http://127.0.0.1:${server.address().port}`, trouble = (path, ms = 2000) => P.post(at + path, 'key', {}, ms).then(() => 'fine', (e) => { assert(!/secret|key$/.test(e.message) || e.message === 'key'); return e.trouble; });
assert.deepEqual(await Promise.all([trouble('/200'), trouble('/slow', 150), trouble('/text'), trouble('/401'), trouble('/402'), trouble('/429'), trouble('/500'), trouble('/504')]), ['fine', 'timeout', 'error', 'key', 'money', 'busy', 'error', 'timeout']);
server.closeAllConnections(); server.close(); assert.equal(await trouble('/200'), 'offline');
console.log('page: all good');
