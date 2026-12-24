// Errors to Sentry, only when the server gives an address for them, and cleaned first. What leaves the browser is rebuilt from a short list of
// fields: the kind of error, its cleaned sentence and where in our code it happened. A house's link, what someone asked for, a shop's link and
// the ids of people and pieces are not among them, and are cut out of the sentence too. No breadcrumbs, no page address, no replay.
const secret = new Set();
export function hush(...words) { for (const w of words) { const t = String(w ?? '').trim(); if (t.length < 4) continue; if (secret.size > 300) secret.delete(secret.values().next().value); secret.add(t); } }
export function scrub(v) {
  let t = String(v ?? '').slice(0, 2000); for (const w of [...secret].sort((a, b) => b.length - a.length)) for (const f of [w, encodeURIComponent(w), JSON.stringify(w).slice(1, -1)]) t = t.split(f).join('[cut]');
  return t.replace(/\b(?:https?|wss?|blob|data):[^\s"'<>)]+/gi, '[address]').replace(/([?&#][\w-]+=)[^\s&"'<>)]+/g, '$1[cut]').replace(/(["'“‘`])(?:(?!\1)[^\n]){3,}?(["'”’`])/g, '$1[cut]$2').replace(/\b(?=[\w-]*\d)[\w-]{12,}\b/g, '[id]').replace(/\b[\w.+-]+@[\w-]+\.[\w.]+\b/g, '[mail]').slice(0, 300);
}
const file = (f) => { const m = /([\w.-]+\.m?js)(?:[?#:].*)?$/.exec(String(f || '')); return m ? 'app:///' + m[1] : 'app:///page'; };
export function clean(e) { // a new event with only what is named here, whatever the library or an integration put in
  if (!e || e.type) return null; const err = (e.exception?.values || []).slice(0, 3).map((x) => ({ type: scrub(x.type).slice(0, 60), value: scrub(x.value), stacktrace: { frames: (x.stacktrace?.frames || []).slice(-30).map((f) => ({ filename: file(f.filename), function: scrub(f.function).slice(0, 80), lineno: f.lineno, colno: f.colno, in_app: true })) } }));
  if (!err.length && !e.message) return null; return { event_id: e.event_id, timestamp: e.timestamp, platform: 'javascript', level: e.level || 'error', environment: e.environment, ...(err.length ? { exception: { values: err } } : { message: scrub(e.message) }), tags: { screen: innerWidth <= 720 ? 'phone' : 'wide' } };
}
let lib = null; export function begin(sentry, dsn) {
  if (lib || !dsn || !/^https:\/\//.test(dsn)) return; lib = sentry;
  sentry.init({ dsn, environment: ['localhost', '127.0.0.1'].includes(location.hostname) ? 'local' : 'live', defaultIntegrations: false, integrations: [], dataCollection: { userInfo: false, cookies: false, httpHeaders: false, httpBodies: [], urlQueryParams: false, stackFrameVariables: false, frameContextLines: 0 }, /* userInfo false: Sentry is told never to work out an IP address. This version ignores sendDefaultPii */ sendClientReports: false, tracesSampleRate: 0, maxBreadcrumbs: 0, beforeBreadcrumb: () => null, beforeSend: clean, beforeSendTransaction: () => null });
  addEventListener('error', (e) => { if (e.error) sentry.captureException(e.error); }); addEventListener('unhandledrejection', (e) => sentry.captureException(e.reason instanceof Error ? e.reason : new Error('A promise was refused')));
}
export const report = (e) => lib?.captureException(e instanceof Error ? e : new Error(String(e)));
