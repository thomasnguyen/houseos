// Which links we open: a shop's public https page, and nothing on somebody's own network. Tested in test/page.test.mjs.
const HOME = /(^|\.)(localhost|local|internal|intranet|lan|home|corp|test|example|invalid|onion|arpa)$/;
// A public https page, without the parts that only track people. null: we won't open it.
export function cleanUrl(raw: string): { url: string; shop: string } | null {
  if (raw.length > 2000) return null;
  let u: URL; try { u = new URL(raw.trim()); } catch { return null; }
  const host = u.hostname.toLowerCase().replace(/\.$/, '');
  if (u.protocol !== 'https:' || u.username || u.password || u.port || !/^[a-z0-9.-]+\.[a-z][a-z0-9-]+$/.test(host) || HOME.test(host)) return null; // no IP address ends in a letter
  for (const k of [...u.searchParams.keys()]) if (/^(utm_.*|gclid|gbraid|wbraid|fbclid|msclkid|mc_[ce]id|_ga|srsltid|ref)$/i.test(k)) u.searchParams.delete(k);
  u.hash = ''; return { url: u.href, shop: host.replace(/^www\d?\./, '') };
}
