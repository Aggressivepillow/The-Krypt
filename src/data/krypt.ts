/**
 * All of the organization's wording lives here. The page and the terminal both
 * read it, so a change made here appears in both places.
 */

export type ArtKey =
  | 'seeker' | 'broker' | 'hacker' | 'explorer' | 'agent' | 'runner' | 'ambassador'
  | 'architekt' | 'hit-squad' | 'squad-leader' | 'squad-intel' | 'squad-weapons' | 'squad-medic'
  | 'koffer-intelligence' | 'koffer-dead-drop' | 'koffer-goods'
  | 'hall-computer' | 'hall-phone' | 'sign-in' | 'empty-grave' | 'empty-board' | 'knox-background';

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

/** The menu. A small phone shows only the ones marked first; the footer lists them all. */
export const menu = [
  { name: 'Koffers', href: '/#koffers' },
  { name: 'Roles', href: '/#roles', first: true },
  { name: 'Ranks', href: '/ranks/', first: true },
  { name: 'Stories', href: '/lore/' },
  { name: 'Tome', href: '/#tome' },
  { name: 'Board', href: '/board/', first: true },
  { name: 'Join', href: '/#join', first: true },
];
export const skipLink = 'Skip to the content';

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
  name: 'The Hit Squad',
  does: 'Called when a deal goes bad',
  // Pictures and positions are in the same order.
  detail: 'Four people in black suits. In the Verse, they are what stands behind a promise made in the Krypt.',
  art: ['squad-leader', 'squad-intel', 'squad-weapons', 'squad-medic'],
  positions: ['Leader', 'Intelligence Specialist', 'Weapons Specialist', 'Combat Medic'],
};

/** The owner's title. It is given by a Discord role and shown on their dossier only. */
export const architekt = {
  id: 'architekt',
  name: 'The Architekt',
  tagline: 'Omniscient',
};

export interface Rank {
  id: string;
  name: string;
  /** Missing for a rank that is given by hand. */
  jobs?: number;
  line: string;
  /** Said by someone in the Verse, printed under the rank like the text on a card. */
  lore: { quote: string; by: string };
}

/** Finished jobs needed for each step. Recruits and callouts come up less often than jobs on the board. */
const often = [0, 3, 15, 25, 75, 200];
const seldom = [0, 1, 5, 10, 20, 50];

const climb = (needs: number[], steps: [name: string, line: string, quote: string, by: string][]): Rank[] =>
  steps.map(([name, line, quote, by], step) => ({ id: name.toLowerCase(), name, jobs: needs[step]!, line, lore: { quote, by } }));

/**
 * One rank ladder for each working role, lowest first. This file is the only place that sets the
 * names, their order and how many finished jobs each one takes. The id is the role's id.
 */
export const ladders: { id: string; ranks: Rank[] }[] = [
  {
    id: 'runner',
    ranks: climb(often, [
      ['Shade', 'Something stood here. It left a mark on the wall.', 'Camera four shows a scuffed bulkhead. It was clean at shift change.', 'station security log'],
      ['Apparition', 'Someone saw you once. They are less sure every day.', 'Tall. No, short. Had a helmet on. Did they have a helmet on?', 'cargo deck witness'],
      ['Poltergeist', 'Nobody saw you. The koffer moved anyway.', 'I sealed that locker myself. It\'s still sealed. It\'s just empty.', 'quartermaster'],
      ['Raiju', 'You docked before the message saying you had left.', 'Don\'t send word you\'re expecting them. They\'re already at the airlock.', 'advice to new brokers'],
      ['Wraith', 'Comms go quiet when you dock, and nobody can say why.', 'Every channel dropped to hiss for forty seconds. Then pad six was empty again.', 'traffic controller'],
      ['Revenant', 'They have killed you twice. You were early to both funerals.', 'You wake up in the clinic. Most people need a minute. That one asks for the time.', 'med bay tech'],
    ]),
  },
  {
    id: 'broker',
    ranks: climb(often, [
      ['Mare', 'People sleep badly after agreeing to your price.', 'It was a fair number. I\'ve checked it every night since.', 'salvage captain'],
      ['Trickster', 'You knew what they would pay before they did.', 'I hadn\'t opened my mouth. The figure was already on the slate.', 'mining foreman'],
      ['Jinn', 'They got exactly what they asked for.', 'Next time, ask for your crew back alive AND speaking to you.', 'overheard at a bar'],
      ['Sorcerer', 'Both sides think they won.', 'Two captains bought each other a drink. Neither knows what for.', 'bartender'],
      ['Magus', 'You sold a rumor in the morning. By night it was true.', 'Fuel prices doubled by second shift. There had been no shortage at first shift.', 'refinery clerk'],
      ['Demon', 'Nobody reads the terms twice. They remember them.', 'Read it again? Why? I can still see it when I close my eyes.', 'former client'],
    ]),
  },
  {
    id: 'harvester',
    ranks: climb(often, [
      ['Spectre', 'You were in the room. The logs say it was empty.', 'Door opened once, closed once. Zero occupants. The coffee was gone.', 'night watch report'],
      ['Yokai', 'People tell you things, then wonder who you were.', 'Nice kid. Asked about my route. Why did I give them my route?', 'hauler'],
      ['Phantasm', 'Your tips arrive before the thing has happened.', 'The message was about the ambush. It was stamped an hour before anyone planned one.', 'convoy lead'],
      ['Hantu', 'Dead terminals answer you.', 'That console has had no power since the hull breach. It asked them how they\'d been.', 'salvage diver'],
      ['Doppelganger', 'You have been inside their systems so long they call you by a staff number.', 'Ask 4471, they\'ve been here longest. Who hired them? No idea.', 'corporate new-hire briefing'],
      ['Mistspeaker', 'They remember talking to you, but not what they said.', 'Lovely conversation. I woke up with a headache and new access codes to change.', 'dock officer'],
    ]),
  },
  {
    id: 'ambassador',
    ranks: climb(seldom, [
      ['Whisper', 'People have heard of you. They are not sure from whom.', 'There\'s work, if you want it. Don\'t ask who told me.', 'heard in a transit lift'],
      ['Omen', 'When you sit down, someone\'s life is about to change.', 'Bad week, then that stranger orders you a drink. Every time.', 'bartender'],
      ['Usher', 'You know which door, and you hold it open.', 'They didn\'t push. They just stood by the hatch like I\'d already decided.', 'new runner'],
      ['Summoner', 'You say a name and they come.', 'I\'d sworn off courier work. Then they asked for me by my old callsign.', 'retired pilot'],
      ['Shepherd', 'Nobody you bring in gets lost.', 'Forty jumps from anywhere, dead reactor. Guess who\'d already sent a tug.', 'broker'],
      ['Ferryman', 'Those who cross with you do not go back.', 'Fare\'s nothing. The trip back is what they don\'t sell.', 'dock graffiti'],
    ]),
  },
  {
    id: 'hit-squad',
    ranks: climb(seldom, [
      ['Mourner', 'You attend. So far that is all.', 'Quiet one at the back of the bar, all in black. Never touched the drink.', 'bartender'],
      ['Gravedigger', 'You make room before it is needed.', 'They reserved a clinic bed in my name. I\'m not sick.', 'debtor'],
      ['Coroner', 'You decide how it gets written down.', 'The report says decompression. I was there. I\'m not correcting it.', 'deck officer'],
      ['Embalmer', 'What you leave behind looks untouched.', 'Ship\'s fine. Lights on, coffee warm. It\'s the crew that\'s very, very quiet.', 'boarding report'],
      ['Undertaker', 'You are polite. That is the worst part.', 'They asked how my flight was. Then they asked about my family.', 'hauler'],
      ['Pallbearer', 'Something leaves with you. They choose what.', 'Four of them, black suits, no hurry. You get until the airlock cycles.', 'station saying'],
    ]),
  },
];

