import { createHash } from 'node:crypto';
import type { AstroCookies } from 'astro';
import { getSecret } from 'astro:env/server';
import { jwtVerify, SignJWT } from 'jose';
import { art } from '../data/art';
import type { ArtKey } from '../data/krypt';
import type { Config } from './config';
import { cookieName, cookieOptions } from './session';

/**
 * The trail of puzzles that ends in the Discord invite. This repository is public, so
 * the puzzles, their answers and the invite are all settings and never code.
 * A door can hide its clue in the page text, a comment, a header, a cookie, a picture or a sound, in the
 * code of another page, or as a mark on one of the site's own pictures.
 */
export interface Door {
  title: string;
  say: string[];
  /** Any of these opens the door. Case, spaces and punctuation do not count. The first is shown afterwards. */
  answers: string[];
  hint?: string;
  /** A second, plainer hint. It opens once a visitor has been at this door for LATER_SECONDS. */
  later?: string;
  /** Answers on the right track. Each gets its own words instead of the flat refusal. */
  near?: { answers: string[]; say: string }[];
  comment?: string;
  header?: { name: string; value: string };
  cookie?: { name: string; value: string };
  /** A PNG in base64. */
  image?: string;
  /** A drawing in black and white, from the top row down, with four dots in each hex digit. Its spectrogram shows it. */
  sound?: string[];
}
/** Another way through, with its own doors. It ends where the main doors end. */
export interface Route {
  /** A button with this label at the first door leads here. */
  offer?: string;
  /** Any of these, said at a main door, leads here. */
  words?: string[];
  doors: Door[];
}
/** Where a visitor stands: the doors opened on the main way, and on a side route if they are on one. */
export interface Progress {
  main: number;
  route?: string;
  side: number;
  /** When this place was reached, in seconds since 1970. */
  since?: number;
}
export interface Room { title: string; say: string[]; comment?: string }
/** A riddle in the code of a page that is built once, such as /ranks/. */
export interface Riddle { as: 'comment' | 'meta' | 'attribute'; text: string }
/** A small see-through PNG in base64, laid over one of the site's pictures while the site is built. */
export interface Mark { x: number; y: number; png: string }
export interface Trail {
  /** Names this set of puzzles. With a new name, everybody starts again at the first door. */
  season: string;
  /** The day the next set is due, as 2030-01-31. The vault announces it until then. */
  until?: string;
  riddles: Record<string, Riddle>;
  marks: Partial<Record<ArtKey, Mark>>;
  doors: Door[];
  routes: Record<string, Route>;
  /** Written on every main door, out of sight. */
  footnote?: string;
  /** Side rooms, shown at /knox/<name>/ to anyone who finds the address. */
  rooms: Record<string, Room>;
  robots: string;
  end: { title: string; say: string[] };
  invite?: string;
}

const PROGRESS_SECONDS = 90 * 24 * 60 * 60;
export const LATER_SECONDS = 30 * 60;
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

function checkDoors(doors: Door[] | undefined, prefix: string): void {
  check(Array.isArray(doors) && doors.length > 0, `${prefix}doors`);
  doors.forEach((door, i) => {
    const where = `${prefix}door ${i + 1}`;
    checkPage(door, where);
    check(areTexts(door.answers) && door.answers.every((answer) => plain(answer) !== ''), `${where}, answers`);
    const { header, cookie, image, sound, near, later } = door;
    check(later === undefined || isText(later), `${where}, later`);
    check(near === undefined || (Array.isArray(near) && near.every((n) => isText(n?.say) && areTexts(n.answers) && n.answers.every((answer) => plain(answer) !== ''))), `${where}, near`);
    check(!header || (/^X-[\w-]+$/i.test(header.name) && /^[\x20-\x7e]+$/.test(header.value)), `${where}, header`);
    // Kept apart from the site's own cookies, which are called krypt and krypt-attempt.
    check(!cookie || (/^knox-[\w-]+$/.test(cookie.name) && isText(cookie.value)), `${where}, cookie`);
    check(image === undefined || /^[A-Za-z0-9+/=]+$/.test(image), `${where}, image`);
    check(!sound || (areTexts(sound) && sound.length <= 40 && sound.every((row) => /^[0-9a-f]{1,100}$/.test(row) && row.length === sound[0]!.length)), `${where}, sound`);
  });
}

