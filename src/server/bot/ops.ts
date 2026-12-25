import { board, discord as words, roles } from '../../data/krypt';
import { isArchitekt, MAX_PRICE, readAmount, readId } from '../board';
import type { BotConfig } from '../config';
import { visitorFrom, type Visitor } from '../discord';
import { amount } from '../format';
import { TREASURY_PERCENT } from '../money';
import {
  clearReady, closeOp, createSplit, leaveSeat, MAX_SEATS, readOp, readReady, readSplit, recordSplit, setCrew, setReady, shareOf,
  takeSeat, type Op, type Person, type Split,
} from '../ops';
import { commodities } from '../prices';
import type { Interaction } from './handle';
import { button, code, quiet, rows, say, type Message } from './view';

/** Operation sign-ups, crew splits, the "on tonight" list and cargo prices inside Discord. */

const LILAC = 0xb9a0e6;
const seconds = (when: Date) => Math.floor(when.getTime() / 1000);
const mention = (person: Person) => `<@${person.id}>`;

/** The public message of an operation. */
export function opView(op: Op): Message {
  const { ops } = words;
  const seats = Object.entries(ops.seats);
  const lines = seats.flatMap(([seat, name]) => {
    const taken = op.seats.filter((s) => s.seat === seat);
    return taken.length ? [`**${name}** (${taken.length}): ${taken.map(mention).join(', ')}`] : [];
  });
  return {
    content: '',
    embeds: [{
      title: ops.heading(op.id),
      description: [code(op.title), ops.when(seconds(op.starts)), '', ...(lines.length ? lines : op.closed ? [] : [ops.empty]),
        ...(op.closed ? ['', ops.closed] : [])].join('\n'),
      color: LILAC,
    }],
    components: op.closed ? [] : [
      ...rows(seats.map(([seat, name]) => button(`opsit:${op.id}:${seat}`, name, 1))),
      ...rows([button(`opleave:${op.id}`, ops.leave), button(`opclose:${op.id}`, ops.close)]),
    ],
    allowed_mentions: quiet,
  };
}

/** A press on an operation: the new message, or words for only the person who pressed. */
export async function opPress(visitor: Visitor, verb: string, idText: string, seat: string): Promise<Message | string> {
  const id = readId(idText);
  if (!id) return words.ops.gone;
  if (verb === 'opclose') {
    if (!isArchitekt(visitor)) return words.notYours;
    await closeOp(id);
  } else if (verb === 'opleave') {
    await leaveSeat(id, visitor.id);
  } else if (!Object.hasOwn(words.ops.seats, seat)) {
    return words.notYours;
  } else if (!(await takeSeat(id, visitor, seat))) {
    const op = await readOp(id);
    return op && !op.closed ? words.ops.full : words.ops.gone;
  }
  const op = await readOp(id);
  return op ? opView(op) : words.ops.gone;
}

function splitView(split: Split, note?: string): Message {
  const { split: text } = words;
  const share = shareOf(split);
  const total = amount(split.total);
  const lines = [
    note,
    `**${text.heading(total)}**`,
    ...(split.crew.length ? [split.crew.map(mention).join(', '), text.each(split.crew.length, amount(share), split.percent)] : [text.nobody]),
    ...(share > 0 ? [text.warning(total)] : split.crew.length ? [text.small] : []),
  ].filter(Boolean);
  // 5 is Discord's list of members.
  const picker = {
    type: 1,
    components: [{
      type: 5, custom_id: `crew:${split.id}`, placeholder: text.pick, min_values: 1, max_values: MAX_SEATS,
      default_values: split.crew.map((p) => ({ id: p.id, type: 'user' })),
    }],
  };
  return say(lines.join('\n'), [picker, ...(share > 0 ? rows([button(`splitdo:${split.id}:${share}:${split.crew.length}`, text.record, 1)]) : [])]);
}

export async function splitCommand(visitor: Visitor, options: Record<string, string>): Promise<Message> {
  if (!isArchitekt(visitor)) return say(words.notYours);
  const data = new FormData();
  data.set('amount', options.total ?? '');
  const total = readAmount(data, 'amount');
  const percent = Number(options.percent ?? TREASURY_PERCENT);
  if (!total || total > MAX_PRICE) return say(words.split.badTotal);
  if (!Number.isInteger(percent) || percent < 0 || percent > 100) return say(words.notYours);
  const id = options.op ? readId(options.op) : null;
  const op = id ? await readOp(id) : null;
  const crew = (op?.seats ?? []).map(({ id: member, name }) => ({ id: member, name }));
  return splitView(await createSplit(total, percent, crew), options.op && !crew.length ? words.split.noCrew : undefined);
}

