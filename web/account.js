// Signing in with WorkOS AuthKit, for "My houses". Loaded only when someone asks for it (keeps.js), or by the page WorkOS sends them back to
// (signed-in.html). WorkOS's own package does the PKCE exchange and keeps the session fresh. The state it hands back is a random word of ours,
// checked before the code is used, and never holds the way back: that has the house's link in it, and stays in this tab.
import { createClient, LoginRequiredError } from './vendor/account.js';
const WAY = 'houseos-signing-in', IN = 'houseos-signed-in', guarded = (f) => { try { return f(); } catch { return null; } };
export const wasIn = () => guarded(() => localStorage.getItem(IN)) === '1', mark = (on) => guarded(() => (on ? localStorage.setItem(IN, '1') : localStorage.removeItem(IN)));

// devMode: WorkOS's name for keeping the session in this browser's storage. Its other way is a cookie of api.workos.com, which Safari and
// Firefox don't send from another site, and a site on convex.site can't have a sign-in address of its own
function connect({ clientId, api }) {
  const a = api ? new URL(api) : null; return createClient(clientId, { devMode: true, redirectUri: new URL('signed-in.html', location.href).href, ...(a ? { apiHostname: a.hostname, port: Number(a.port), https: false } : {}) });
}
let client = null; const session = (workos) => (client ??= connect(workos).catch((e) => { client = null; throw e; }));
// The token that says who this is, or null when signed out. Throws when WorkOS can't be reached
export async function token(workos) {
  if (!wasIn()) return null; try { return await (await session(workos)).getAccessToken(); } catch (e) { if (!(e instanceof LoginRequiredError)) throw e; mark(false); client = null; return null; }
}
export async function signIn(workos) {
  const n = [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join(''), at = new URL(location.href);
  sessionStorage.setItem(WAY, JSON.stringify({ n, workos, to: at.pathname + at.search })); await (await session(workos)).signIn({ state: { n } });
}
export async function signOut(workos) { mark(false); const c = await session(workos).catch(() => null); client = null; await c?.signOut({ navigate: false }).catch(() => {}); c?.dispose(); }

// signed-in.html: { to } the page they came from, or { failed: true, to }. A code that this tab didn't ask for is thrown away unused
export async function comeBack() {
  const q = new URLSearchParams(location.search), way = guarded(() => JSON.parse(sessionStorage.getItem(WAY))), said = guarded(() => JSON.parse(q.get('state'))), to = guarded(() => { const u = new URL(way.to, location.origin); return u.origin === location.origin ? u.pathname + u.search : null; }) || '/?showroom';
  guarded(() => sessionStorage.removeItem(WAY)); if (!q.get('code') || !way?.n || said?.n !== way.n) { history.replaceState(null, '', location.pathname); return { failed: true, to }; }
  const c = await session(way.workos); if (!c.getUser()) return { failed: true, to }; mark(true); c.dispose(); return { to };
}
