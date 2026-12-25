import { waitUntil } from '@vercel/functions';
import { architekt, board, hitSquad, discord as words } from '../../data/krypt';
import { readRow } from '../board';
import { readBotConfig, type BotConfig } from '../config';
import { query } from '../db';
import type { Visitor } from '../discord';
import { discordCall } from './api';
import { button, quiet, rows } from './view';

/**
 * Tells people that something moved. A notice carries the number of a request and nothing else;
 * what it is about shows only to someone who presses the button and may see it.
 */

/** The channels of the Krypt server, found by name. */
export const BROKERS = 'brokers-table';
export const WORK = 'jobs';

export const roleId = (config: BotConfig, role: string) => [...config.server.roles].find(([, name]) => name === role)?.[0];

/** True once an hour for each thing a request can be announced as. */
export async function fresh(job: number, what: string): Promise<boolean> {
  const rows = await query(
    `INSERT INTO notices (job, what) VALUES ($1, $2)
     ON CONFLICT (job, what) DO UPDATE SET sent_at = now() WHERE notices.sent_at < now() - interval '1 hour'
     RETURNING job`,
    [job, what],
  );
  return rows.length > 0;
}

/** False when nothing was sent. */
export async function toChannel(config: BotConfig, name: string, role: string, text: string, id?: number): Promise<boolean> {
  if (id && !(await fresh(id, role))) return false;
  const channels = await discordCall<{ id: string; name: string; type: number }[]>(
    config, 'channel list', 'GET', `/guilds/${config.server.id}/channels`,
  );
  // 0 is a text channel.
  const channel = channels.find((c) => c.type === 0 && c.name === name);
  if (!channel) {
    console.error(`The Discord server has no channel called ${name}`);
    return false;
  }
  const ping = roleId(config, role);
  await discordCall(config, 'notice', 'POST', `/channels/${channel.id}/messages`, {
    content: ping ? `<@&${ping}> ${text}` : text,
    allowed_mentions: ping ? { ...quiet, roles: [ping] } : quiet,
    components: id ? rows([button(`open:${id}`, words.open(id), 1)]) : [],
  });
  return true;
}

async function toMember(config: BotConfig, member: string, id: number, status: string, text: string): Promise<void> {
  if (!(await fresh(id, `${status} ${member}`))) return;
  try {
    const channel = await discordCall<{ id: string }>(config, 'direct channel', 'POST', '/users/@me/channels', { recipient_id: member });
    await discordCall(config, 'direct message', 'POST', `/channels/${channel.id}/messages`, {
      content: text, allowed_mentions: quiet, components: rows([button(`open:${id}`, words.open(id), 1)]),
    });
  } catch {
    // Members can close their direct messages. The request still shows under "My jobs".
  }
}

async function tell(config: BotConfig, visitor: Visitor, id: number, action: string): Promise<void> {
  if (action === 'strike') return;
  const row = await readRow(id);
  if (!row) return;
  const { notices } = words;
  const jobs: Promise<unknown>[] = [];
  const people = new Set([row.seeker_id, row.broker_id, row.harvester_id, row.runner_id]);
  // Neither moves the job: only the others on it hear of it.
  if (action === 'say' || action === 'thank') {
    for (const person of people) {
      if (!person || person === visitor.id) continue;
      const [what, line] = action === 'say' ? ['message', notices.message(id)] : ['thanks', notices.thanked(id)];
      jobs.push(toMember(config, person, id, what!, line!));
    }
    await Promise.all(jobs);
    return;
  }
  if (row.status === 'posted') jobs.push(toChannel(config, BROKERS, 'broker', notices.posted(id), id));
  if (row.status === 'agreed') jobs.push(toChannel(config, WORK, 'harvester', notices.agreed(id), id));
  if (row.status === 'found') jobs.push(toChannel(config, WORK, 'runner', notices.found(id), id));
  if (row.status === 'found' && row.escort) jobs.push(toChannel(config, WORK, hitSquad.id, notices.escort(id), id));
  // Everyone on the job hears where it stands, except whoever just moved it. A new request has nobody.
  for (const person of people) {
    if (person && person !== visitor.id && action !== 'post') {
      jobs.push(toMember(config, person, id, row.status, notices.yours(id, board.statuses[row.status])));
    }
  }
  await Promise.all(jobs);
}

/** Runs after the answer has gone out, and never makes a change fail. */
function later(work: (config: BotConfig) => Promise<void>): void {
  waitUntil((async () => {
    const config = readBotConfig();
    if (config) await work(config);
  })().catch((error) => console.error('A Discord notice failed:', error instanceof Error ? error.name : 'unknown')));
}

export const announce = (visitor: Visitor, id: number, action: string) => later((config) => tell(config, visitor, id, action));
export const announceClaim = () => later(async (config) => {
  await toChannel(config, WORK, architekt.id, words.notices.claim);
});
