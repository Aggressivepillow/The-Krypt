/**
 * All of the organization's wording lives here. The page and the terminal both
 * read it, so a change made here appears in both places.
 */

export type ArtKey =
  | 'seeker' | 'broker' | 'hacker' | 'explorer' | 'agent' | 'runner' | 'ambassador'
  | 'hit-squad' | 'koffer-intelligence' | 'koffer-dead-drop' | 'koffer-goods';

export interface Role {
  id: string;
  name: string;
  does: string;
  detail: string;
  art: ArtKey[];
  positions?: string[];
}

export const tagline = "The Verse's premier underground nexus";
export const motto = 'No questions asked.';

export const koffers = [
  {
    id: 'intelligence',
    name: 'Intelligence',
    text: 'Routes, sightings, locations and names from inside the Verse. The lightest thing a runner carries, and often the most expensive.',
    art: 'koffer-intelligence' as ArtKey,
  },
  {
    id: 'dead-drops',
    name: 'Dead drops',
    text: 'Left in one place, collected from it later. The two sides never meet and never learn who the other was.',
    art: 'koffer-dead-drop' as ArtKey,
  },
  {
    id: 'goods',
    name: 'Goods and deliveries',
    text: 'Physical cargo, moved by a runner from one pair of hands to another. The koffer stays shut the whole way.',
    art: 'koffer-goods' as ArtKey,
  },
];

export const roles: Role[] = [
  {
    id: 'seeker',
    name: 'Seeker',
    does: 'Wants something found',
    detail: 'The client. A seeker brings a request to the Krypt and leaves with a koffer.',
    art: ['seeker'],
  },
  {
    id: 'broker',
    name: 'Broker',
    does: 'Buys and sells information and goods',
    detail: 'Every deal passes through a broker, who sets the price and keeps each side from learning about the other.',
    art: ['broker'],
  },
  {
    id: 'harvester',
    name: 'Harvester',
    does: 'Brings in tips and leads',
    detail: 'Hackers run data, explorers go and look, and agents get people to talk.',
    art: ['hacker', 'explorer', 'agent'],
    positions: ['Hackers', 'Explorers', 'Agents'],
  },
  {
    id: 'runner',
    name: 'Runner',
    does: 'Carries koffers',
    detail: 'The courier. A runner knows where a koffer is going and nothing about what is in it.',
    art: ['runner'],
  },
  {
    id: 'ambassador',
    name: 'Ambassador',
    does: 'Recruits for the Krypt',
    detail: 'The only face the outside sees. Ambassadors find the next runners, brokers and harvesters.',
    art: ['ambassador'],
    positions: ['Runner recruiter', 'Broker recruiter', 'Harvester recruiter'],
  },
];

export const hitSquad: Role = {
  id: 'hit-squad',
  name: 'The hit squad',
  does: 'Called when a deal goes bad',
  detail: 'Four people in black suits. In the Verse, they are what stands behind a promise made in the Krypt.',
  art: ['hit-squad'],
  positions: ['Leader', 'Intel specialist', 'Weapons specialist', 'Combat medic'],
};

/** The owner's title. It is given by a Discord role and shown on their dossier only. */
export const architekt = {
  id: 'architekt',
  name: 'The Architekt',
  tagline: `Omniscient. ${motto}`,
};

export const job = [
  { who: 'Seeker', step: 'asks for something' },
  { who: 'Broker', step: 'names a price' },
  { who: 'Harvester', step: 'finds it' },
  { who: 'Runner', step: 'carries the koffer' },
  { who: 'Seeker', step: 'opens it' },
];

export const tome = [
  {
    name: 'Confidentiality',
    text: 'Never say who asked, who paid or who carried. If you were not told, do not ask.',
  },
  {
    name: 'Integrity',
    text: 'Deliver what was sold. Deceive whoever you like in the Verse, but a koffer holds what the broker said it holds.',
  },
  {
    name: 'Availability',
    text: 'Be where you said you would be. A lead that arrives late is worth nothing.',
  },
  {
    name: 'It stays in the Verse',
    text: 'Everything here is played in the game. No real names, real accounts or real hacking, and nothing is ever sold for real money.',
  },
];

export const joinText =
  'Everyone comes in as a seeker. The other roles are given by an ambassador, never asked for.';

export const enlist = {
  title: 'Give us a name',
  text: 'Sign in with Discord. We never see your password.',
  kept: 'We read your Discord name and, if you are in our server, your nickname and roles there. They are kept in a cookie in your browser for one day, and nowhere else.',
  closed: 'The rolls are closed for now. Come back later.',
  problems: {
    expired: 'That took too long, or it did not start here. Try again.',
    refused: 'You turned back at Discord. Nothing was kept.',
    discord: 'Discord did not answer properly. Try again in a minute.',
  } as Record<string, string>,
};

export const dossier = {
  greeting: 'You are in the book as',
  seeker: 'An ambassador can give you another role. It shows here the next time you sign in.',
};

/** Shown for the word blinked in Morse code on the entrance page. See ROADMAP.md. */
export const knox = [
  'You read the light.',
  'Knox is the vault beneath the vault. It is not open, but now you know that it is there.',
];
