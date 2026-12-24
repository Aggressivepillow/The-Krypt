import { discord as words, ladders } from '../../data/krypt';
import type { BotConfig } from '../config';
import { query } from '../db';
import { visitorFrom, type Visitor } from '../discord';
import { readStandings, type Standing } from '../rank';
import { toChannel } from './announce';
import { discordCall } from './api';
import { say, type Message } from './view';

/** New ranks, called out in the hall for members who asked for it. Looked at once a day. */

type Seen = Record<string, number>;
const HALL = 'seekers-hall';

/** A ladder, or the rank above them all, and how high the member stands on it. */
function place({ role, rank }: Standing): [key: string, height: number] {
  if (!role) return ['above', 0];
  return [role.id, ladders.find((ladder) => ladder.id === role.id)!.ranks.findIndex((r) => r.name === rank.name)];
}

/** Never lowered, so that a job struck and done again is not called out twice. */
const raise = (seen: Seen, standings: Standing[]): Seen =>
  standings.map(place).reduce((all, [key, height]) => ({ ...all, [key]: Math.max(height, all[key] ?? 0) }), seen);

const save = (id: string, seen: Seen) =>
  query(
    'INSERT INTO shoutouts (member_id, seen) VALUES ($1, $2) ON CONFLICT (member_id) DO UPDATE SET seen = $2',
    [id, JSON.stringify(seen)],
  );
const forget = (id: string) => query('DELETE FROM shoutouts WHERE member_id = $1', [id]);

export async function setShoutouts(visitor: Visitor, on: boolean): Promise<Message> {
  if (!on) {
    await forget(visitor.id);
    return say(words.shoutouts.off);
  }
  // What the member already holds is not news.
  const standings = await readStandings(visitor);
  await save(visitor.id, standings === 'unknown' ? {} : raise({}, standings));
  return say(words.shoutouts.on);
}

async function callOut(config: BotConfig, id: string, seen: Seen): Promise<void> {
  let member: Record<string, unknown> & { user: Record<string, unknown> };
  try {
    member = await discordCall(config, 'member', 'GET', `/guilds/${config.server.id}/members/${id}`);
  } catch (error) {
    // Somebody who has left is forgotten.
    if (error instanceof Error && error.message.includes(' 404 ')) await forget(id);
    else throw error;
    return;
  }
  const standings = await readStandings(visitorFrom(config, member.user, member));
  if (standings === 'unknown') return;
  const news = standings.filter((standing) => {
    const [key, height] = place(standing);
    // A role just given starts quietly. The rank above them all is news the first time.
    return key === 'above' ? !(key in seen) : key in seen && height > seen[key]!;
  });
  for (const { rank, role } of news) {
    if (!(await toChannel(config, HALL, '', words.shoutouts.line(`<@${id}>`, rank.name, role?.name)))) return;
  }
  await save(id, raise(seen, standings));
}

export async function callOutRanks(config: BotConfig): Promise<void> {
  const rows = await query<{ member_id: string; seen: Seen }>('SELECT member_id, seen FROM shoutouts LIMIT 100', []);
  for (const { member_id: id, seen } of rows) {
    try {
      await callOut(config, id, seen);
    } catch (error) {
      console.error('A shout-out failed:', error instanceof Error ? error.name : 'unknown');
    }
  }
}