/**
 * Stands above every ladder. It is given by hand: connect its id to a Discord role in
 * DISCORD_ROLES.
 */
export const voidwalker: Rank = {
  id: 'voidwalker',
  name: 'Voidwalker',
  line: 'There is no record of you. We checked.',
  lore: { quote: 'Run the name again. No hull, no clinic file, not even a docking fine.', by: 'records clerk' },
};

export const ladder = {
  title: 'The ranks',
  text: 'The higher you climb, the less anyone can say about you.',
  first: 'With the role',
  how: 'How you climb',
  rules: [
    'Every role has its own ladder. A job counts toward the role you did it in, so two roles means two ranks.',
    'A job counts once the koffer is received. The broker, the harvester and the runner on it each get one.',
    'It takes at least two of us. A job that one member did alone, from price to delivery, does not count.',
    'Ambassadors and the hit squad claim their work: one job for each recruit who finished a first job, one for each callout settled. It counts once the Architekt confirms it.',
    'Seekers are clients, so they have no rank. Each ladder starts when you are given the role.',
    'Your ranks are shown on your dossier.',
  ],
  cost: {
    title: 'What a rank costs',
    text: [
      'You come to us with a name, a face and a history. Every job takes a little of each.',
      'First people forget where they met you. Then they argue about your height. One day you walk through a bar full of old crewmates and hear them telling a story about you, and they have the ending wrong. You will want to correct them. The ones who climb do not.',
    ],
  },
  link: 'See the ranks',
  unknown: 'The ledger does not answer, so your rank is not shown. Try again in a minute.',
};

/** Work that the board does not see. The keys are used by src/server/claims.ts, so change only the wording. */
export const claims = {
  title: 'Claims',
  text: 'Work done away from the board. Each claim the Architekt confirms counts as one finished job.',
  warning: 'Use names from Discord or the game only. No real names.',
  closed: 'Nobody here takes claims from you. Ambassadors and the hit squad make them.',
  link: 'Claim your work',
  waiting: 'claims waiting for your word',
  oneWaiting: 'claim waiting for your word',
  kinds: {
    recruit: { name: 'Recruit', label: 'Who did you recruit?', hint: 'Their name in our Discord. Claim them once they have finished a first job. Each recruit counts once, for one ambassador.', button: 'Claim the recruit' },
    callout: { name: 'Callout', label: 'Which callout was settled?', hint: 'One line: what was broken, and when. One claim from each of you who was there.', button: 'Claim the callout' },
  },
  statuses: { waiting: 'Waiting for the Architekt', confirmed: 'Confirmed', refused: 'Refused' },
  actions: { confirm: 'Confirm', refuse: 'Refuse', strike: 'Strike it', sure: 'Yes, strike it' },
  sections: {
    judge: 'Waiting for your word',
    nothingToJudge: 'No claim is waiting for you.',
    judged: 'Already judged',
    judgedText: 'Striking a claim deletes it, and takes it off the member\'s count.',
    mine: 'Your claims',
    nothingMine: 'You have claimed nothing yet.',
  },
  problems: {
    missing: 'Write something first.',
    long: 'That is too long. Make it shorter.',
    many: 'You have five claims waiting. Let the Architekt catch up first.',
    twice: 'That recruit was already counted. Refuse this one, or strike the other first.',
    late: 'That is no longer possible. It may have been judged already.',
  },
};

/**
 * The open lore. It is the Krypt's own: it names no place, company, ship or person from the
 * game, because Star Citizen's terms ask for written permission for that. It must still make
 * sense there: stations, airlocks, credits and data, not candles, paper and stone.
 */
