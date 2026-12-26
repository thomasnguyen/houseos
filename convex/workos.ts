// WorkOS AuthKit: who is signed in. The browser signs in with WorkOS's own package (web/account.js) and sends the access token it was given.
// Nothing in a token is believed until its signature has been checked with WorkOS's public keys, and who issued it, for which app and until when.
// This is done here and not in an auth.config.ts, because Convex refuses a deploy whose auth.config.ts reads a variable that is not set, and
// signing in has to stay optional.
import { createLocalJWKSet, errors, jwtVerify, type JSONWebKeySet } from 'jose';
import { env } from './_generated/server';
import { PartnerError, get } from './utils/partner';

const PATIENCE = 5_000; // ms, for each of the two addresses
const LONGEST = 8_000; // characters of a token

export const hasAccounts = () => !!env.WORKOS_CLIENT_ID;

// WorkOS's id for the person, or null when the token is not good. Throws a PartnerError when WorkOS can't be asked for its keys.
export async function userOf(token: string): Promise<string | null> {
  const clientId = env.WORKOS_CLIENT_ID;
  if (!clientId || token.length > LONGEST || token.split('.').length !== 3) return null;
  const workos = env.WORKOS_BASE_URL || 'https://api.workos.com';
  // WorkOS says itself who signs for this app, and where the keys are. An older kind of environment signs as the plain address
  const about = await get(`${workos}/user_management/${clientId}/.well-known/openid-configuration`, PATIENCE);
  const keys = await get(`${workos}/sso/jwks/${clientId}`, PATIENCE);
  if (typeof about.issuer !== 'string' || !Array.isArray(keys.keys)) throw new PartnerError('error');
  try {
    const { payload } = await jwtVerify(token, createLocalJWKSet(keys as unknown as JSONWebKeySet), {
      algorithms: ['RS256'],
      issuer: [about.issuer, workos, `${workos}/`],
      requiredClaims: ['sub', 'exp'],
    });
    return payload.client_id === clientId && payload.sub ? payload.sub : null;
  } catch (e) {
    if (e instanceof errors.JOSEError) return null;
    throw e;
  }
}
