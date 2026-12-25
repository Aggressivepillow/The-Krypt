/**
 * Tells Discord which commands the Krypt has. Runs after each live build on Vercel, and does
 * nothing anywhere else. A failure is reported and does not stop the build.
 */
import { board, claims, discord as words, koffers } from '../src/data/krypt.ts';

const { VERCEL_ENV, DISCORD_BOT_TOKEN: token, DISCORD_CLIENT_ID: app, DISCORD_SERVER_ID: server } = process.env;
if (VERCEL_ENV !== 'production' || !token || !app || !server) process.exit(0);

const { commands: does, options: asks } = words;
const TEXT = 3;
const NUMBER = 4;
const option = (name: string, description: string, extra: object = {}) => ({ type: TEXT, name, description, ...extra });
const where = [
  option('place', asks.place, { autocomplete: true }),
  option('latitude', asks.latitude, { max_length: 20 }),
  option('longitude', asks.longitude, { max_length: 20 }),
  option('showlocation', asks.showlocation, { max_length: 200 }),
];
const sub = (name: string, description: string, options: object[] = []) => ({ type: 1, name, description, options });
const member = { type: 6, name: 'member', description: asks.member, required: true };
const amount = option('amount', asks.amount, { required: true, max_length: 16 });
const job = (description: string, required: boolean) => ({ type: NUMBER, name: 'job', description, required, min_value: 1 });
// "0" hides a command from all but the server's administrators. The site checks the role as well.
const owner = { default_member_permissions: '0' };

const commands = [
  { name: 'board', description: does.board },
  {
    name: 'request',
    description: does.request,
    options: [
      option('koffer', asks.koffer, { required: true, choices: koffers.map((k) => ({ name: k.name, value: k.id })) }),
      option('what', asks.what, { required: true, max_length: 80 }),
      ...where,
      option('to', asks.to, { max_length: 200 }),
      option('details', asks.details, { max_length: 1000 }),
      { type: NUMBER, name: 'soon', description: asks.soon, choices: Object.entries(board.soon).map(([value, name]) => ({ name, value: Number(value) })) },
      // 5 is a yes or no.
      { type: 5, name: 'escort', description: asks.escort },
    ],
  },
  {
    name: 'leave',
    description: does.leave,
    options: [
      { type: NUMBER, name: 'job', description: asks.job, required: true, min_value: 1 },
      option('where', asks.where, { required: true, max_length: 200 }),
      ...where,
    ],
  },
  {
    name: 'claim',
    description: does.claim,
    options: [
      option('kind', asks.kind, { required: true, choices: Object.entries(claims.kinds).map(([value, k]) => ({ name: k.name, value })) }),
      option('subject', asks.subject, { required: true, max_length: 100 }),
    ],
  },
  { name: 'rank', description: does.rank },
  { name: 'tonight', description: does.tonight },
  { name: 'price', description: does.price, options: [option('commodity', asks.commodity, { required: true, autocomplete: true })] },
  {
    name: 'op',
    description: does.op,
    ...owner,
    options: [option('title', asks.title, { required: true, max_length: 80 }), option('time', asks.time, { required: true, max_length: 16 })],
  },
  {
    name: 'split',
    description: does.split,
    ...owner,
    options: [
      option('total', asks.total, { required: true, max_length: 16 }),
      { type: NUMBER, name: 'op', description: asks.op, min_value: 1 },
      { type: NUMBER, name: 'percent', description: asks.percent, min_value: 0, max_value: 100 },
    ],
  },
  { name: 'owed', description: does.owed },
  { name: 'report', description: does.report },
  {
    name: 'shoutouts',
    description: does.shoutouts,
    options: [option('setting', asks.setting, { required: true, choices: [{ name: 'on', value: 'on' }, { name: 'off', value: 'off' }] })],
  },
  {
    name: 'ledger',
    description: does.ledger,
    ...owner,
    options: [
      sub('show', asks.show),
      sub('received', asks.received, [member, amount, job(asks.forJob, false)]),
      sub('settle', asks.settle, [job(asks.job, true)]),
      sub('owe', asks.owe, [member, amount, option('note', asks.note, { required: true, max_length: 100 }), job(asks.forJob, false)]),
      sub('undo', asks.undo, [{ type: NUMBER, name: 'entry', description: asks.entry, required: true, min_value: 1 }]),
    ],
  },
  { name: 'claims', description: does.claims, ...owner },
  { name: 'panel', description: does.panel, ...owner },
];

try {
  const response = await fetch(`https://discord.com/api/v10/applications/${app}/guilds/${server}/commands`, {
    method: 'PUT',
    headers: { authorization: `Bot ${token}`, 'content-type': 'application/json' },
    body: JSON.stringify(commands),
    signal: AbortSignal.timeout(15000),
  });
  console.log(response.ok ? `Discord has ${commands.length} commands` : `Discord answered ${response.status} to the commands`);
} catch {
  console.log('Could not reach Discord to set the commands');
}
