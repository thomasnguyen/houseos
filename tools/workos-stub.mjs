// Stands in for WorkOS AuthKit in played tools: the sign-in page, the code exchange with its PKCE check, the public keys and the tokens. It
// follows WorkOS's published reference. What passes against it says nothing about WorkOS itself.
import { createHash } from 'node:crypto'
import http from 'node:http'
import { SignJWT, exportJWK, generateKeyPair } from 'jose'

export const CLIENT = 'client_standin0000000000000001'
export async function fakeWorkOS() {
  const [good, other] = await Promise.all([generateKeyPair('RS256'), generateKeyPair('RS256')]), jwk = { ...(await exportJWK(good.publicKey)), kid: 'k1', alg: 'RS256', use: 'sig' }, codes = new Map(), sessions = new Map(), log = []; let base = '', n = 0
  const me = { user: 'user_standin_ann', down: false, refuse: false }
  const issuer = () => `${base}/user_management/${CLIENT}`
  // more: what to change in a good token. key: 'other' signs with a key WorkOS doesn't know
  const token = (sub, { key, ends = '5m', ...more } = {}) => new SignJWT({ client_id: CLIENT, sid: 'session_standin', ...more }).setProtectedHeader({ alg: 'RS256', kid: 'k1' }).setSubject(sub).setIssuedAt().setIssuer(more.iss || issuer()).setExpirationTime(ends).sign(key === 'other' ? other.privateKey : good.privateKey)
  const server = http.createServer(async (q, r) => {
    let raw = ''; for await (const d of q) raw += d; const u = new URL(q.url, base), send = (code, o) => { r.writeHead(code, { 'content-type': 'application/json', 'access-control-allow-origin': q.headers.origin || '*', 'access-control-allow-headers': 'content-type' }); r.end(o ? JSON.stringify(o) : '') }; log.push({ method: q.method, path: u.pathname, search: u.search, raw })
    if (q.method === 'OPTIONS') return send(204); if (me.down) return send(503, { error: 'LEAK-ME from outside' })
    if (u.pathname === `/sso/jwks/${CLIENT}`) return send(200, { keys: [jwk] })
    if (u.pathname === `/user_management/${CLIENT}/.well-known/openid-configuration`) return send(200, { issuer: issuer(), jwks_uri: `${base}/sso/jwks/${CLIENT}` })
    if (u.pathname === '/user_management/authorize') { const p = u.searchParams, to = new URL(p.get('redirect_uri')); if (me.refuse) to.searchParams.set('error', 'access_denied'); else { const code = 'code_' + ++n; codes.set(code, { challenge: p.get('code_challenge'), method: p.get('code_challenge_method'), user: me.user }); to.searchParams.set('code', code) } if (p.get('state')) to.searchParams.set('state', p.get('state')); r.writeHead(302, { location: to.href }); return r.end() }
    if (u.pathname === '/user_management/authenticate') {
      const b = JSON.parse(raw || '{}'); let user = null
      if (b.grant_type === 'authorization_code') { const c = codes.get(b.code); codes.delete(b.code); if (c?.method === 'S256' && createHash('sha256').update(b.code_verifier || '').digest('base64url') === c.challenge) user = c.user } else { user = sessions.get(b.refresh_token); sessions.delete(b.refresh_token) }
      if (!user || b.client_id !== CLIENT) return send(400, { error: 'invalid_grant', error_description: 'refused' }); const refresh = 'refresh_' + ++n; sessions.set(refresh, user)
      return send(200, { user: { object: 'user', id: user, email: 'ann@private.example', email_verified: true, first_name: 'Ann', last_name: 'Private', profile_picture_url: null, created_at: '2026-12-26T00:00:00Z', updated_at: '2026-12-26T00:00:00Z' }, access_token: await token(user), refresh_token: refresh, authentication_method: 'Password' })
    }
    if (u.pathname === '/user_management/sessions/logout') return send(200, {})
    send(404, {})
  })
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok)); base = `http://127.0.0.1:${server.address().port}`
  return { base, me, token, log, stop() { server.closeAllConnections(); server.close() } }
}
