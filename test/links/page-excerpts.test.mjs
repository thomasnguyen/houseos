// Short excerpts independently checked on shop pages on 24–25 December 2026.
// This is a parser regression check on shortened text, not a hold-out, a Firecrawl
// request, or a live end-to-end accuracy test. The first case was found after the earlier tests.
import assert from 'node:assert/strict';
import { readAnswer } from '../../convex/utils/page.ts';

const cases = [
  {
    // On the retailer page this is a per-chair price, but chairs must be purchased in pairs.
    url: 'https://www.article.com/product/23450/morton-dining-chair-black',
    title: 'Morton Dining Chair - Black | Article', kind: 'chair',
    markdown: '# Morton Dining Chair - Black\n\n$199\n\nChairs are sold and shipped in pairs. Price is shown per chair.\n\nGeneral Dimensions\n\n29.75"H x 21.25"W x 21.5"D',
    expected: { w: .54, d: .546, h: .756, price: null, currency: null, priceIssue: 'set' },
  },
  {
    url: 'https://www.ikea.com/us/en/p/mannarp-3-seat-sofa-saxemara-gray-beige-s89604049/',
    title: 'MANNARP 3-seat sofa, Saxemara gray-beige - IKEA', kind: 'sofa',
    markdown: '# MANNARP 3-seat sofa, Saxemara gray-beige\n\n$499.00\n\nMeasurements\n\nArmrest height 25 5/8 "\nArmrest width 3 7/8 "\nDepth 37 3/8 "\nHeight under furniture 6 1/4 "\nBackrest height 29 7/8 "\nHeight including back cushions 37 3/4 "\nSeat depth 19 5/8 "\nSeat height 17 3/4 "\nSeat width 70 1/8 "\nWidth 78 "\n\nPackaging\n\nWidth: 30 1/2 "\nHeight: 16 1/4 "\nLength: 75 1/2 "',
    expected: { w: 1.981, d: .949, h: .959, price: 499, currency: 'USD' },
  },
  {
    url: 'https://www.article.com/product/30716/isla-47-25-travertine-coffee-table-smoked-oak',
    title: 'Isla 47.25" Travertine Coffee Table - Smoked Oak | Article', kind: 'coffee table',
    markdown: '## Isla 47.25" Travertine Coffee Table - Smoked Oak\n\n$899\n\nGeneral Dimensions\n\n15"H x 47.25"W x 26.75"D\n\nBox Dimensions\n\n48"H x 25"W x 16"L',
    expected: { w: 1.2, d: .679, h: .381, price: 899, currency: 'USD' },
  },
  {
    // Selected SKU 32695 showed $1,998 for the set, alongside an Individual option.
    // Short transcription of the rendered page, not the original Firecrawl response.
    url: 'https://www.westelm.com/products/austin-swivel-armchair-h2232/?sku=32695',
    title: 'Austin Swivel Armchair | West Elm', kind: 'armchair',
    markdown: '# Austin Swivel Armchair\n\n$1,998\n\nQuantity\n\nIndividual\n\nSet of 2\n\nYour Selection Summary\n\nQuantity: Set of 2',
    expected: { price: null, currency: null },
  },
];
for (const { url, title, kind, markdown, expected } of cases) {
  const result = readAnswer({ markdown, json: { is_furniture_product: true, kind }, metadata: { title, statusCode: 200 } }, url, null);
  assert(result, title);
  for (const [key, value] of Object.entries(expected)) assert.equal(result[key], value, `${title}: ${key}`);
}
console.log('shop excerpts: previously used products and a mandatory-pair case checked; no network or Firecrawl used');
