import type { AstroCookies } from 'astro';
import { getSecret } from 'astro:env/server';
import { jwtVerify, SignJWT } from 'jose';
import type { Config } from './config';
import { cookieName, cookieOptions } from './session';

/**
 * Salvage: an optional hunt for lost koffers. It opens nothing and has no part in the trail to the
 * invite. Like the trail, its clues, files and answers are a setting and never code.
 */
export interface Koffer {
  name: string;
  say: string[];
  /** Any of these recovers it. Case, spaces and punctuation do not count. */
  answers: string[];
  /** Shown once it is recovered. */
  found: string;
  hint?: string;
  /** A file of this hunt, linked under the clue. */
  file?: string;
}
/** A file served at /salvage/<name>: a log, a drawing, anything with something in it. */
export interface Find { body: string; header?: { name: string; value: string } }
export interface Salvage {
  /** With a new name, everybody starts with nothing again. */
  season: string;
  title: string;
  say: string[];
  koffers: Koffer[];
  files: Record<string, Find>;
  /** Shown when every koffer is recovered. */
  end: { title: string; say: string[] };
}

const SECONDS = 90 * 24 * 60 * 60;
const ISSUER = 'the-krypt-salvage';
/** The kinds of file that can be served, and what a browser is told they are. */
const TYPES: Record<string, string> = { txt: 'text/plain', log: 'text/plain', eml: 'text/plain', zone: 'text/plain', svg: 'image/svg+xml' };
export const typeOf = (name: string) => `${TYPES[name.split('.').pop()!]}; charset=utf-8`;

const isText = (value: unknown): value is string => typeof value === 'string' && value.trim() !== '';
const areTexts = (value: unknown): value is string[] => Array.isArray(value) && value.length > 0 && value.every(isText);

// Names the place of a mistake and never quotes the setting, because this ends up in logs.
function check(ok: boolean, where: string): asserts ok {
  if (!ok) throw new Error(`SALVAGE has a mistake in ${where}`);
}

function parse(text: string): Salvage {
  let salvage: Salvage;
  try {
    // Plain JSON, or the same in base64 like TRAIL.
    salvage = JSON.parse(text.startsWith('{') ? text : Buffer.from(text, 'base64').toString('utf8')) as Salvage;
  } catch {
    throw new Error('SALVAGE is not JSON, plain or in base64. It may have been cut off when it was pasted');
  }
  check(isText(salvage?.season), 'season');
  check(isText(salvage.title) && areTexts(salvage.say), 'title or say');
  check(isText(salvage.end?.title) && areTexts(salvage.end.say), 'end');
  salvage.files ??= {};
  for (const [name, { body, header }] of Object.entries(salvage.files)) {
    check(/^[a-z0-9-]+\.[a-z]+$/.test(name) && Object.hasOwn(TYPES, name.split('.')[1]!), 'the name of a file');
    check(isText(body), `file ${name}`);
    check(!header || (/^X-[\w-]+$/i.test(header.name) && /^[\x20-\x7e]+$/.test(header.value)), `file ${name}, header`);
  }
  check(Array.isArray(salvage.koffers) && salvage.koffers.length > 0, 'koffers');
  salvage.koffers.forEach(({ name, say, answers, found, hint, file }, i) => {
    check(isText(name) && areTexts(say) && isText(found) && areTexts(answers) && answers.every((a) => /[a-z0-9]/i.test(a)), `koffer ${i + 1}`);
    check(hint === undefined || isText(hint), `koffer ${i + 1}, hint`);
    check(file === undefined || Object.hasOwn(salvage.files, file), `koffer ${i + 1}, file`);
  });
  return salvage;
}

/** Returns null while the hunt is not set up. Throws when it is set up wrongly. */
export function readSalvage(): Salvage | null {
  const text = getSecret('SALVAGE')?.trim();
  return text ? parse(text) : null;
}

/** The numbers of the koffers this visitor has recovered. The cookie is signed, so it cannot be made up. */
export async function readFound(config: Config, cookies: AstroCookies, salvage: Salvage): Promise<number[]> {
  const token = cookies.get(cookieName(config, 'krypt-salvage'))?.value;
  if (!token) return [];
  try {
    const { payload } = await jwtVerify(token, config.sessionSecret, {
      algorithms: ['HS256'], issuer: ISSUER, requiredClaims: ['exp'],
    });
    const { season, found } = payload;
    if (season !== salvage.season || !Array.isArray(found)) return [];
    return salvage.koffers.map((_, i) => i).filter((i) => found.includes(i));
  } catch {
    return [];
  }
}

export async function saveFound(config: Config, cookies: AstroCookies, salvage: Salvage, found: number[]): Promise<void> {
  const token = await new SignJWT({ season: salvage.season, found })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuer(ISSUER)
    .setExpirationTime(`${SECONDS}s`)
    .sign(config.sessionSecret);
  cookies.set(cookieName(config, 'krypt-salvage'), token, cookieOptions(config, SECONDS));
}