export const lore = {
  title: 'What is told',
  text: 'Four stories that go around the Krypt. Nobody will tell you which of them are true.',
  link: 'Read the stories',
  stories: [
    {
      id: 'first-koffer',
      title: 'The first koffer',
      text: [
        'There was a room under a freight yard, on a moon that has since changed its name. It had one airlock, one strip light and a shelf. People left things on the shelf, and other people took them away. Nobody paid rent. The station plans did not show it.',
        'One night a woman left a case there with three words on its display: for whoever asks.',
        'Eleven days later a man came in to wait out a storm. He had not asked for anything. He opened the case and found the registration of the ship that had killed his brother. Under it was a price.',
        'He loaded the credits onto a chip, put the chip in the case and shut the lid. By morning the case was gone, and someone had replaced the light.',
        'The man became our first broker. We never learned who the woman was. We have asked everyone except the one person who would know.',
      ],
    },
    {
      id: 'the-architekt',
      title: 'The Architekt',
      text: [
        'The Krypt has never been finished. Someone keeps docking new modules to it, always just before they are needed.',
        'A runner once counted the doors on the lower deck and got forty. After the next shift there were forty-one. The new module was empty except for a koffer with the runner\'s name on it. Inside was a data slate with a plan of the deck, saved the day before. It showed forty-one doors, and a small figure in the corridor, counting them.',
        'Nobody has met the Architekt. Several people have met someone who said they were not the Architekt, without being asked.',
      ],
    },
    {
      id: 'the-shut-koffer',
      title: 'Why the koffer stays shut',
      text: [
        'Koffer is an old word for suitcase. New runners tend to hear a different word. Nobody corrects them.',
        'A Shade on a first job once opened one. It was a long flight and a cheap lock. Inside was a small screen with the Shade\'s own name on it, and a time. The time was right to the minute.',
        'The Shade shut the lid, finished the run and confessed to the broker, who did not look up.',
        '"Then it was delivered," the broker said. "Same time tomorrow?"',
      ],
    },
    {
      id: 'the-knock',
      title: 'The knock',
      text: [
        'When a deal is broken, four people come to your airlock. They could cut through it. They knock.',
        'They are polite. They ask how the flight was. One of them checks your pulse and seems pleased with it. They have come to carry something out, and you still have a few minutes to decide what.',
        'Dying does not help. You will wake up in a clinic bed, as people do, and there will be four chairs next to it.',
      ],
    },
  ],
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
  kept: 'We read your Discord ID and name and, if you are in our server, your nickname and roles there. Signing in keeps them in a cookie in your browser for one day, and nowhere else.',
  keptByBoard: 'If you use the request board, here or in Discord, we also store what you write there, the operations you sign up for and when you say you are on, with your Discord ID and name. Messages about a job go to the others on it. Details, places and messages are erased when a request ends. A thank-you stays with the job. Finished jobs count toward your rank. A claim stores what you write in it, with your Discord ID and name, until the Architekt strikes it. The title, the names and the prices stay until you take your name out from your dossier, or the Architekt strikes them. A private copy of this, without details or places, is kept in case the database is lost.',
  closed: 'The rolls are closed for now. Come back later.',
  problems: {
    expired: 'That took too long, or it did not start here. Try again.',
    refused: 'You turned back at Discord. Nothing was kept.',
    discord: 'Discord did not answer properly. Try again in a minute.',
    forgotten: 'Your name is off the board and the claims, and you are signed out.',
  } as Record<string, string>,
};

/** The wall of keyholders: members who finished the doors and chose to be listed. */
export const wall = {
  title: 'The wall of keyholders',
  text: 'Those who opened every door and chose to say so. It runs on honour: keep the answers to yourself.',
  offer: 'Put your name on the wall of keyholders',
  link: 'The wall of keyholders',
  sign: 'Add my name',
  signText: 'You are through the doors. Your Discord name goes on the wall only if you add it.',
  leave: 'Take my name off',
  strike: 'Strike',
  first: 'First through the door',
  season: (name: string) => `Season ${name}`,
  empty: 'No names yet.',
  broken: 'The wall does not answer. Try again in a minute.',
};
export const dossier = {
  greeting: 'Your name is in the ledger.',
  seeker: 'An ambassador can give you another role. It shows here the next time you sign in.',
  /** Taking a member out of the database. See src/server/forget.ts. */
  forget: {
    ask: 'Forget me',
    text: 'Takes your name and Discord ID off the board and deletes your claims, so your rank starts over. The treasury’s ledger keeps its amounts without your name. Takes you off operations and the list of who is on, and off the wall of keyholders. The titles of your own requests are erased. This cannot be undone.',
    sure: 'Yes, forget me',
    busy: 'You are still on a job that is not finished, or the treasury still owes or holds money of yours. Finish the job or hand it back, or ask the Architekt. Then try again.',
    broken: 'The ledger does not answer, so nothing was changed. Try again in a minute.',
    /** What stands in the ledger where a forgotten member was. */
    name: 'Forgotten member',
    title: 'Erased',
  },
};

/**
 * One goal for the whole Krypt, shown on the board until it ends. It counts koffers delivered and
 * received between the two times, each worked by at least two members. The story it unlocks is
 * told in Discord and is not kept here.
 */
export const goal = {
  title: 'The shared goal',
  text: 'Every koffer counts, whoever carried it. Reach the mark by the end of March 31, US Eastern time, and a new story is told.',
  target: 20,
  from: '2026-12-25T00:00:00Z',
  until: '2027-04-01T04:00:00Z',
  reached: 'The mark is reached. Listen for the story.',
  count: (done: number, target: number) => `${done} of ${target} koffers delivered`,
};

