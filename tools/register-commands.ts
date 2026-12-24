/**
 * Tells Discord which commands the Krypt has. Runs after each live build on Vercel, and does
 * nothing anywhere else. A failure is reported and does not stop the build.
 */
import { claims, discord as words, koffers } from '../src/data/krypt.ts';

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
