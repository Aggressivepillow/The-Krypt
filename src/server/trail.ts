import type { AstroCookies } from 'astro';
import { getSecret } from 'astro:env/server';
import { jwtVerify, SignJWT } from 'jose';
import type { Config } from './config';
import { cookieName, cookieOptions } from './session';

/**
 * The trail of puzzles that ends in the Discord invite. This repository is public, so
 * the puzzles, their answers and the invite are all settings and never code.
 * A door can hide its clue in the page text, a comment, a header, a cookie or a picture.
 */
export interface Door {
  title: string;
  say: string[];
  /** Any of these opens the door. Case, spaces and punctuation do not count. The first is shown afterwards. */
  answers: string[];
  hint?: string;
  comment?: string;
  header?: { name: string; value: string };
  cookie?: { name: string; value: string };
  /** A PNG in base64. */
  image?: string;
}
export interface Room { title: string; say: string[]; comment?: string }
export interface Trail {
  doors: Door[];
  /** Side rooms, shown at /knox/<name>/ to anyone who finds the address. */
  rooms: Record<string, Room>;
  robots: string;
  end: { title: string; say: string[] };
  invite?: string;
}

const PROGRESS_SECONDS = 90 * 24 * 60 * 60;
const ISSUER = 'the-krypt-trail';

const plain = (text: string) => text.normalize('NFKD').toLowerCase().replace(/[^a-z0-9]/g, '');
const isText = (value: unknown): value is string => typeof value === 'string' && value.trim() !== '';
const areTexts = (value: unknown): value is string[] => Array.isArray(value) && value.length > 0 && value.every(isText);

// The messages name the place of a mistake and never quote the setting, because they end up in logs.
function check(ok: boolean, where: string): asserts ok {
  if (!ok) throw new Error(`TRAIL has a mistake in ${where}`);
}

function checkPage(page: Room | undefined, where: string): void {
  check(!!page && isText(page.title) && areTexts(page.say), where);
  check(page.comment === undefined || (isText(page.comment) && !page.comment.includes('--')), `${where}, comment`);
}

function parse(text: string): Trail {
  let trail: Trail;
  try {
    trail = JSON.parse(Buffer.from(text, 'base64').toString('utf8')) as Trail;
  } catch {
    throw new Error('TRAIL is not JSON in base64. It may have been cut off when it was pasted');
  }
  check(!!trail && Array.isArray(trail.doors) && trail.doors.length > 0, 'doors');
  trail.doors.forEach((door, i) => {
    const where = `door ${i + 1}`;
    checkPage(door, where);
    check(areTexts(door.answers) && door.answers.every((answer) => plain(answer) !== ''), `${where}, answers`);
    const { header, cookie, image } = door;
    check(!header || (/^X-[\w-]+$/i.test(header.name) && /^[\x20-\x7e]+$/.test(header.value)), `${where}, header`);
    // Kept apart from the site's own cookies, which are called krypt and krypt-attempt.
    check(!cookie || (/^knox-[\w-]+$/.test(cookie.name) && isText(cookie.value)), `${where}, cookie`);
    check(image === undefined || /^[A-Za-z0-9+/=]+$/.test(image), `${where}, image`);
  });
  trail.rooms ??= {};
  for (const [name, room] of Object.entries(trail.rooms)) checkPage(room, `room ${name}`);
  check(isText(trail.robots), 'robots');
  checkPage(trail.end, 'end');
  return trail;
}

function readInvite(): string | undefined {
  const text = getSecret('DISCORD_INVITE')?.trim();
  if (!text) return undefined;
  if (!/^https:\/\/(discord\.gg|discord\.com\/invite)\/[\w-]+$/.test(text)) {
    throw new Error('DISCORD_INVITE must look like https://discord.gg/abc123');
  }
  return text;
}

/** Returns null while the trail is not set up. Throws when it is set up wrongly. */
export function readTrail(): Trail | null {
  const text = getSecret('TRAIL')?.trim();
  return text ? { ...parse(text), invite: readInvite() } : null;
}

export const opens = (door: Door, guess: string): boolean =>
  door.answers.some((answer) => plain(answer) === plain(guess));

/** How many doors this visitor has opened. The cookie is signed, so it cannot be made up. */
export async function readProgress(config: Config, cookies: AstroCookies, trail: Trail): Promise<number> {
  const token = cookies.get(cookieName(config, 'krypt-trail'))?.value;
  if (!token) return 0;
  try {
    const { payload } = await jwtVerify(token, config.sessionSecret, {
      algorithms: ['HS256'], issuer: ISSUER, requiredClaims: ['exp'],
    });
    const { opened } = payload;
    return Number.isInteger(opened) ? Math.min(trail.doors.length, Math.max(0, opened as number)) : 0;
  } catch {
    return 0;
  }
}

export async function saveProgress(config: Config, cookies: AstroCookies, opened: number): Promise<void> {
  const token = await new SignJWT({ opened })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuer(ISSUER)
    .setExpirationTime(`${PROGRESS_SECONDS}s`)
    .sign(config.sessionSecret);
  cookies.set(cookieName(config, 'krypt-trail'), token, cookieOptions(config, PROGRESS_SECONDS));
}
