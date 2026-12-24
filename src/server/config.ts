import { getSecret } from 'astro:env/server';
import { architekt, hitSquad, roles, voidwalker } from '../data/krypt';

// A rank without a number of jobs is given in Discord, like a role.
const known = new Set([architekt.id, ...[...roles, hitSquad, voidwalker].map(({ id }) => id)]);

export interface Config {
  siteUrl: string;
  secure: boolean;
  clientId: string;
  clientSecret: string;
  sessionSecret: Uint8Array;
  discordUrl: string;
  server?: { id: string; roles: Map<string, string> };
}

const isId = (value: string | undefined): value is string => /^\d{5,25}$/.test(value ?? '');

/** Discord role ID to Krypt role. Throws on a mistake, so that nobody silently loses a role. */
function readRoles(text: string): Map<string, string> {
  const map = new Map<string, string>();
  for (const pair of text.split(',')) {
    const [role = '', id] = pair.split(':').map((part) => part.trim());
    if (!known.has(role) || !isId(id)) {
      throw new Error(`DISCORD_ROLES has an entry that is not role:id, near "${role.slice(0, 20)}"`);
    }
    map.set(id, role);
  }
  return map;
}

/** Returns null while sign-in is not set up. Throws when it is set up wrongly. */
export function readConfig(): Config | null {
  const siteUrl = getSecret('SITE_URL');
  const clientId = getSecret('DISCORD_CLIENT_ID');
  const clientSecret = getSecret('DISCORD_CLIENT_SECRET');
  const secret = getSecret('SESSION_SECRET');
  if (!siteUrl || !clientId || !clientSecret || !secret) return null;
  if (secret.length < 32) throw new Error('SESSION_SECRET must be at least 32 characters');

  const url = new URL(siteUrl);
  const local = url.hostname === 'localhost' || url.hostname === '127.0.0.1';
  if (url.protocol !== 'https:' && !local) throw new Error('SITE_URL must use https');

  const serverId = getSecret('DISCORD_SERVER_ID');
  const roleText = getSecret('DISCORD_ROLES');
  if (roleText && !serverId) throw new Error('DISCORD_ROLES needs DISCORD_SERVER_ID');
  if (serverId && !isId(serverId)) throw new Error('DISCORD_SERVER_ID must be a number');

  return {
    siteUrl: url.origin,
    secure: url.protocol === 'https:',
    clientId,
    clientSecret,
    sessionSecret: new TextEncoder().encode(secret),
    // Only the tests change this, to use a stand-in for Discord.
    discordUrl: getSecret('DISCORD_URL') || 'https://discord.com',
    server: serverId ? { id: serverId, roles: roleText ? readRoles(roleText) : new Map() } : undefined,
  };
}

export interface BotConfig extends Config {
  server: NonNullable<Config['server']>;
  publicKey: string;
  botToken: string;
}

/** Returns null while the Discord side is not set up. It needs sign-in's settings and a server. */
export function readBotConfig(): BotConfig | null {
  const publicKey = getSecret('DISCORD_PUBLIC_KEY');
  const botToken = getSecret('DISCORD_BOT_TOKEN');
  if (!publicKey || !botToken) return null;
  const config = readConfig();
  if (!config?.server) return null;
  if (!/^[0-9a-f]{64}$/i.test(publicKey)) throw new Error('DISCORD_PUBLIC_KEY is not a public key');
  return { ...config, server: config.server, publicKey, botToken };
}