/** The request board. The keys are used by src/server/board.ts, so change only the wording. */
export const board = {
  title: 'The board',
  text: 'Ask, and someone in the Krypt will find it. Only brokers and the Architekt see who is asking.',
  currency: 'aUEC',
  payment: 'Every price is in aUEC and paid inside the game. Never pay or accept real money.',
  /** Shown to brokers beside the price form. A starting point only: change the figures freely. */
  guide: {
    title: 'Price guide',
    text: 'What a job usually costs, in aUEC. Go higher for danger, distance or a hurry.',
    ranges: {
      intelligence: [25_000, 150_000],
      'dead-drops': [20_000, 60_000],
      goods: [30_000, 100_000],
    } as Record<string, [low: number, high: number]>,
    split: 'A fair split is 40% to the harvester, 30% to the runner and the rest to you.',
    goods: 'For goods, add what the cargo costs.',
  },
  closed: 'The board is not up yet. Come back later.',
  broken: 'The board does not answer. Try again in a minute.',
  hidden: 'There is nothing here, or it is not yours to read.',
  sealed: 'Sealed koffer',
  sections: {
    mine: 'Your business',
    nothingMine: 'You have asked for nothing and carry nothing.',
    posted: 'Waiting for a price',
    agreed: 'Waiting for a harvester',
    found: 'Waiting for a runner',
    moving: 'In other hands',
    nothingWaiting: 'Nothing is waiting for you.',
  },
  statuses: {
    posted: 'Waiting for a broker',
    priced: 'Priced, waiting for the seeker',
    agreed: 'Agreed, waiting for a harvester',
    hunting: 'A harvester is on it',
    found: 'Found, waiting for a runner',
    carrying: 'On the move',
    delivered: 'Delivered, waiting to be opened',
    closed: 'Done',
    withdrawn: 'Withdrawn by the seeker',
    'called-off': 'Called off',
  },
  /** Days a seeker can give. Smallest first: the soonest chosen one counts. */
  soon: { 1: 'Within a day', 3: 'Within three days', 7: 'Within a week' } as Record<number, string>,
  stars: { 3: 'Superb', 2: 'Good', 1: 'It arrived' } as Record<number, string>,
  messages: { title: 'Messages', yours: 'Your message', none: 'Nothing has been said yet.' },
  form: {
    title: 'Post a request',
    warning: 'Write only about things in the game. No real names, accounts or addresses.',
    koffer: 'What kind of koffer?',
    what: 'What do you want?',
    whatHint: 'One line. Brokers and harvesters see it.',
    details: 'What should the harvester know? (optional)',
    destination: 'Where should the koffer go?',
    extra: 'Additional info or requests',
    destinationHint: 'Such as: behind the barn at the farm. Needed if you choose no place above. Only the broker and the runner see it.',
    soon: 'How soon? (optional)',
    noHurry: 'No hurry',
    escort: 'Ask for a guard on the run',
    extras: 'Hurry or danger? (optional)',
    stars: 'How did it go?',
    note: 'A word to the crew (optional)',
    again: 'Ask again',
    submit: 'Post it',
  },
  spot: {
    body: 'Planet or moon (optional)',
    bodyHint: 'Type to search, or open the list.',
    unknown: 'Choose a planet or moon from the list, or leave this empty.',
    place: 'Location there (optional)',
    found: (count: number) => (count === 0 ? 'None found.' : `${count} found.`),
    moonOf: 'moon of',
    /** Every planet and moon you can visit, by system, each planet with its moons. Game version 5.0. */
    bodies: {
      Stanton: {
        Hurston: ['Arial', 'Aberdeen', 'Magda', 'Ita'],
        Crusader: ['Cellin', 'Daymar', 'Yela'],
        ArcCorp: ['Lyria', 'Wala'],
        microTech: ['Calliope', 'Clio', 'Euterpe'],
      },
      Pyro: {
        'Pyro I': [],
        Monox: [],
        Bloom: [],
        'Pyro V': ['Ignis', 'Vatra', 'Adir', 'Fairo', 'Fuego', 'Vuur', 'Pyro IV'],
        Terminus: [],
      },
      Nyx: { 'Nyx I': [], Delamar: [] },
    } as Record<string, Record<string, string[]>>,
    title: 'Add exact coordinates (optional)',
    text: 'Only those on the job are told the system, planet, moon, location or coordinates. They are erased when the request ends.',
    system: 'Star system (optional)',
    none: 'Choose one',
    systems: ['Stanton', 'Pyro', 'Nyx'],
    ground: 'On the planet or moon chosen above',
    latitude: 'Latitude',
    longitude: 'Longitude',
    degreesHint: 'Decimal degrees from a map tool, such as 12.345 N or -12.345.',
    space: 'Or in space',
    showlocation: 'Your /showlocation line',
    showlocationHint: 'Choose the star system above. Type /showlocation in the game chat, then paste here. Do not use it on the ground: planets turn, so the numbers soon point elsewhere.',
    sealed: 'Sealed until you take the job',
  },
  actions: {
    price: { button: 'Send the price', text: 'You keep what is left after the harvester and the runner are paid. The seeker sees only the price.' },
    accept: { button: 'Agree to the price', text: 'Once you agree, a harvester can start looking.' },
    hunt: { button: 'Take the hunt', text: 'It becomes yours. If you have not found it in seven days, it is offered again.' },
    found: { button: 'I found it', text: 'Leave the koffer somewhere for the runner. Only the runner who takes it is told where.' },
    carry: { button: 'Take the koffer', text: 'You learn where it lies once you take it. Not delivered in seven days, it counts as lost and has to be found again.' },
    deliver: { button: 'I delivered it', text: 'Say so once the koffer is where it should be. If nobody answers, the job closes by itself after three days.' },
    close: { button: 'Koffer received', text: 'This ends the job. The details and places are erased. Left alone, it closes after three days. If the koffer is not there, a broker or the Architekt has to call the deal off before then.' },
    'drop-price': { button: 'Give up the job', text: 'Your price is dropped, and another broker can name one. The seeker then has to agree to it.' },
    'drop-hunt': { button: 'Give up the hunt', text: 'Another harvester can take it.' },
    'drop-koffer': { button: 'Put the koffer down', text: 'Say where you leave it, so that another runner can take it.' },
    withdraw: { button: 'Withdraw the request', text: 'This cannot be undone. The details and places are erased.' },
    'call-off': { button: 'Call the deal off', text: 'This cannot be undone. The details and places are erased.' },
    strike: { button: 'Strike it from the ledger', text: 'This deletes the request and everyone in it for good.' },
    say: { button: 'Send a message', text: 'Everyone on this job reads it, and so can the Architekt. Names are not shown.' },
    thank: { button: 'Thank the crew', text: 'Once only. The crew of this job and the Architekt read it.' },
  },
  backup: {
    link: 'Download a copy of the ledger',
    text: 'Titles, names, prices and claims, without details or places. Keep the file to yourself.',
  },
  problems: {
    missing: 'Something is missing. Fill in every field that is not optional.',
    long: 'That is too long. Make it shorter.',
    spot: 'That place cannot be read. Check that the location is on the planet or moon you chose. For coordinates, choose a planet or moon, and give both latitude and longitude or neither. For space, choose a system and give a /showlocation line.',
    many: 'You have five requests open. Finish or withdraw one first.',
    often: 'You have posted twenty requests in a day. Come back tomorrow.',
    amount: 'Write each amount as a whole number, one billion aUEC at most.',
    loss: 'The harvester and the runner would cost more than the price.',
    late: 'That is no longer possible. Someone may have been faster.',
    unsent: 'The message was not sent. The job may be over, or you have sent twenty about it today.',
  },
};

