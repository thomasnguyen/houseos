// Numbers as shops write them. Pure functions, tested in test/sizes.test.mjs.

const FRACTIONS: Record<string, number> = {
  '½': 1 / 2,
  '¼': 1 / 4,
  '¾': 3 / 4,
  '⅛': 1 / 8,
  '⅜': 3 / 8,
  '⅝': 5 / 8,
  '⅞': 7 / 8,
  '⅓': 1 / 3,
  '⅔': 2 / 3,
};

// The pattern of a number: "84", "37.5", "1,299.00", "37 3/8", "37 ½"
export const NUMBER = String.raw`\d+(?:[.,]\d+)*(?:[\s-]+\d{1,2}\/\d{1,2}(?!\d)|\s*[½¼¾⅛⅜⅝⅞⅓⅔])?`;

// "1,299.00", "1.299,00", "1 299" and "37 3/8" → a number. `thousands`: does a lone comma or dot before three digits mark thousands?
export function toNumber(raw: string, thousands = false): number {
  let fraction = 0;
  const digits = raw
    .replace(/[\s-]+(\d+)\/(\d+)$/, (_, top, bottom) => {
      fraction = +bottom ? +top / +bottom : NaN;
      return '';
    })
    .replace(/\s*([½¼¾⅛⅜⅝⅞⅓⅔])$/, (_, sign) => {
      fraction = FRACTIONS[sign];
      return '';
    })
    .replace(/[\s\u00a0']/g, '');

  const last = Math.max(digits.lastIndexOf(','), digits.lastIndexOf('.'));
  if (!lastMarkIsDecimal(digits, last, thousands)) return +digits.replace(/[.,]/g, '') + fraction;
  const whole = digits.slice(0, last).replace(/[.,]/g, '');
  return +`${whole}.${digits.slice(last + 1)}` + fraction;
}

function lastMarkIsDecimal(digits: string, last: number, thousands: boolean) {
  const marks = digits.match(/[.,]/g) ?? [];
  if (new Set(marks).size > 1) return true; // both kinds: "1,299.00" or "1.299,00"
  if (marks.length !== 1) return false;
  const threeFollow = digits.length - last - 1 === 3;
  return !(threeFollow && thousands && !digits.startsWith('0'));
}
