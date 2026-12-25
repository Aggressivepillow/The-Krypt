import { discord } from '../../data/krypt';
import { isArchitekt, MAX_PRICE, readAmount, readId } from '../board';
import type { BotConfig } from '../config';
import { visitorFrom, type Visitor } from '../discord';
import { amount } from '../format';
import { add, MAX_NOTE, pay, readLedger, readOwed, settle, undo, type Entry, type Problem } from '../money';
import { nextPayday } from '../payday';
import { cleanText } from '../text';
import type { Interaction } from './handle';
import { button, code, rows, say, select, short, type Message } from './view';

/** The treasury's ledger in Discord. Writing and the full view are for the Architekt alone. */

const words = discord.money;

const line = (e: Entry, kinds: Record<Entry['kind'], string>, name: boolean) =>
  [`#${e.id} ${kinds[e.kind]}${name ? ` ${code(e.member_name)}` : ''}: ${amount(e.amount)}`,
    e.job ? `request #${e.job}` : '', e.note ? code(e.note) : ''].filter(Boolean).join(', ');

const payday = () => words.payday(nextPayday().getTime() / 1000);

async function ledgerView(note?: string): Promise<Message> {
  const { totals, due, recent } = await readLedger();
  const text = [
    note,
    `**${words.title}**`,
    payday(),
    ...(['balance', 'held', 'owed', 'own'] as const).map((key) => `${words[key]}: ${amount(totals[key])}`),
    '',
    `**${words.due}**`,
    ...(due.length ? due.slice(0, 15).map((p) => `${code(p.name)}: ${amount(p.amount)}`) : [words.nobody]),
    ...(recent.length ? ['', `**${words.recent}**`, ...recent.map((e) => line(e, words.kinds, true))] : []),
  ].filter((part) => part !== undefined).join('\n');
  const picks = due.slice(0, 25).map((p) => ({ label: short(`${p.name}: ${amount(p.amount)}`, 100), value: p.id }));
  // Discord takes 2000 characters.
  return say(text.slice(0, 2000), picks.length ? [select('paypick', words.pick, picks)] : []);
}

export async function owedView(visitor: Visitor): Promise<Message> {
  const { owed, recent } = await readOwed(visitor.id);
  return say([`**${words.yours}: ${amount(owed)}**`, payday(), ...recent.map((e) => line(e, words.mine, false))].join('\n'));
}

export async function payOne(visitor: Visitor, member: string): Promise<Message> {
  if (!isArchitekt(visitor)) return say(discord.notYours);
  const person = (await readLedger()).due.find((p) => p.id === member);
  if (!person) return ledgerView(words.problems.more);
  return say(words.send(code(person.name), amount(person.amount)),
    rows([button(`paid:${person.id}:${person.amount}`, words.paid(amount(person.amount)), 1)]));
}

export async function paidClick(visitor: Visitor, member: string, sum: string): Promise<Message> {
  if (!isArchitekt(visitor)) return say(discord.notYours);
  const person = (await readLedger()).due.find((p) => p.id === member);
  if (!person || !/^\d{1,12}$/.test(sum) || Number(sum) < 1) return ledgerView(words.problems.more);
  const problem = await pay(person, Number(sum));
  return ledgerView(problem ? words.problems[problem] : discord.done);
}

export async function ledgerCommand(config: BotConfig, visitor: Visitor, i: Interaction): Promise<Message> {
  if (!isArchitekt(visitor)) return say(discord.notYours);
  const chosen = i.data?.options?.[0];
  const options = Object.fromEntries((chosen?.options ?? []).map((o) => [o.name, String(o.value)]));
  const done = (problem: Problem | null) => ledgerView(problem ? words.problems[problem] : discord.done);
  const job = options.job ? readId(options.job) : null;

  switch (chosen?.name) {
    case 'settle': return done(job ? await settle(job) : 'unfinished');
    case 'undo': {
      const entry = readId(options.entry);
      return done(entry ? await undo(entry) : 'missing');
    }
    case 'received':
    case 'owe': {
      const data = new FormData();
      data.set('amount', options.amount ?? '');
      const sum = readAmount(data, 'amount');
      const user = i.data?.resolved?.users?.[options.member ?? ''];
      if (!sum || sum > MAX_PRICE || !user) return done('amount');
      const who = visitorFrom(config, user, i.data?.resolved?.members?.[options.member!]);
      const note = cleanText(options.note ?? '').replace(/\s+/g, ' ').slice(0, MAX_NOTE);
      return done(await add(chosen.name === 'owe' ? 'owe' : 'in', who, sum, job, note));
    }
    default: return ledgerView();
  }
}
