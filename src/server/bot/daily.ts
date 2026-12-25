import { architekt, discord as words } from '../../data/krypt';
import { tidy } from '../board';
import { readBotConfig, type BotConfig } from '../config';
import { boardIsOpen, query } from '../db';
import { readLedger } from '../money';
import { monthlyNight, nextPayday } from '../payday';
import { BROKERS, fresh, toChannel, WORK } from './announce';
import { discordCall } from './api';
import { toArchitekt } from './report';
import { callOutRanks } from './shoutouts';
import { button, code, quiet, rows } from './view';

/**
 * What the Krypt does once a day. Each task stands alone and is safe to run twice: what has been
 * said is marked in the notices table. The route that calls these is the site's daily run.
 */

const HALL = 'seekers-hall';
const DAY = 24 * 60 * 60 * 1000;

const mark = (job: number, what: string) =>
  query(
    'INSERT INTO notices (job, what) VALUES ($1, $2) ON CONFLICT (job, what) DO UPDATE SET sent_at = now()',
    [job, what],
  );

/** Requests that have sat this long in one step, and have not been reminded of it since they got there. */
const stalled = (status: string, days: number) =>
  query<{ id: number; seeker_id: string; harvester_id: string; runner_id: string }>(
    `SELECT id, seeker_id, harvester_id, runner_id FROM requests r
     WHERE status = $1 AND updated_at < now() - make_interval(days => $2) AND NOT EXISTS
       (SELECT 1 FROM notices n WHERE n.job = r.id AND n.what = 'remind ' || $1 AND n.sent_at >= r.updated_at)
     ORDER BY id LIMIT 25`,
    [status, days],
  );

/** A step that waits for one person, who that is, and after how many days they are reminded. */
const OWN = [
  ['priced', 'seeker_id', 2],
  ['hunting', 'harvester_id', 3],
  ['carrying', 'runner_id', 3],
  ['delivered', 'seeker_id', 1],
] as const;
/** A step that waits for anyone with a role. */
const OPEN = [['posted', BROKERS, 'broker'], ['agreed', WORK, 'harvester'], ['found', WORK, 'runner']] as const;

async function remindJobs(config: BotConfig): Promise<void> {
  await tidy();
  for (const [status, who, days] of OWN) {
    for (const row of await stalled(status, days)) {
      try {
        const channel = await discordCall<{ id: string }>(config, 'direct channel', 'POST', '/users/@me/channels', { recipient_id: row[who] });
        await discordCall(config, 'direct message', 'POST', `/channels/${channel.id}/messages`, {
          content: words.reminders[status](row.id), allowed_mentions: quiet,
          components: rows([button(`open:${row.id}`, words.open(row.id), 1)]),
        });
      } catch {
        // Members can close their direct messages. The request still shows under "My jobs".
      }
      await mark(row.id, `remind ${status}`);
    }
  }
  // One line for each queue, however many wait in it.
  for (const [status, channel, role] of OPEN) {
    const waiting = await stalled(status, 2);
    const list = waiting.map((row) => `#${row.id}`).join(', ');
    if (waiting.length && (await toChannel(config, channel, role, words.reminders[status](list)))) {
      for (const row of waiting) await mark(row.id, `remind ${status}`);
    }
  }
}

interface Event { id: string; name: string; status: number; scheduled_start_time: string }
/** 1 is an event that has not started. */
const events = async (config: BotConfig) =>
  (await discordCall<Event[]>(config, 'event list', 'GET', `/guilds/${config.server.id}/scheduled-events`))
    .filter((event) => event.status === 1);

/** Says in the hall what starts within the next day. */
async function remindEvents(config: BotConfig): Promise<void> {
  for (const event of await events(config)) {
    const start = Date.parse(event.scheduled_start_time);
    // A little over a day, since the daily run is not on the minute.
    if (!(start > Date.now() && start <= Date.now() + DAY + 2 * 60 * 60 * 1000)) continue;
    const what = `event ${event.id} ${start}`;
    const [told] = await query('SELECT 1 FROM notices WHERE job = 0 AND what = $1', [what]);
    if (!told && (await toChannel(config, HALL, '', words.reminders.event(code(event.name), start / 1000)))) await mark(0, what);
  }
}

/** Puts the next monthly night into the server's events, once. A cancelled one stays cancelled. */
async function planNight(config: BotConfig): Promise<void> {
  const now = new Date();
  const [night] = [0, 1]
    .map((ahead) => monthlyNight(now.getUTCFullYear(), now.getUTCMonth() + ahead))
    .filter((when) => when.getTime() > now.getTime() + DAY);
  if (!night || night.getTime() > now.getTime() + 35 * DAY) return;
  const what = `night ${night.toISOString().slice(0, 7)}`;
  if (!(await fresh(0, what))) return;
  // An event made by hand near that evening is the month's night.
  const planned = (await events(config)).some((e) => Math.abs(Date.parse(e.scheduled_start_time) - night.getTime()) < 3 * DAY);
  if (planned) return;
  try {
    await discordCall(config, 'event', 'POST', `/guilds/${config.server.id}/scheduled-events`, {
      name: words.night.name,
      description: words.night.description,
      privacy_level: 2,
      entity_type: 3,
      entity_metadata: { location: words.night.where },
      scheduled_start_time: night.toISOString(),
      scheduled_end_time: new Date(night.getTime() + 2 * 60 * 60 * 1000).toISOString(),
    });
  } catch (error) {
    await query('DELETE FROM notices WHERE job = 0 AND what = $1', [what]);
    throw error;
  }
}

/** On the day of a payout, if anything is owed. */
async function remindPayday(config: BotConfig): Promise<void> {
  const payday = nextPayday();
  if (payday.getTime() - Date.now() > DAY) return;
  const what = `${architekt.id} ${payday.toISOString().slice(0, 10)}`;
  const [told] = await query('SELECT 1 FROM notices WHERE job = 0 AND what = $1', [what]);
  if (told || !(await readLedger()).due.length) return;
  if (await toArchitekt(config, words.reminders.payday)) await mark(0, what);
}

const task = (name: string, work: (config: BotConfig) => Promise<void>) => ({
  name,
  /** Does nothing until the Discord side and the database are set up. */
  run: async () => {
    const config = readBotConfig();
    if (config && boardIsOpen()) await work(config);
  },
});

export const botTasks = [
  task('job reminders', remindJobs),
  task('event reminders', remindEvents),
  task('monthly night', planNight),
  task('payday reminder', remindPayday),
  task('rank shout-outs', callOutRanks),
];
