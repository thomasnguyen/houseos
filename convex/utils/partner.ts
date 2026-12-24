// One call to a partner's API, with a hard time limit. Whatever goes wrong comes back as a short word from our own list: a partner's own
// error text could hold anything, so it is never stored, logged or shown.
export type Trouble = 'timeout' | 'busy' | 'key' | 'money' | 'offline' | 'error';
export class PartnerError extends Error { constructor(public trouble: Trouble, public status = 0) { super(trouble); } }

export async function post(url: string, authorization: string, body: unknown, ms: number): Promise<Record<string, unknown>> {
  const stop = new AbortController(), timer = setTimeout(() => stop.abort(), ms);
  try {
    const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', authorization }, body: JSON.stringify(body), signal: stop.signal });
    if (!r.ok) throw new PartnerError(r.status === 408 || r.status === 504 ? 'timeout' : r.status === 429 || r.status === 503 ? 'busy' : r.status === 401 || r.status === 403 ? 'key' : r.status === 402 ? 'money' : 'error', r.status);
    const j: unknown = await r.json(); if (!j || typeof j !== 'object') throw new PartnerError('error', r.status);
    return j as Record<string, unknown>;
  } catch (e) {
    throw e instanceof PartnerError ? e : new PartnerError(stop.signal.aborted ? 'timeout' : e instanceof SyntaxError ? 'error' : 'offline');
  } finally { clearTimeout(timer); }
}
// For the log: which partner and what sort of trouble, nothing that came from outside.
export function logTrouble(partner: string, e: unknown): Trouble { const t = e instanceof PartnerError ? e.trouble : 'error'; console.warn(`${partner}: ${t}${e instanceof PartnerError && e.status ? ` ${e.status}` : ''}`); return t; }
