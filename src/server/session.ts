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
export const cookieName = (config: Config, name: string) => (config.secure ? `__Host-${name}` : name);
export const cookieOptions = (config: Config, maxAge: number) =>
  ({ httpOnly: true, secure: config.secure, sameSite: 'lax', path: '/', maxAge }) as const;

export async function startSession(config: Config, cookies: AstroCookies, visitor: Visitor): Promise<void> {
  const token = await new SignJWT({ name: visitor.name, roles: visitor.roles })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(visitor.id)
    .setIssuer(ISSUER)
    .setIssuedAt()
    .setExpirationTime(`${SESSION_SECONDS}s`)
    .sign(config.sessionSecret);
  cookies.set(cookieName(config, 'krypt'), token, cookieOptions(config, SESSION_SECONDS));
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
  cookies.delete(cookieName(config, 'krypt'), cookieOptions(config, 0));
}

// The pages that sign-in may lead back to. A list, so that no link can send a member elsewhere.
const BACK = /^\/(board\/(new\/|[1-9]\d{0,8}\/)?|claims\/|wall\/)$/;
export const backTo = (path: string | null | undefined): string | undefined => (path && BACK.test(path) ? path : undefined);
/** Where to send someone who has to sign in before they can see a page. */
export const enlistFor = (path: string) => (backTo(path) ? `/enlist/?next=${encodeURIComponent(path)}` : '/enlist/');

/** Ties the answer from Discord to the browser that asked, for ten minutes. */
export function saveAttempt(config: Config, cookies: AstroCookies, state: string, verifier: string, next?: string): void {
  cookies.set(cookieName(config, 'krypt-attempt'), `${state}.${verifier}.${next ?? ''}`, cookieOptions(config, 600));
}

/** An attempt can be used once. */
export function takeAttempt(config: Config, cookies: AstroCookies): { state: string; verifier: string; next?: string } | null {
  const name = cookieName(config, 'krypt-attempt');
  const [state, verifier, next] = (cookies.get(name)?.value ?? '').split('.');
  cookies.delete(name, cookieOptions(config, 0));
  return state && verifier ? { state, verifier, next: backTo(next) } : null;
}
