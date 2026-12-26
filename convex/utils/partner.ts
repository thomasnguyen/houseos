// One call to a partner's API, with a hard time limit. Whatever goes wrong comes back as a short word from our own list: a partner's own
// error text could hold anything, so it is never stored, logged or shown.
export type Trouble = 'timeout' | 'busy' | 'key' | 'money' | 'offline' | 'error';

export class PartnerError extends Error {
  constructor(
    public trouble: Trouble,
    public status = 0,
  ) {
    super(trouble);
  }
}

export const post = (
  url: string,
  authorization: string,
  body: unknown,
  ms: number,
  cancel?: AbortSignal, // when the answer is no longer needed
) => {
  const headers = { 'content-type': 'application/json', authorization };
  return call(url, { method: 'POST', headers, body: JSON.stringify(body) }, ms, cancel);
};

export const get = (url: string, ms: number) => call(url, {}, ms);

async function call(
  url: string,
  request: RequestInit,
  ms: number,
  cancel?: AbortSignal,
): Promise<Record<string, unknown>> {
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), ms);
  const signal = cancel ? AbortSignal.any([stop.signal, cancel]) : stop.signal;
  try {
    const response = await fetch(url, { ...request, signal });
    if (!response.ok) throw new PartnerError(troubleFor(response.status), response.status);
    const answer: unknown = await response.json();
    if (!answer || typeof answer !== 'object') throw new PartnerError('error', response.status);
    return answer as Record<string, unknown>;
  } catch (e) {
    if (e instanceof PartnerError) throw e;
    if (signal.aborted) throw new PartnerError('timeout');
    throw new PartnerError(e instanceof SyntaxError ? 'error' : 'offline'); // SyntaxError: the answer wasn't JSON
  } finally {
    clearTimeout(timer);
  }
}

export function troubleFor(status: number): Trouble {
  switch (status) {
    case 408:
    case 504:
      return 'timeout';
    case 429:
    case 503:
      return 'busy';
    case 401:
    case 403:
      return 'key';
    case 402:
      return 'money';
    default:
      return 'error';
  }
}

// Logs which partner and what sort of trouble, and nothing that came from outside
export function logTrouble(partner: string, e: unknown): Trouble {
  if (!(e instanceof PartnerError)) {
    console.warn(`${partner}: error`);
    return 'error';
  }
  console.warn(`${partner}: ${e.trouble}${e.status ? ` ${e.status}` : ''}`);
  return e.trouble;
}
