import { discord as words } from '../../data/krypt';
import type { BotConfig } from '../config';
import { visitorFrom } from '../discord';
import type { Interaction } from './handle';
import { say, type Message } from './view';

/** What a newcomer does first. It needs no database, so it answers at once. */
export function startHere(config: BotConfig, i: Interaction): Message {
  if (!i.member || i.guild_id !== config.server.id) return say(words.outsider);
  const { roles } = visitorFrom(config, i.member.user, i.member);
  const steps = words.start.everyone.map((step, n) => `${n + 1}. ${step}`);
  return say([words.start.title, ...steps, roles.length ? words.start.worker : words.start.seeker].join('\n'));
}