/** The public count, at /tally/. */
export const tally = {
  title: 'The tally',
  link: 'The tally',
  text: 'What the Krypt has delivered. No names, and nothing about any one job.',
  done: (count: number) => (count === 1 ? '1 koffer delivered' : `${count} koffers delivered`),
  usual: (hours: number) =>
    hours < 48 ? `Usually there within ${hours === 1 ? 'an hour' : `${hours} hours`} of asking.` : `Usually there within ${Math.round(hours / 24)} days of asking.`,
};

/** Shown for the word blinked in Morse code on the entrance page. See ROADMAP.md. */
export const knox = [
  'You read the light.',
  'Knox is a vault on a deck that no station plan shows. Type descend if you mean to go down.',
];

/** Said next to the membership text on the front page. */
export const trailText =
  'The way into our Discord is not posted anywhere. It is hidden on this site, for whoever looks where others do not.';

/** The frame around the puzzles. The puzzles themselves are a private setting: see src/server/trail.ts. */
export const vault = {
  title: 'Knox',
  closed: 'The lift goes down, but the hatch at the bottom is welded shut. Come back later.',
  label: 'What is the word?',
  submit: 'Say it',
  wrong: 'The door stays shut. That is not the word.',
  hint: 'Ask the crew for a hint',
  again: 'Ask the crew again',
  waiting: 'Still stuck after half an hour at this door? Come back to this page and the crew will say more.',
  imageAlt: 'A camera frame that looks entirely black.',
  soundLabel: 'A recorded transmission. Its message is in the shape of the sound.',
  saveSound: 'Save the recording',
  back: 'Go back to the first way',
  handheld: 'On a phone or tablet? Several of these doors need a computer. The other way, below, does not.',
  behind: 'Doors behind you',
  join: 'Enter the Discord',
  notReady: 'The last lock is still being fitted. Your place is kept, so come back later.',
  changes: (day: string) => `These doors change on ${day}. After that, everybody starts again at the first one.`,
  kept: 'Your place, and when you got there, is kept in a cookie in this browser for 90 days, and nowhere else unless you add your name to the wall. Everything you need is on this site, in the game or on a public map. You never have to break in, guess at an account or look up a real person.',
};

/** The frame around the hunt for lost koffers. The hunt itself is a private setting: see src/server/salvage.ts. */
export const salvageText = {
  title: 'Salvage',
  closed: 'Nothing has been reported lost. Come back later.',
  tally: (found: number, all: number) => `${found} of ${all} recovered.`,
  label: 'What is the word?',
  submit: 'Log it',
  wrong: 'No koffer answers to that.',
  hint: 'Ask the crew for a hint',
  recovered: 'Recovered.',
  kept: 'This is for the sport of it and opens nothing. What you have found is kept in a cookie in this browser for 90 days, and nowhere else. Everything you need is on this site, in a free tool or on a public map.',
};

/** The page for an address that does not exist. */
export const lost = {
  title: 'This grave is empty',
  text: 'Nobody was ever buried here. You are digging, though, and we like that. Dig somewhere else.',
  back: 'Back to the hall',
};

/** Left in places that most visitors never look at. None of these is needed to get in. */
export const asides = {
  source: 'You looked under the hull plating. Most never do. Now watch the dark before you come aboard: it blinks.',
  console: 'You brought tools. Good. The Krypt keeps nothing in here, but it likes the company.',
  away: 'We can still see you',
  print: 'You made a hard copy. Somebody always does. We counted this one.',
};