export async function splitCrew(config: BotConfig, visitor: Visitor, i: Interaction, idText: string): Promise<Message> {
  if (!isArchitekt(visitor)) return say(words.notYours);
  const id = readId(idText);
  const { users = {}, members = {} } = i.data?.resolved ?? {};
  const crew = (i.data?.values ?? []).flatMap((member) => {
    const user = users[member];
    // A bot takes no share.
    if (!user || user.bot) return [];
    const { id: who, name } = visitorFrom(config, user, members[member]);
    return [{ id: who, name }];
  });
  const split = id ? await setCrew(id, crew) : null;
  return split ? splitView(split) : say(words.split.gone);
}

/** The button carries the share and the number of people, so that it records only what it showed. */
export async function splitRecord(visitor: Visitor, idText: string, share: string, count: string): Promise<Message> {
  if (!isArchitekt(visitor)) return say(words.notYours);
  const id = readId(idText);
  const split = id ? await readSplit(id) : null;
  if (!split) return say(words.split.gone);
  if (String(shareOf(split)) !== share || String(split.crew.length) !== count || shareOf(split) < 1) return splitView(split);
  return say((await recordSplit(split, visitor, words.split.note(split.id))) ? words.split.recorded : words.split.gone);
}

const WORKERS = ['harvester', 'runner'];

export async function tonight(visitor: Visitor, change?: string): Promise<Message> {
  const parts = visitor.roles.filter((role) => WORKERS.includes(role));
  const all = isArchitekt(visitor) || visitor.roles.includes('broker');
  if (!all && !parts.length) return say(words.notYours);
  if (change === 'on' && parts.length) {
    await setReady(visitor, parts.map((part) => roles.find((r) => r.id === part)!.name).join(', '));
  }
  if (change === 'off') await clearReady(visitor.id);
  const { tonight: text } = words;
  const listed = await readReady();
  const mine = listed.find((p) => p.id === visitor.id);
  const lines = [`**${text.title}**`];
  // Workers see only their own line. Who else is about is for those who hand out the work.
  if (all) lines.push(...(listed.length ? listed.map((p) => text.line(mention(p), p.parts, seconds(p.until))) : [text.nobody]));
  if (parts.length) lines.push(mine ? text.you(seconds(mine.until)) : text.youNot);
  return say(lines.join('\n'), parts.length ? rows([button('ready:on', text.on, 1), button('ready:off', text.off)]) : []);
}

const mayPrice = (visitor: Visitor) => isArchitekt(visitor) || visitor.roles.includes('broker');

export async function price(visitor: Visitor, wanted = ''): Promise<Message> {
  if (!mayPrice(visitor)) return say(words.notYours);
  const { price: text } = words;
  let list;
  try {
    list = await commodities();
  } catch {
    console.error('Could not read the UEX price list');
    return say(text.broken);
  }
  const found = list.find((c) => String(c.id) === wanted) ?? list.find((c) => c.name.toLowerCase() === wanted.trim().toLowerCase());
  if (!found) return say(text.unknown);
  const value = (n: number) => `${amount(Math.round(n))}`;
  const lines = [
    `**${code(found.name)}**`,
    ...(found.price_buy > 0 ? [text.buy(value(found.price_buy))] : []),
    ...(found.price_sell > 0 ? [text.sell(value(found.price_sell))] : []),
    ...(found.price_buy > 0 || found.price_sell > 0 ? [] : [text.none]),
    ...(found.is_illegal ? [text.illegal] : []),
    `-# ${text.source} ${board.payment}`,
  ];
  return say(lines.join('\n'));
}

/** Names that match what has been typed. Discord gives no second chance, so it does not wait long. */
export async function priceChoices(wanted: string): Promise<{ name: string; value: string }[]> {
  const list = await Promise.race([
    commodities().catch(() => []),
    new Promise<[]>((resolve) => setTimeout(() => resolve([]), 2000).unref()),
  ]);
  return list.filter((c) => c.name.toLowerCase().includes(wanted.toLowerCase())).slice(0, 25)
    .map((c) => ({ name: c.name.slice(0, 100), value: String(c.id) }));
}
