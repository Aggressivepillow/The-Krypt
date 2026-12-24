import type { Config } from './config';
import { cleanText } from './text';

/** Discord sign-in with an authorization code and PKCE. */

const base64url = (bytes: Uint8Array) => Buffer.from(bytes).toString('base64url');
export const randomToken = () => base64url(crypto.getRandomValues(new Uint8Array(32)));

const redirectUri = (config: Config) => `${config.siteUrl}/auth/callback`;

export async function authorizeUrl(config: Config, state: string, verifier: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
  const url = new URL('/oauth2/authorize', config.discordUrl);
  url.search = new URLSearchParams({
    response_type: 'code',
    client_id: config.clientId,
    redirect_uri: redirectUri(config),
    scope: config.server ? 'identify guilds.members.read' : 'identify',
    state,
    code_challenge: base64url(new Uint8Array(digest)),
    code_challenge_method: 'S256',
  }).toString();
  return url.href;
}

const call = (config: Config, path: string, init: RequestInit) =>
  fetch(new URL(path, config.discordUrl), { ...init, redirect: 'error', signal: AbortSignal.timeout(8000) });

const post = (config: Config, path: string, body: Record<string, string>) =>
  call(config, path, {
    method: 'POST',
    headers: { authorization: `Basic ${Buffer.from(`${config.clientId}:${config.clientSecret}`).toString('base64')}` },
    body: new URLSearchParams(body),
  });

async function readJson(response: Response, what: string): Promise<Record<string, unknown>> {
  // The status is enough to find a fault. The body could hold a token, so it is never logged.
  if (!response.ok) throw new Error(`Discord answered ${response.status} to the ${what} request`);
  return (await response.json()) as Record<string, unknown>;
}

export interface Visitor { id: string; name: string; roles: string[] }

/** A member as the Krypt knows them, from what Discord says about the account and its place in the server. */
export function visitorFrom(config: Config, user: Record<string, unknown>, member?: Record<string, unknown>): Visitor {
  // A nickname in the server wins, so that members can go by their Star Citizen name here.
  const name = member?.nick || user.global_name || user.username;
  if (typeof name !== 'string') throw new Error('Discord sent no user name');
  if (typeof user.id !== 'string') throw new Error('Discord sent no user ID');
  const held = Array.isArray(member?.roles) ? member.roles : [];
  const roles = [...new Set(held.flatMap((id) => config.server?.roles.get(String(id)) ?? []))];
  // A name of invisible characters would leave a gap where the board says who someone is.
  // Cut by character, so that an emoji at the end is not left in halves.
  const shown = [...cleanText(name).replace(/\s+/g, ' ')].slice(0, 64).join('') || String(user.username);
  return { id: user.id, name: shown, roles };
}

export async function identify(config: Config, code: string, verifier: string): Promise<Visitor> {
  const token = (await readJson(
    await post(config, '/api/oauth2/token', {
      grant_type: 'authorization_code',
      code,
      redirect_uri: redirectUri(config),
      code_verifier: verifier,
    }),
    'token',
  )).access_token;
  if (typeof token !== 'string') throw new Error('Discord sent no access token');

  try {
    const headers = { authorization: `Bearer ${token}` };
    const user = await readJson(await call(config, '/api/v10/users/@me', { headers }), 'user');

    let member: Record<string, unknown> | undefined;
    if (config.server) {
      const response = await call(config, `/api/v10/users/@me/guilds/${config.server.id}/member`, { headers });
      // 404 means that the visitor is not in the server, which is allowed.
      if (response.status !== 404) {
        member = await readJson(response, 'member');
        if (!Array.isArray(member.roles)) throw new Error('Discord sent no role list');
      }
    }
    return visitorFrom(config, user, member);
  } finally {
    // The token has done its job. Sign-in still counts if Discord fails to revoke it.
    await post(config, '/api/oauth2/token/revoke', { token, token_type_hint: 'access_token' })
      .then((r) => { if (!r.ok) console.error(`Discord answered ${r.status} to the revoke request`); })
      .catch(() => console.error('Could not reach Discord to revoke a token'));
  }
}