/** Terminal commands that help does not list. The ones that do more are in src/scripts/extras.ts. */
export const whispers: Record<string, string[]> = {
  ls: ['koffers  dead-drops  ledger.sealed  blackbox.log  spare.koffer  lost.manifest  .knox'],
  'cat lost.manifest': ['Not every koffer arrived. Somebody should go and look. Type salvage.'],
  ping: ['Reply from the far end: 0 ms. Nothing is that close.'],
  traceroute: [
    '1  your helmet',
    '2  the relay everybody knows about',
    '3  * * *',
    '4  * * *',
    '5  here. You were always going to end up here.',
  ],
  netstat: ['1 connection open. Listening: more than one.'],
  'cat ledger.sealed': ['Sealed means sealed.'],
  'cat .knox': [knox[1]!],
  'cat blackbox.log': [
    '00:00  Undocked. One koffer aboard. Crew of two.',
    '00:41  Second heat signature behind us. It stops when we stop.',
    '01:10  Killed the engines and the lights. So did it.',
    '01:12  Counted the crew. Three.',
    '01:13  Counted again. Two. The koffer is on the other side of the hold.',
    '02:30  Docked. Koffer delivered on time.',
    'Nobody has claimed this recorder. It was found in the koffer.',
  ],
  'cat spare.koffer': ['It is locked, and nobody remembers what is in it. Type crack if you have a minute.'],
  sudo: ['There is one Architekt. It is not you.'],
  whoami: ['A seeker, so far. Your transponder says otherwise, but they usually do.'],
  hack: ['Nobody who does it says it. There is a spare koffer lying around if your hands are restless. Try ls.'],
  exit: ['The airlock is behind you. Type seal to close it, or jump if you are in a hurry.'],
  'self destruct': ['Requires two crew members. We only count one of you.'],
  'rm -rf /': ['Wiped. The backup docks in four minutes. It always does.'],
  architekt: ['Omniscient. So the question was heard before you typed it.'],
  hello: ['We do not do names here.'],
  bounty: ['Clean, as far as anyone will admit. Keep your hands where the station can see them.'],
  oxygen: ['You have plenty. Whoever is breathing with you has less.'],
  '42': ['Wrong ship.'],
};

/** Wording for src/scripts/extras.ts. These are for fun only and lead nowhere near the trail. */
export const extras = {
  scan: [
    ['Three contacts. Two are cargo haulers. The third is keeping your exact speed.', 'You could hail it.'],
    ['One contact, very cold, no transponder. It has been there longer than the station.', 'You could hail it.'],
    ['Nothing on the scanner. Nothing at all, not even us.'],
    ['One contact, directly above you. It is the size of a koffer.', 'You could hail it.'],
  ],
  hail: [
    'Unknown ship: "Wrong channel. Forget you had one."',
    'Unknown ship: "We are not here. Neither is the other one."',
    'Your own voice answers, four seconds before you speak.',
    'Unknown ship: "If you are going to stare, kill the lights first." Somebody aboard must know how. Try blackout.',
    'No answer. Then a knock, on the outside of the hull.',
    'Automated: "This vessel is unoccupied. The crew asks you to stop calling."',
  ],
  jump: 'Drive spooling. Hold on to something.',
  arrived: 'You dropped out somewhere else. Close enough.',
  dark: 'Main power is off. You have a helmet lamp. Type power, or press Escape, to bring it back.',
  lit: 'Main power is back. Nothing has moved. Probably.',
  crack: {
    start: 'The lock takes four digits, all different. You have eight tries before it notices you. Type four digits, or abort.',
    left: 'Tries left',
    placed: 'right and in place',
    misplaced: 'right but in the wrong place',
    shape: 'Four digits, all different. That one did not count.',
    open: 'Click. Inside is a smaller koffer, also locked, and a note: "Good hands. Nothing in here helps you get in anywhere." Type crack to try the smaller one.',
    shut: 'The lock noticed you and changed its mind. It was',
    abort: 'You put it back exactly where it was. Almost exactly.',
  },
};

