import { discord as words } from '../../data/krypt';
import type { BotConfig } from '../config';
import { query } from '../db';
import type { Visitor } from '../discord';
import { cleanText } from '../text';
import { fresh } from './announce';
import { discordCall } from './api';
import { block, code, quiet, say, type Message } from './view';

/**
 * A member's private word to the Architekt. It is posted to a channel and not kept here: only the
 * time of a member's last report is, so that one member cannot flood it.
 */
export const REPORTS = 'reports';
const MAX = 1000;
const VIEW = 1n << 10n;

export const reportModal = () => ({
  type: 9,
  data: {
    custom_id: 'report',
    title: words.report.title,
    components: [{
      type: 18,
      label: words.report.what,
      description: words.report.hint,
      component: { type: 4, custom_id: 'what', style: 2, max_length: MAX, required: true },
    }],
  },
});

interface Channel { id: string; name: string; type: number; permission_overwrites?: { id: string; deny: string }[] }

/**
 * Posts to the reports channel and pings the server's owner. Only to a channel that is closed to
 * everyone: a channel of that name that anybody can read gets nothing.
 */
export async function toArchitekt(config: BotConfig, text: string): Promise<boolean> {
  const { id } = config.server;
  const channels = await discordCall<Channel[]>(config, 'channel list', 'GET', `/guilds/${id}/channels`);
  const channel = channels.find((c) => c.type === 0 && c.name === REPORTS
    && c.permission_overwrites?.some((o) => o.id === id && (BigInt(o.deny) & VIEW) !== 0n));
  if (!channel) {
    console.error(`The Discord server has no private channel called ${REPORTS}`);
    return false;
  }
  const { owner_id: owner } = await discordCall<{ owner_id: string }>(config, 'server', 'GET', `/guilds/${id}`);
  await discordCall(config, 'report', 'POST', `/channels/${channel.id}/messages`, {
    content: `<@${owner}> ${text}`,
    allowed_mentions: { ...quiet, users: [owner] },
  });
  return true;
}

export async function fileReport(config: BotConfig, visitor: Visitor, typed: string): Promise<Message> {
  const what = cleanText(typed).slice(0, MAX);
  if (!what) return say(words.report.failed);
  const mark = `report ${visitor.id}`;
  if (!(await fresh(0, mark))) return say(words.report.wait);
  let sent = false;
  try {
    sent = await toArchitekt(config, `${words.report.from(`<@${visitor.id}> ${code(visitor.name)}`)}\n${block(what)}`);
  } catch (error) {
    console.error('A report did not go out:', error instanceof Error ? error.name : 'unknown');
  }
  // One that did not arrive does not use up the hour.
  if (!sent) await query('DELETE FROM notices WHERE job = 0 AND what = $1', [mark]);
  return say(sent ? words.report.sent : words.report.failed);
}
