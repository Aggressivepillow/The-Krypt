import type { AstroCookies } from 'astro';
import { jwtVerify, SignJWT } from 'jose';
import type { Config } from './config';
import type { Visitor } from './discord';

/**
 * A session is a signed cookie. Signing in stores nothing on the server; only the board does.
 * Roles are read from Discord at sign-in only, so a session is kept short: a role
 * taken away in Discord is gone here within a day.
 */
const SESSION_SECONDS = 24 * 60 * 60;
const ISSUER = 'the-krypt';

// Browsers accept the __Host- prefix only on a secure cookie for exactly this site.
const cookieName = (config: Config, name: string) => (config.secure ? `__Host-${name}` : name);
const options = (config: Config, maxAge: number) =>
  ({ httpOnly: true, secure: config.secure, sameSite: 'lax', path: '/', maxAge }) as const;

export async function startSession(config: Config, cookies: AstroCookies, visitor: Visitor): Promise<void> {
  const token = await new SignJWT({ name: visitor.name, roles: visitor.roles })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(visitor.id)
    .setIssuer(ISSUER)
    .setIssuedAt()
    .setExpirationTime(`${SESSION_SECONDS}s`)
    .sign(config.sessionSecret);
  cookies.set(cookieName(config, 'krypt'), token, options(config, SESSION_SECONDS));
}

export async function readSession(config: Config | null, cookies: AstroCookies): Promise<Visitor | null> {
  const token = config && cookies.get(cookieName(config, 'krypt'))?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, config.sessionSecret, {
      algorithms: ['HS256'], issuer: ISSUER, requiredClaims: ['exp', 'sub'],
    });
    const { sub: id, name, roles } = payload;
    if (!id || typeof name !== 'string' || !Array.isArray(roles)) return null;
    return { id, name, roles: roles.map(String) };
  } catch {
    return null; // Expired or altered: treat the visitor as signed out.
  }
}

export function endSession(config: Config, cookies: AstroCookies): void {
  cookies.delete(cookieName(config, 'krypt'), options(config, 0));
}

/** Ties the answer from Discord to the browser that asked, for ten minutes. */
export function saveAttempt(config: Config, cookies: AstroCookies, state: string, verifier: string): void {
  cookies.set(cookieName(config, 'krypt-attempt'), `${state}.${verifier}`, options(config, 600));
}

/** An attempt can be used once. */
export function takeAttempt(config: Config, cookies: AstroCookies): { state: string; verifier: string } | null {
  const name = cookieName(config, 'krypt-attempt');
  const [state, verifier] = (cookies.get(name)?.value ?? '').split('.');
  cookies.delete(name, options(config, 0));
  return state && verifier ? { state, verifier } : null;
}