/** What the Krypt says inside Discord. Requests, claims and ranks use the wording above as well. */
export const discord = {
  panel: 'Bring what you want found, or take up work. Only you see what opens.',
  kept: 'The Krypt keeps what you write in a request or a claim, the operations you sign up for, when you say you are on, what the treasury owes and pays you, and whether you asked for rank shout-outs, with your Discord ID and name. Details, places and messages are erased when a request ends.',
  buttons: { post: 'Post a request', mine: 'My jobs and open work', rank: 'My rank', back: 'Yes, do it', start: 'Start here', report: 'Private report' },
  pick: 'Open a request',
  more: (count: number) => `The first 25 of ${count} are listed.`,
  empty: 'You have asked for nothing, and nothing is waiting for you.',
  posted: 'Your request is in. A broker will name a price.',
  accept: (price: string) => `Agree to ${price}`,
  done: 'Done.',
  claimed: 'Claimed. It counts once the Architekt confirms it.',
  noRank: 'You have no rank yet. Ambassadors give the working roles.',
  above: 'You stand above the ladders.',
  rankLine: (role: string, rank: string, jobs: number) => `${role}: ${rank}, ${jobs} done.`,
  rankNext: (left: number, rank: string) => `${left} more to ${rank}.`,
  money: {
    title: 'The treasury',
    balance: 'On the treasury account',
    held: 'Held for clients',
    owed: 'Owed to members',
    own: 'The treasury’s own',
    due: 'To pay',
    nobody: 'Nothing is owed to anyone.',
    recent: 'Last entries',
    pick: 'Mark someone as paid',
    paid: (amount: string) => `I paid ${amount}`,
    send: (name: string, amount: string) => `Send ${amount} to ${name} in the game, then press the button.`,
    yours: 'You are owed',
    /** Discord shows the time to each reader in their own time zone. */
    payday: (seconds: number) => `Next payout: <t:${seconds}:F> (<t:${seconds}:R>)`,
    kinds: { in: 'Received from', owe: 'Owed to', out: 'Paid to' },
    mine: { in: 'You paid in', owe: 'You earned', out: 'You were paid' },
    problems: {
      settled: 'That job is already settled.',
      unfinished: 'That job has no price or is not delivered yet.',
      unpaid: 'Record the client’s payment for that job first, at least the full price.',
      more: 'That is more than is owed.',
      missing: 'There is no such entry.',
      amount: 'Write the amount as a whole number of aUEC, one billion at most.',
    },
  },
  /** Operation sign-ups. The seat keys are kept in the database, so change only the wording. */
  ops: {
    seats: { pilot: 'Pilot', gunner: 'Gunner', runner: 'Runner', guard: 'Guard', medic: 'Medic', any: 'Anywhere' },
    heading: (id: number) => `Operation ${id}`,
    when: (seconds: number) => `<t:${seconds}:F> (<t:${seconds}:R>)`,
    empty: 'Nobody has taken a seat yet. Press one below.',
    leave: 'Stand down',
    close: 'Close sign-ups',
    closed: 'Sign-ups are closed.',
    full: 'Every place on this operation is taken.',
    gone: 'This operation is closed or gone.',
    badTime: 'Write the time as 2027-01-31 20:00, in US Eastern time, within the next 90 days.',
    badTitle: 'Give the operation a name.',
  },
  split: {
    heading: (total: string) => `Crew split of ${total}`,
    pick: 'Who was on the run?',
    nobody: 'Choose who was on the run.',
    each: (count: number, share: string, percent: number) => `${count} on the run, ${share} each. The treasury keeps ${percent}% and what does not divide.`,
    warning: (total: string) => `Press only once all ${total} is on the treasury account. It is written down as received.`,
    record: 'Record it',
    recorded: 'Recorded. Pay it out from /ledger show.',
    small: 'That is too little to share among this crew.',
    gone: 'That split was already recorded, or is too old. Start again with /split.',
    badTotal: 'Write the total as a whole number of aUEC, one billion at most.',
    noCrew: 'Nobody has a seat on that operation. Choose the crew below.',
    note: (id: number) => `crew split ${id}`,
  },
  tonight: {
    title: 'On tonight',
    nobody: 'No harvester or runner has said they are on.',
    line: (member: string, parts: string, seconds: number) => `${member}: ${parts}, until <t:${seconds}:t>`,
    you: (seconds: number) => `You are listed until <t:${seconds}:t>.`,
    youNot: 'You are not listed.',
    on: 'I am on for 4 hours',
    off: 'Take me off',
  },
  price: {
    buy: (value: string) => `Bought at about ${value} a SCU`,
    sell: (value: string) => `Sold at about ${value} a SCU`,
    none: 'No trade price is known for that.',
    illegal: 'It is illegal cargo.',
    unknown: 'No cargo by that name. Start typing and pick one from the list.',
    broken: 'The price list does not answer. Try again in a minute.',
    source: 'Averages from uexcorp.space.',
    hint: 'Use /price to see what the cargo trades for.',
  },
  outsider: 'This is only for members of the Krypt server.',
  notYours: 'That is not yours to do.',
  open: (id: number) => `Open #${id}`,
  /** Posted in a channel or sent to one person. None of them says what a request is about. */
  notices: {
    posted: (id: number) => `Request #${id} waits for a price.`,
    agreed: (id: number) => `Request #${id} waits for a harvester.`,
    found: (id: number) => `Request #${id} waits for a runner.`,
    claim: 'A claim waits for your word. Use /claims.',
    escort: (id: number) => `Request #${id} wants a guard on the run. Answer here if you will stand watch.`,
    message: (id: number) => `Request #${id} has a new message.`,
    thanked: (id: number) => `Request #${id}: the seeker has thanked the crew.`,
    yours: (id: number, status: string) => `Request #${id}: ${status.toLowerCase()}.`,
  },
  commands: {
    panel: 'Put the request buttons in this channel',
    board: 'Your jobs and the work that is waiting',
    request: 'Ask the Krypt to find something',
    claim: 'Claim a recruit or a callout',
    claims: 'Judge the claims that are waiting',
    rank: 'See your rank',
    leave: 'Say where a koffer lies, with a place from the lists',
    ledger: 'The treasury’s ledger',
    owed: 'What the treasury owes you',
    report: 'Tell The Architekt something in private',
    shoutouts: 'Have your new ranks called out in the hall, or stop',
    op: 'Post an operation that members can sign up for',
    split: 'Share the take of a group run among its crew',
    tonight: 'Who is on to take a job',
    price: 'What a cargo is trading for',
  },
  forms: {
    price: 'Price for the seeker',
    harvesterPay: 'Pay for the harvester',
    runnerPay: 'Pay for the runner',
    found: 'Where does it lie?',
    left: 'Where do you leave it?',
  },
  options: {
    koffer: 'What kind of koffer?',
    what: 'What do you want? One line. No real names or accounts.',
    place: 'Where should it go? Type to search.',
    to: 'Additional info or where exactly (needed without a place)',
    details: 'What should the harvester know?',
    latitude: 'Latitude, in decimal degrees',
    longitude: 'Longitude, in decimal degrees',
    showlocation: 'Your /showlocation line, in space only. Choose a star system as place.',
    subject: 'Who you recruited, or which callout was settled',
    kind: 'Recruit or callout',
    job: 'The number of the request',
    where: 'Where exactly?',
    soon: 'How soon is it needed?',
    escort: 'Ask for a guard on the run',
    show: 'What is held, owed and paid',
    received: 'Write down aUEC the treasury received',
    settle: 'Turn a delivered job into pay for its workers',
    owe: 'Write down a bonus, bounty or refund',
    undo: 'Remove a wrong entry',
    member: 'Who',
    amount: 'aUEC',
    forJob: 'The request this money is for, if any',
    note: 'A few words',
    entry: 'The number of the entry',
    setting: 'On or off',
    title: 'What the operation is',
    time: 'US Eastern, as 2027-01-31 20:00',
    total: 'All the aUEC the run brought in',
    op: 'Take the crew from this operation',
    percent: 'The treasury’s share in percent',
    commodity: 'Type to search',
  },
  start: {
    title: '**Start here**',
    everyone: [
      'Read #the-tome. It is short.',
      'Say hello in #seekers-hall with the name you fly under.',
      'Want something found? Press Post a request. A broker names a price, and you agree to it or not.',
      'Something wrong, or someone? Press Private report. Only The Architekt reads it.',
    ],
    seeker: 'Working roles are offered, not asked for: an ambassador puts your name forward.',
    worker: 'Press My jobs and open work to see what waits for you, and /rank to see where you stand. /shoutouts on has new ranks called out in the hall.',
  },
  report: {
    title: 'Private report',
    what: 'What happened?',
    hint: 'Only The Architekt reads it. No real names or accounts.',
    sent: 'Sent. Only The Architekt reads it.',
    wait: 'You sent one within the last hour. Try again later.',
    failed: 'That did not go through. Tell The Architekt directly.',
    from: (who: string) => `Private report from ${who}`,
  },
  shoutouts: {
    on: 'From now on your new ranks are called out in the hall, once a day.',
    off: 'No more shout-outs for you.',
    line: (who: string, rank: string, role?: string) => `${who} is now ${rank}${role ? ` (${role})` : ''}.`,
  },
  reminders: {
    priced: (id: number) => `Request #${id} has a price and waits for your yes.`,
    hunting: (id: number) => `Request #${id} is still yours to find.`,
    carrying: (id: number) => `Request #${id} is still yours to carry.`,
    delivered: (id: number) => `Request #${id} was delivered. Press Koffer received once you have it.`,
    posted: (ids: string) => `Still waiting for a price: ${ids}.`,
    agreed: (ids: string) => `Still waiting for a harvester: ${ids}.`,
    found: (ids: string) => `Still waiting for a runner: ${ids}.`,
    event: (name: string, seconds: number) => `${name} starts <t:${seconds}:F> (<t:${seconds}:R>).`,
    payday: 'It is payday, and somebody is owed. Use /ledger show.',
  },
  night: { name: 'Krypt night', description: 'The Architekt picks what we play. Press Interested if you are in.', where: 'Open Comms, then in the Verse' },
};

