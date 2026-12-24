import { createPublicKey, verify } from 'node:crypto';
import type { BotConfig } from '../config';

/** The few calls the Krypt makes to Discord, and the check that a request came from Discord. */

const MAX_SKEW = 5 * 60;

export function signedByDiscord(config: BotConfig, headers: Headers, body: string): boolean {
  const signature = headers.get('x-signature-ed25519') ?? '';
  const time = headers.get('x-signature-timestamp') ?? '';
  if (!/^[0-9a-f]{128}$/i.test(signature) || !/^\d{1,12}$/.test(time)) return false;
  // An old signed request is not accepted again.
  if (Math.abs(Date.now() / 1000 - Number(time)) > MAX_SKEW) return false;
  const key = createPublicKey({
    key: { kty: 'OKP', crv: 'Ed25519', x: Buffer.from(config.publicKey, 'hex').toString('base64url') },
    format: 'jwk',
  });
  return verify(null, Buffer.from(time + body), key, Buffer.from(signature, 'hex'));
}

/**
 * One call with a JSON body. The path can hold an interaction token and the answer can quote a
 * member, so neither is ever logged.
 */
export async function discordCall<T = unknown>(config: BotConfig, what: string, method: string, path: string, body?: unknown): Promise<T> {
  const response = await fetch(new URL(`/api/v10${path}`, config.discordUrl), {
    method,
    headers: { authorization: `Bot ${config.botToken}`, ...(body ? { 'content-type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
    redirect: 'error',
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) throw new Error(`Discord answered ${response.status} to the ${what} request`);
  return (response.status === 204 ? undefined : await response.json()) as T;
}