function parse(text: string): Trail {
  let trail: Trail;
  try {
    trail = JSON.parse(Buffer.from(text, 'base64').toString('utf8')) as Trail;
  } catch {
    throw new Error('TRAIL is not JSON in base64. It may have been cut off when it was pasted');
  }
  check(isText(trail?.season), 'season');
  check(trail.until === undefined || (/^\d{4}-\d\d-\d\d$/.test(trail.until) && !Number.isNaN(Date.parse(trail.until))), 'until');
  checkDoors(trail.doors, '');
  trail.routes ??= {};
  for (const [name, route] of Object.entries(trail.routes)) {
    checkDoors(route?.doors, `route ${name}, `);
    check(route.offer === undefined || isText(route.offer), `route ${name}, offer`);
    check(route.words === undefined || (areTexts(route.words) && route.words.every((word) => plain(word) !== '')), `route ${name}, words`);
  }
  check(trail.footnote === undefined || isText(trail.footnote), 'footnote');
  trail.riddles ??= {};
  for (const [path, riddle] of Object.entries(trail.riddles)) {
    check(/^\/([\w-]+\/)*$/.test(path) && isText(riddle.text) && !riddle.text.includes('--')
      && ['comment', 'meta', 'attribute'].includes(riddle.as), `riddle ${path}`);
  }
  trail.marks ??= {};
  for (const [name, mark] of Object.entries(trail.marks)) {
    check([mark.x, mark.y].every((n) => Number.isInteger(n) && n >= 0) && /^[A-Za-z0-9+/=]+$/.test(mark.png), `mark ${name}`);
    art(name as ArtKey);
  }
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

/**
 * TRAIL_EXTRAS: `later` and `near` for doors of TRAIL, in plain JSON, so that they can be changed
 * without pasting the whole trail again. Doors are named by number, from 1. Words for another season
 * are left alone.
 */
function addExtras(trail: Trail): Trail {
  const text = getSecret('TRAIL_EXTRAS')?.trim();
  if (!text) return trail;
  type Extras = Record<string, Pick<Door, 'later' | 'near'>>;
  let extras: { season: string; doors?: Extras; routes?: Record<string, Extras> };
  try {
    extras = JSON.parse(text) as typeof extras;
  } catch {
    throw new Error('TRAIL_EXTRAS is not JSON. It may have been cut off when it was pasted');
  }
  if (extras?.season !== trail.season) return trail;
  const add = (doors: Door[] | undefined, added: Extras, prefix: string) => {
    for (const [number, { later, near }] of Object.entries(added)) {
      const door = doors?.[Number(number) - 1];
      check(!!door, `${prefix}door ${number} of TRAIL_EXTRAS`);
      Object.assign(door, { later, near });
    }
  };
  add(trail.doors, extras.doors ?? {}, '');
  for (const [name, added] of Object.entries(extras.routes ?? {})) add(trail.routes[name]?.doors, added, `route ${name}, `);
  checkDoors(trail.doors, '');
  for (const [name, route] of Object.entries(trail.routes)) checkDoors(route.doors, `route ${name}, `);
  return trail;
}

/** Returns null while the trail is not set up. Throws when it is set up wrongly. */
export function readTrail(): Trail | null {
  const text = getSecret('TRAIL')?.trim();
  return text ? { ...addExtras(parse(text)), invite: readInvite() } : null;
}

/** The address of a picture that carries a mark. It changes with the mark, so no browser shows an old one. */
export function markedArt(name: ArtKey): string | undefined {
  const mark = readTrail()?.marks[name];
  return mark && `/marked/${name}-${createHash('sha256').update(JSON.stringify(mark)).digest('hex').slice(0, 8)}.webp`;
}

const matches = (answers: string[], guess: string): boolean => answers.some((answer) => plain(answer) === plain(guess));

export const opens = (door: Pick<Door, 'answers'>, guess: string): boolean => matches(door.answers, guess);

/** What to say to a wrong answer that is on the right track. */
export const nudge = (door: Door, guess: string): string | undefined => door.near?.find((n) => matches(n.answers, guess))?.say;

/** The side route that a word leads to, if it leads anywhere. */
export const turnsTo = (trail: Trail, guess: string): string | undefined =>
  Object.keys(trail.routes).find((name) => matches(trail.routes[name]!.words ?? [], guess));

export const doorsOf = (trail: Trail, { route }: Progress): Door[] => (route ? trail.routes[route]!.doors : trail.doors);

const START: Progress = { main: 0, side: 0 };
const within = (value: unknown, doors: Door[]) => (Number.isInteger(value) ? Math.min(doors.length, Math.max(0, value as number)) : 0);

/** Where this visitor stands. The cookie is signed, so it cannot be made up. */
export async function readProgress(config: Config, cookies: AstroCookies, trail: Trail): Promise<Progress> {
  const token = cookies.get(cookieName(config, 'krypt-trail'))?.value;
  if (!token) return START;
  try {
    const { payload } = await jwtVerify(token, config.sessionSecret, {
      algorithms: ['HS256'], issuer: ISSUER, requiredClaims: ['exp'],
    });
    const { opened, season, route, side } = payload;
    const since = Number.isInteger(payload.since) ? (payload.since as number) : undefined;
    if (season !== trail.season) return START;
    const main = within(opened, trail.doors);
    return typeof route === 'string' && Object.hasOwn(trail.routes, route)
      ? { main, route, side: within(side, trail.routes[route]!.doors), since }
      : { main, side: 0, since };
  } catch {
    return START;
  }
}

export async function saveProgress(config: Config, cookies: AstroCookies, trail: Trail, { main, route, side }: Progress): Promise<void> {
  const since = Math.floor(Date.now() / 1000);
  const token = await new SignJWT({ opened: main, season: trail.season, route, side, since })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuer(ISSUER)
    .setExpirationTime(`${PROGRESS_SECONDS}s`)
    .sign(config.sessionSecret);
  cookies.set(cookieName(config, 'krypt-trail'), token, cookieOptions(config, PROGRESS_SECONDS));
}
