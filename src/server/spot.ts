import { board } from '../data/krypt';
import { places } from '../data/places';

/**
 * A spot in the Verse, always optional. It can be a star system alone, a planet or moon from
 * the list, and a named location there. On the ground it may also have a latitude and longitude.
 * In space it is the line that the game's /showlocation copies: metres in the star system's
 * own frame. Planets turn, so that line goes stale on the ground.
 *
 * It is kept as one line of text, written here from checked parts only.
 */

export const spotFields = ['system', 'body', 'place', 'latitude', 'longitude', 'showlocation'] as const;

/** The star system of every planet and moon on the list. */
const systemOf = new Map(
  Object.entries(board.spot.bodies).flatMap(([system, planets]) =>
    Object.entries(planets).flatMap(([planet, moons]) => [planet, ...moons].map((body) => [body, system] as const)),
  ),
);

const NUMBER = String.raw`([+-]?\d{1,14}(?:\.\d{1,12})?)`;
const SHOWN = new RegExp(String.raw`^(?:Coordinates:\s*)?x:\s*${NUMBER}[\s,]+y:\s*${NUMBER}[\s,]+z:\s*${NUMBER}$`, 'i');

/** Decimal degrees, with a sign or with a letter for the direction. */
function readDegrees(text: string, max: number, [plus, minus]: string): string | null {
  const match = /^([+-]?)(\d{1,3}(?:[.,]\d{1,8})?)\s*°?\s*([a-z]?)$/i.exec(text);
  if (!match) return null;
  const [, sign, digits, direction] = match as unknown as [string, string, string, string];
  const letter = direction.toUpperCase();
  const value = Number(digits.replace(',', '.'));
  if (value > max || (letter && (sign || (letter !== plus && letter !== minus)))) return null;
  return `${Number(value.toFixed(5))}° ${letter || (sign === '-' ? minus : plus)}`;
}

/** Returns the spot, an empty text when none was given, or null when it cannot be read. */
export function readSpot(read: (name: string) => string): string | null {
  const [system, chosen, place, latitude, longitude, shown] = spotFields.map(read) as [string, string, string, string, string, string];
  if (!system && !chosen && !place && !latitude && !longitude && !shown) return '';
  if (shown) {
    const match = board.spot.systems.includes(system) && !latitude && !longitude && !chosen && !place && SHOWN.exec(shown);
    if (!match) return null;
    // A metre is close enough to find a koffer.
    const [x, y, z] = match.slice(1).map((n) => Math.round(Number(n)) || 0);
    return `${system}, x:${x} y:${y} z:${z}`;
  }
  // A location is sent as "Body: Name", so it says which body it is on.
  const [on = '', name = ''] = place ? place.split(': ') : [];
  if (place && (!Object.hasOwn(places, on) || !places[on]!.includes(name) || (chosen && chosen !== on))) return null;
  const body = chosen || on;
  if (!body) return !latitude && !longitude && board.spot.systems.includes(system) ? system : null;
  // The body says which system it is in, so none need be chosen.
  const home = systemOf.get(body);
  if (!home || (system && system !== home)) return null;
  const where = [home, body, ...(name ? [name] : [])];
  if (!latitude && !longitude) return where.join(', ');
  const north = readDegrees(latitude, 90, 'NS');
  const east = readDegrees(longitude, 180, 'EW');
  if (!north || !east) return null;
  return [...where, north, east].join(', ');
}
