// Reads a price out of words copied from a shop's page. Pure functions, tested in test/sizes.test.mjs.
// An amount counts only when there is exactly one, and only when it is plain which money it is in.
import { toNumber } from './numbers.ts';

type Price = { price: number | null; currency: string | null };
const NONE: Price = { price: null, currency: null };

const MONTHLY_OR_FROM = /per month|\/\s?mo\b|monthly|a month|\bfrom\b|starting at|deposit/i; // not what the piece costs
// A negative amount can be a discount or credit, never the item's price. Do not turn it positive by dropping its sign.
const NEGATIVE_AMOUNT =
  /(?:^|[\s(:=])(?:[-−]\s*(?:(?:[A-Z]{2,3})\s*)?[$£€¥₹]?\s*\d|(?:(?:[A-Z]{2,3})\s*)?[$£€¥₹]\s*[-−]\s*\d)/i;
const AMOUNT = /(?<![\d.,])(\d{1,3}(?:[ ,.']\d{3})+(?:[.,]\d{1,2})?|\d+(?:[.,]\d{1,2})?)(?![\d]|\s?%)/g;
// Only an explicitly labelled former price can be ignored when more than one amount is present.
const OLD_BEFORE =
  /\b(?:was|reg(?:ular)?|list|orig(?:inal)?(?:ly)?|compare at|rrp|msrp)\b\.?\s*(?:price\s*)?:?\s*(?:[A-Z]{2,3}\s*)?[$£€¥₹]?\s*$/i;
const TOO_MUCH = 1e6;

// `text`: the words around a price. `url`: the page's address. `code`: the currency code the page gives, if any.
export function readPrice(text: string, url: string, code?: string | null): Price {
  const words = text.replace(/\u00a0|\u202f/g, ' ');
  if (MONTHLY_OR_FROM.test(words) || NEGATIVE_AMOUNT.test(words)) return NONE;
  const currency = currencyOf(words, url, code ?? '');
  if (!currency) return NONE;

  const amounts = [...words.matchAll(AMOUNT)].map((m) => ({
    value: toNumber(m[1], true),
    start: m.index,
    end: m.index + m[0].length,
  }));
  // A sale or current price can itself be a range. Do not pick its first endpoint as the price of this piece.
  const isRange = amounts.some((a, i) => i > 0 && RANGE_MARK.test(words.slice(amounts[i - 1].end, a.start)));
  if (isRange) return NONE;

  const current = amounts.filter(
    (a, i) => !OLD_BEFORE.test(words.slice(i ? amounts[i - 1].end : 0, a.start)),
  );
  const different = new Set(current.map((a) => a.value));
  const price = different.size === 1 ? current[0].value : null;
  if (price == null || price <= 0 || price >= TOO_MUCH) return NONE;
  return { price: Math.round(price * 100) / 100, currency };
}

// What stands between the two ends of a range: "- $", "to USD "
const RANGE_MARK =
  /^\s*(?:-|–|—|to)\s*(?:(?:US|CA|AU|NZ|HK|MX|S)?\s?[$£€¥₹]|(?:USD|CAD|AUD|NZD|GBP|EUR)\s*)?\s*$/i;

// ---------- which money it is ----------
const CODES = 'USD CAD AUD NZD GBP EUR SEK NOK DKK CHF JPY INR SGD HKD MXN PLN'.split(' ');
// Other recognised currency codes cannot be inferred from a generic $ or ¥ sign.
// They are deliberately withheld until their currency is supported.
const OTHER_MONEY =
  'AED AFN ALL AMD ANG AOA ARS AWG AZN BAM BBD BDT BGN BHD BIF BMD BND BOB BRL BSD BTN BWP BYN BZD CDF CLP CNY COP CRC CUC CUP CVE CZK DJF DOP DZD EGP ERN ETB FJD FKP GEL GHS GIP GMD GNF GTQ GYD HNL HRK HTG HUF IDR ILS IQD IRR ISK JMD JOD KES KGS KHR KMF KPW KRW KWD KYD KZT LAK LBP LKR LRD LSL LYD MAD MDL MGA MKD MMK MNT MOP MRU MUR MVR MWK MYR MZN NAD NGN NIO NPR OMR PAB PEN PGK PHP PKR PYG QAR RON RSD RUB RWF SAR SBD SCR SDG SHP SLE SLL SOS SRD SSP STN SVC SYP SZL THB TJS TMT TND TOP TRY TTD TWD TZS UAH UGX UYU UZS VES VND VUV WST XAF XCD XCG XDR XOF XPF XSU YER ZAR ZMW ZWG ZWL'.split(
    ' ',
  );
const OTHER_CODE = new RegExp(
  `(?:\\b(?:${OTHER_MONEY.join('|')})\\b\\s*\\(?\\s*[$£€¥₹]?\\s*\\d|\\d\\s*(?:${OTHER_MONEY.join('|')})\\b)`,
  'i',
);

const DOLLAR_SIGNS: [RegExp, string][] = [
  [/\bUS\s?\$|\$\s?US\b/i, 'USD'],
  [/\b(?:CA|C)\s?\$|\$\s?CA\b/i, 'CAD'],
  [/\b(?:AU|A)\s?\$/i, 'AUD'],
  [/\bNZ\s?\$/i, 'NZD'],
  [/\bHK\s?\$/i, 'HKD'],
  [/\bS\s?\$/, 'SGD'],
  [/\bMX\s?\$/i, 'MXN'],
];
// A country in the page's address
const COUNTRIES: [RegExp, string][] = [
  [/\.ca$|\/(en|fr)[-_]ca(\/|$)|\/ca\/(en|fr)(\/|$)/i, 'CAD'],
  [/\.au$|\/(en[-_])?au(\/|$)/i, 'AUD'],
  [/\.nz$|\/(en[-_])?nz(\/|$)/i, 'NZD'],
  [/\.sg$|\/(en[-_])?sg(\/|$)/i, 'SGD'],
  [/\.hk$/i, 'HKD'],
  [/\.mx$|\/(es[-_])?mx(\/|$)/i, 'MXN'],
];
// Endings that shops all over the world use. Any other one of two letters is a country, whose "$" may be another money than ours.
const ANYWHERE = /(^|\.)(?!com?\.)[a-z0-9-]+\.(us|co|io|ai|me|tv|shop|store|[a-z]{3,})$/;

function currencyOf(words: string, url: string, code: string): string | null {
  if (OTHER_CODE.test(words)) return null;
  const named = CODES.filter((c) => new RegExp(`\\b${c}\\b`, 'i').test(words));
  if (named.length > 1) return null; // conflicting currency codes on the price line
  const said = named[0];
  if (said) {
    const signedDollar = DOLLAR_SIGNS.find(([pattern]) => pattern.test(words))?.[1];
    if (signedDollar && signedDollar !== said) return null;
    if (words.includes('$') && !['USD', 'CAD', 'AUD', 'NZD', 'SGD', 'HKD', 'MXN'].includes(said)) return null;
    if (
      (words.includes('£') && said !== 'GBP') ||
      (words.includes('€') && said !== 'EUR') ||
      (words.includes('₹') && said !== 'INR') ||
      (words.includes('¥') && said !== 'JPY')
    )
      return null;
    return said;
  }
  const given = CODES.find((c) => c === code.toUpperCase());
  if (!given && /^[a-z]{3}$/i.test(code)) return null; // the page names a money we don't know, so its "$" isn't one of ours

  const currency = (words.includes('$') && dollarsOf(words, url, given)) || bySign(words, url, given);
  if (!currency) return null;
  // Any dollar may stand beside another code; any other sign has to agree with it
  const disagrees = given && !currency.endsWith('D') && currency !== given;
  return disagrees ? null : currency;
}

// Whose dollars a "$" stands for. null: it isn't plain.
function dollarsOf(words: string, url: string, given?: string): string | null {
  const signed = DOLLAR_SIGNS.find(([pattern]) => pattern.test(words));
  if (signed) return signed[1];
  if (given) return /D$|MXN/.test(given) ? given : null;
  const address = parse(url);
  if (!address) return null;
  const { hostname, pathname } = address;
  const country = COUNTRIES.find(([pattern]) => pattern.test(hostname) || pattern.test(pathname));
  if (country) return country[1];
  return ANYWHERE.test(hostname) ? 'USD' : null;
}

function bySign(words: string, url: string, given?: string): string | null {
  if (words.includes('£')) return 'GBP';
  if (words.includes('€')) return 'EUR';
  if (words.includes('₹')) return 'INR';
  if (given && /\bkr\b/i.test(words) && /SEK|NOK|DKK/.test(given)) return given; // three countries write "kr"
  const isJapanese = given === 'JPY' || /^https?:\/\/[^/]+\.jp(\/|$)/i.test(url);
  return words.includes('¥') && isJapanese ? 'JPY' : null; // China writes "¥" too
}

function parse(url: string): URL | null {
  try {
    return new URL(url);
  } catch {
    return null;
  }
}