/** The monthly night, said on the front page. src/scripts/night.ts works out the date of the next one. */
export const nights = {
  text: 'One night a month we all turn out: the Saturday closest to the 15th, at 7 pm Eastern.',
  next: 'Next',
  /** The day of the first one, and what it is called. */
  first: '2027-01-16',
  firstName: 'The first koffer',
};

/**
 * What a client can count on, and common questions, at /clients/. It states how the board works,
 * so check it against src/server/board.ts when a rule changes.
 */
export const clients = {
  title: 'What to expect',
  link: 'What to expect',
  text: 'Read this before you ask us for something.',
  sections: [
    {
      name: 'Who sees your request',
      text: [
        'Only brokers and the Architekt see who is asking.',
        'What you want, and your notes for the harvester, are read by brokers and harvesters. Where it goes is told to your broker, your runner and the Architekt.',
        'Details and places are erased when the request ends.',
      ],
    },
    {
      name: 'What it costs',
      text: [
        'A broker names a price. Nothing starts until you agree to it.',
        'Every price is in aUEC and paid inside the game. Never pay or accept real money.',
      ],
    },
    {
      name: 'How to cancel',
      text: [
        'You can withdraw a request until a harvester takes it. After that, ask your broker to call the deal off.',
        'When the koffer reaches you, press "Koffer received". Left alone, a delivered job closes after three days, so speak up before then if it is not there.',
      ],
    },
    {
      name: 'What we will not take',
      text: [
        'Anything outside the game: real names, addresses or accounts, real hacking, or anything paid in real money.',
        'Exploits, cheats or duping.',
        'Harassment, or griefing dressed up as roleplay.',
      ],
    },
  ],
  faqTitle: 'Questions people ask',
  faq: [
    { ask: 'Does it cost anything to join?', answer: 'No. There are no dues and nothing is sold for real money.' },
    { ask: 'Do I have to join to ask for something?', answer: 'No. Sign in with Discord and post it on the board.' },
    { ask: 'How long does a job take?', answer: 'We promise no time. A hunt or a delivery that goes quiet for seven days is offered to someone else.' },
    { ask: 'How many requests can I have open?', answer: 'Five at once.' },
    { ask: 'Do I need a ship?', answer: 'Not to ask for something. Carrying koffers is the runner’s work.' },
    { ask: 'How often do I have to play?', answer: 'There is no minimum. Play when you can, and do what you said you would.' },
    { ask: 'Can I be in another organization too?', answer: 'Yes. Keep what you hear in one out of the other.' },
    { ask: 'How old do I have to be?', answer: 'At least 13, which is Discord’s own minimum.' },
  ],
};

/** What the site keeps about people, at /privacy/. Change it whenever what is stored changes. */
export const privacy = {
  title: 'What we keep',
  link: 'Privacy',
  text: 'As little as we can. There is no advertising, no visitor tracking and nothing is sold.',
  sections: [
    { name: 'Signing in', text: [enlist.kept] },
    { name: 'The board and the claims', text: [enlist.keptByBoard] },
    { name: 'The vault', text: ['The doors and the salvage list keep your place, and the doors when you got there, in cookies in your browser, and nowhere else.'] },
    {
      name: 'The wall of keyholders',
      text: ['Nobody is listed unless they ask. If you finish the doors and add your name, we store your Discord ID and name, which set of doors it was and when you finished. Members who are signed in can read the names. You can take yours off on the wall, the Architekt can take it off, and it is in the private copy of the ledger.'],
    },
    {
      name: 'The host',
      text: ['The site runs on Vercel and its database on Neon. Like any web host, Vercel records technical details of visits, such as your IP address, for a while.'],
    },
    {
      name: 'Getting yours removed',
      text: [
        'Sign in and press "Forget me" at the foot of your dossier. It works once none of your jobs are still open and the treasury owes and holds nothing of yours.',
        'Copies of the ledger made before then still hold your name until the Architekt deletes them. So does anything another member wrote about you in a claim: ask the Architekt, in our Discord.',
      ],
    },
  ],
};
