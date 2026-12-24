// Which links we open: a shop's public https page, and nothing on somebody's own network. Tested in test/page.test.mjs.
const PRIVATE = /(^|\.)(localhost|local|internal|intranet|lan|home|corp|test|example|invalid|onion|arpa)$/;
const PUBLIC_NAME = /^[a-z0-9.-]+\.[a-z][a-z0-9-]+$/; // ends in a letter's word, which no IP address does
const TRACKING = /^(utm_.*|gclid|gbraid|wbraid|fbclid|msclkid|mc_[ce]id|_ga|srsltid|ref)$/i;
const LONGEST = 2000;

// A public https page, without the parts that only track people. null: we won't open it.
export function cleanUrl(raw: string): { url: string; shop: string } | null {
  const url = raw.length > LONGEST ? null : parse(raw.trim());
  if (!url || url.protocol !== 'https:' || url.username || url.password || url.port) return null;
  const host = url.hostname.toLowerCase().replace(/\.$/, '');
  if (!PUBLIC_NAME.test(host) || PRIVATE.test(host)) return null;

  for (const key of [...url.searchParams.keys()]) {
    if (TRACKING.test(key)) url.searchParams.delete(key);
  }
  url.hash = '';
  return { url: url.href, shop: host.replace(/^www\d?\./, '') };
}

function parse(text: string): URL | null {
  try {
    return new URL(text);
  } catch {
    return null;
  }
}
