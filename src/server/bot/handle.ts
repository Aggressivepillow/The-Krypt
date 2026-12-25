import { waitUntil } from '@vercel/functions';
import { board, claims, discord as words, koffers } from '../../data/krypt';
import { places } from '../../data/places';
import { act, isArchitekt, limits, post, readBoard, readRequest, type Action } from '../board';
import { act as claim, claimKinds, readAll } from '../claims';
import type { BotConfig } from '../config';
import { boardIsOpen, logFault } from '../db';
import { cleanText } from '../text';
import { createOp, MAX_AHEAD_DAYS, readOp } from '../ops';
import { easternTime } from '../payday';
import { opPress, opView, price, priceChoices, splitCommand, splitCrew, splitRecord, tonight } from './ops';
import { visitorFrom, type Visitor } from '../discord';
import { readStandings } from '../rank';
import { ledgerCommand, owedView, paidClick, payOne } from './money';
import { announce, announceClaim } from './announce';
import { fileReport, reportModal } from './report';
import { setShoutouts } from './shoutouts';
import { startHere } from './start';
import { discordCall } from './api';
import { button, code, listView, quiet, requestView, rows, say, select, short, type Message } from './view';

/**
 * Everything a member does inside Discord. The rules are the board's own: this file only turns a
 * click or a command into the same calls the web pages make. Discord waits three seconds, so
 * anything that needs the database is answered first and filled in afterwards.
 */

interface Option { name: string; value: string | number; focused?: boolean; options?: Option[] }
interface Field { custom_id?: string; value?: string; values?: string[]; component?: Field; components?: Field[] }
export interface Interaction {
  type: number;
  token: string;
  application_id: string;
  guild_id?: string;
  member?: Record<string, unknown> & { user: Record<string, unknown> };
  user?: Record<string, unknown>;
  message?: { flags?: number; embeds?: { description?: string }[] };
  data?: {
    name?: string;
    custom_id?: string;
    values?: string[];
    options?: Option[];
    components?: Field[];
    resolved?: { users?: Record<string, Record<string, unknown>>; members?: Record<string, Record<string, unknown>> };
  };
}

// The numbers are Discord's.
const PING = 1, COMMAND = 2, COMPONENT = 3, AUTOCOMPLETE = 4, SUBMIT = 5;
const EPHEMERAL = 64;

const now = (message: Message) => ({ type: 4, data: { ...message, flags: EPHEMERAL } });
const isEphemeral = (i: Interaction) => Boolean((i.message?.flags ?? 0) & EPHEMERAL);

/**
 * Fills in the answer. A quick one can arrive before Discord has taken in the "one moment" reply
 * that it replaces, so an answer that is not found yet is tried once more.
 */
async function answer(config: BotConfig, token: string, message: Message): Promise<void> {
  const send = () => discordCall(config, 'answer', 'PATCH', `/webhooks/${config.clientId}/${token}/messages/@original`, message);
  try {
    await send();
  } catch (error) {
    if (!(error instanceof Error && error.message.includes(' 404 '))) throw error;
    await new Promise((resolve) => setTimeout(resolve, 1000));
    await send();
  }
}

/** A click on the Krypt's own private message rewrites it. Anything else opens a private answer. */
function later(config: BotConfig, i: Interaction, work: (visitor: Visitor) => Promise<Message>) {
  waitUntil((async () => {
    let message: Message;
    try {
      const visitor = await identify(config, i);
      message = !visitor ? say(words.outsider) : boardIsOpen() ? await work(visitor) : say(board.closed);
    } catch (error) {
      logFault(error);
      message = say(board.broken);
    }
    await answer(config, i.token, message);
  })().catch((error) => console.error('Could not answer in Discord:', error instanceof Error ? error.name : 'unknown')));
  return isEphemeral(i) ? { type: 6 } : { type: 5, data: { flags: EPHEMERAL } };
}

/**
 * For a message that everybody sees: the work rewrites it, or returns words that only the person
 * who pressed will read.
 */
function redraw(config: BotConfig, i: Interaction, work: (visitor: Visitor) => Promise<Message | string>) {
  waitUntil((async () => {
    let result: Message | string;
    try {
      const visitor = await identify(config, i);
      result = !visitor ? words.outsider : boardIsOpen() ? await work(visitor) : board.closed;
    } catch (error) {
      logFault(error);
      result = board.broken;
    }
    if (typeof result !== 'string') await answer(config, i.token, result);
    else await discordCall(config, 'follow-up', 'POST', `/webhooks/${config.clientId}/${i.token}`, { ...say(result), flags: EPHEMERAL });
  })().catch((error) => console.error('Could not answer in Discord:', error instanceof Error ? error.name : 'unknown')));
  return { type: 6 };
}

/** Who sent this, when it can be told at once: in the server, from what Discord sends along. */
const caller = (config: BotConfig, i: Interaction) =>
  i.member && i.guild_id === config.server.id ? visitorFrom(config, i.member.user, i.member) : null;

/** The operation is posted for everyone, so anything wrong is said before that, to its writer alone. */
function newOp(config: BotConfig, i: Interaction, options: Record<string, string>) {
  const visitor = caller(config, i);
  if (!visitor || !isArchitekt(visitor)) return now(say(words.notYours));
  if (!boardIsOpen()) return now(say(board.closed));
  const title = cleanText(options.title ?? '').replace(/\s+/g, ' ').slice(0, limits.title);
  if (!title) return now(say(words.ops.badTitle));
  const starts = easternTime(options.time ?? '');
  const ahead = starts ? starts.getTime() - Date.now() : 0;
  if (!starts || ahead <= 0 || ahead > MAX_AHEAD_DAYS * 86_400_000) return now(say(words.ops.badTime));
  waitUntil((async () => {
    let message: Message;
    try {
      message = opView((await readOp(await createOp(title, starts)))!);
    } catch (error) {
      logFault(error);
      message = say(board.broken);
    }
    await answer(config, i.token, message);
  })().catch((error) => console.error('Could not answer in Discord:', error instanceof Error ? error.name : 'unknown')));
  return { type: 5, data: {} };
}

/** Discord sends the roles with every click in the server. In a direct message they are asked for. */
async function identify(config: BotConfig, i: Interaction): Promise<Visitor | null> {
  if (i.member) return i.guild_id === config.server.id ? visitorFrom(config, i.member.user, i.member) : null;
  const id = String(i.user?.id ?? '');
  if (!/^\d+$/.test(id)) return null;
  try {
    const member = await discordCall<Record<string, unknown>>(config, 'member', 'GET', `/guilds/${config.server.id}/members/${id}`);
    return visitorFrom(config, i.user!, member);
  } catch (error) {
    if (error instanceof Error && error.message.includes(' 404 ')) return null;
    throw error;
  }
}

const form = (values: Record<string, string | undefined>) => {
  const data = new FormData();
  for (const [name, value] of Object.entries(values)) if (value) data.set(name, value);
  return data;
};

async function open(visitor: Visitor, id: string, note?: string): Promise<Message> {
  const request = await readRequest(visitor, id);
  return request ? requestView(request, note) : say(note ?? board.hidden);
}

async function list(visitor: Visitor): Promise<Message> {
  const { mine, others } = await readBoard(visitor);
  return listView(mine, others);
}

async function change(visitor: Visitor, id: string, action: string, values: Record<string, string | undefined> = {}) {
  const problem = await act(visitor, id, form({ ...values, do: action }));
  if (problem) return open(visitor, id, board.problems[problem]);
  announce(visitor, Number(id), action);
  return action === 'strike' ? say(words.done) : open(visitor, id, words.done);
}

async function make(visitor: Visitor, values: Record<string, string | undefined>): Promise<Message> {
  const result = await post(visitor, form(values));
  if ('problem' in result) return say(board.problems[result.problem]);
  announce(visitor, result.id, 'post');
  return open(visitor, String(result.id), words.posted);
}

async function rank(visitor: Visitor): Promise<Message> {
  if (isArchitekt(visitor)) return say(words.above);
  const standings = await readStandings(visitor);
  if (standings === 'unknown') return say(board.broken);
  const lines = standings.map(({ role, rank: held, jobs, next }) =>
    role
      ? [words.rankLine(role.name, held.name, jobs!), next ? words.rankNext(next.left, next.name) : ''].join(' ').trim()
      : `**${held.name}**`);
  return say(lines.length ? lines.join('\n') : words.noRank);
}

async function waitingClaims(visitor: Visitor, note?: string): Promise<Message> {
  if (!isArchitekt(visitor)) return say(words.notYours);
  const { waiting } = await readAll();
  if (!waiting.length) return say(note ?? claims.sections.nothingToJudge);
  const lines = waiting.slice(0, 10).map((c) =>
    `#${c.id} ${claims.kinds[c.kind].name}: ${code(c.subject)} from ${code(c.member_name)}`);
  const buttons = waiting.slice(0, 1).flatMap((c) => [
    button(`judge:confirm:${c.id}`, `${claims.actions.confirm} #${c.id}`, 1),
    button(`judge:refuse:${c.id}`, `${claims.actions.refuse} #${c.id}`, 4),
  ]);
  const more = waiting.length > 1
    ? [select('claimpick', claims.sections.judge, waiting.slice(0, 25).map((c) => ({ label: short(`#${c.id} ${c.subject}`, 100), value: String(c.id) })))]
    : [];
  return say([note, ...lines].filter(Boolean).join('\n'), [...more, ...rows(buttons)]);
}

/** One claim chosen from the list, with its two buttons. */
async function oneClaim(visitor: Visitor, id: string): Promise<Message> {
  if (!isArchitekt(visitor)) return say(words.notYours);
  const c = (await readAll()).waiting.find((w) => String(w.id) === id);
  if (!c) return waitingClaims(visitor, claims.problems.late);
  return say(`#${c.id} ${claims.kinds[c.kind].name}: ${code(c.subject)} from ${code(c.member_name)}`, rows([
    button(`judge:confirm:${c.id}`, claims.actions.confirm, 1),
    button(`judge:refuse:${c.id}`, claims.actions.refuse, 4),
  ]));
}

const text = (custom_id: string, label: string, max: number, required = true, description?: string, long = false, value?: string) => ({
  type: 18,
  label,
  description,
  component: { type: 4, custom_id, style: long ? 2 : 1, max_length: max, required, value },
});
const modal = (custom_id: string, title: string, components: unknown[]) =>
  ({ type: 9, data: { custom_id, title: title.slice(0, 45), components } });

// A form holds five parts, so the warning sits under the first.
const postModal = (again: { koffer?: string; title?: string } = {}) => modal('post', board.form.title, [
  {
    type: 18,
    label: board.form.koffer,
    description: board.form.warning,
    component: {
      type: 3, custom_id: 'koffer', required: true,
      options: koffers.map((k) => ({ label: k.name, value: k.id, default: k.id === again.koffer })),
    },
  },
  text('title', board.form.what, limits.title, true, board.form.whatHint, false, again.title),
  text('details', board.form.details, limits.details, false, undefined, true),
  text('destination', board.form.destination, limits.destination, true, undefined, true),
  {
    type: 18,
    label: board.form.extras,
    component: {
      type: 3, custom_id: 'soon', required: false, min_values: 0, max_values: Object.keys(board.soon).length + 1,
      options: [
        ...Object.entries(board.soon).map(([value, label]) => ({ label, value })),
        { label: board.form.escort, value: 'escort' },
      ],
    },
  },
]);

/** The actions that need something typed first. */
function ask(action: string, id: string) {
  const title = board.actions[action as Action].button;
  const { forms } = words;
  if (action === 'price') {
    return modal(`modal:price:${id}`, title, [
      text('price', `${forms.price}, in ${board.currency}`, 16),
      text('harvester-pay', forms.harvesterPay, 16),
      text('runner-pay', forms.runnerPay, 16),
    ]);
  }
  if (action === 'say') {
    return modal(`modal:say:${id}`, title, [text('message', board.messages.yours, limits.message, true, undefined, true)]);
  }
  if (action === 'thank') {
    const options = Object.entries(board.stars).reverse().map(([value, label]) => ({ label, value }));
    return modal(`modal:thank:${id}`, title, [
      { type: 18, label: board.form.stars, component: { type: 3, custom_id: 'stars', required: true, options } },
      text('note', board.form.note, limits.thanks, false),
    ]);
  }
  return modal(`modal:${action}:${id}`, title, [text('pickup', action === 'found' ? forms.found : forms.left, limits.pickup)]);
}
const typed = ['price', 'found', 'drop-koffer', 'say', 'thank'];

/** The values of a filled form, by field. */
function fields(list: Field[] = [], into: Record<string, string> = {}): Record<string, string> {
  for (const field of list) {
    if (field.component) fields([field.component], into);
    if (field.components) fields(field.components, into);
    const value = field.value ?? field.values?.join(',');
    if (field.custom_id && value !== undefined) into[field.custom_id] = value;
  }
  return into;
}

const SPOTS = [
  ...board.spot.systems.map((s) => ({ name: `${s} (star system)`, value: `system:${s}` })),
  ...Object.values(board.spot.bodies).flatMap((planets) =>
    Object.entries(planets).flatMap(([planet, moons]) => [planet, ...moons].map((b) => ({ name: b, value: `body:${b}` })))),
  ...Object.entries(places).flatMap(([body, names]) => names.map((n) => ({ name: `${n} (${body})`.slice(0, 100), value: `at:${body}: ${n}` }))),
];

/** The place options of a command, as the fields that the web forms send. */
function spot(options: Record<string, string>) {
  const { place = '', latitude, longitude, showlocation } = options;
  const [, kind, name] = /^(system|body|at):(.*)$/.exec(place) ?? [];
  return {
    system: kind === 'system' ? name : undefined,
    // Text typed without choosing from the list is refused as an unknown body.
    body: kind === 'body' ? name : place && !kind ? place : undefined,
    place: kind === 'at' ? name : undefined,
    latitude,
    longitude,
    showlocation,
  };
}

function command(config: BotConfig, i: Interaction) {
  const options = Object.fromEntries((i.data?.options ?? []).map((o) => [o.name, String(o.value)]));
  switch (i.data?.name) {
    case 'panel': {
      // The one message that everybody sees. The buttons open private answers.
      const visitor = caller(config, i);
      if (!visitor || !isArchitekt(visitor)) return now(say(words.notYours));
      const buttons = [button('post', words.buttons.post, 1), button('mine', words.buttons.mine), button('rank', words.buttons.rank), button('start', words.buttons.start), button('report', words.buttons.report)];
      return { type: 4, data: { content: `**${board.title}**\n${words.panel}\n${board.payment}\n-# ${words.kept}`, components: rows(buttons), allowed_mentions: quiet } };
    }
    case 'board': return later(config, i, list);
    case 'op': return newOp(config, i, options);
    case 'split': return later(config, i, (v) => splitCommand(v, options));
    case 'tonight': return later(config, i, (v) => tonight(v));
    case 'price': return later(config, i, (v) => price(v, options.commodity));
    case 'owed': return later(config, i, owedView);
    case 'ledger': return later(config, i, (v) => ledgerCommand(config, v, i));
    case 'rank': return later(config, i, rank);
    case 'claims': return later(config, i, (v) => waitingClaims(v));
    case 'claim':
      return later(config, i, async (v) => {
        const kind = claimKinds(v).find((k) => k === options.kind);
        if (!kind) return say(claims.closed);
        const problem = await claim(v, form({ do: kind, subject: options.subject }));
        if (!problem) announceClaim();
        return say(problem ? claims.problems[problem] : words.claimed);
      });
    case 'request':
      return later(config, i, (v) => make(v, {
        koffer: options.koffer, title: options.what, details: options.details, destination: options.to, ...spot(options),
        soon: options.soon, escort: options.escort,
      }));
    case 'leave':
      // Says where a koffer was left, with a place from the lists: for the harvester or the runner.
      return later(config, i, async (v) => {
        const request = await readRequest(v, options.job);
        const action = request?.actions.find((a) => a === 'found' || a === 'drop-koffer');
        return action ? change(v, options.job!, action, { pickup: options.where, ...spot(options) }) : say(words.notYours);
      });
    case 'report': return reportModal();
    case 'shoutouts': return later(config, i, (v) => setShoutouts(v, options.setting === 'on'));
    default: return now(say(words.notYours));
  }
}

function click(config: BotConfig, i: Interaction) {
  const [verb = '', first = '', second = '', third] = (i.data?.custom_id ?? '').split(':');
  const chosen = i.data?.values?.[0] ?? '';
  switch (verb) {
    case 'post': return postModal();
    case 'start': return now(startHere(config, i));
    case 'report': return reportModal();
    case 'opsit':
    case 'opleave':
    case 'opclose': return redraw(config, i, (v) => opPress(v, verb, first, second));
    case 'crew': return later(config, i, (v) => splitCrew(config, v, i, first));
    case 'splitdo': return later(config, i, (v) => splitRecord(v, first, second, third ?? ''));
    case 'ready': return later(config, i, (v) => tonight(v, first));
    case 'mine': return later(config, i, list);
    case 'again': {
      // The form has to be the answer itself, so the title is read back from the message that was clicked.
      const title = /^`(.+)`$/m.exec(i.message?.embeds?.[0]?.description ?? '')?.[1];
      return postModal({ koffer: first, title: title && short(title, limits.title) });
    }
    case 'rank': return later(config, i, rank);
    case 'open': return later(config, i, (v) => open(v, first || chosen));
    case 'paypick': return later(config, i, (v) => payOne(v, chosen));
    case 'paid': return later(config, i, (v) => paidClick(v, first, second));
    case 'claimpick': return later(config, i, (v) => oneClaim(v, chosen));
    case 'judge':
      return later(config, i, async (v) => {
        if (!isArchitekt(v)) return say(words.notYours);
        const problem = await claim(v, form({ do: first, id: second }));
        return waitingClaims(v, problem ? claims.problems[problem] : words.done);
      });
    case 'ask':
      return later(config, i, async (v) => {
        const request = await readRequest(v, second);
        const action = request?.actions.find((a) => a === first);
        if (!action) return open(v, second, board.problems.late);
        return say(`#${second}. ${board.actions[action].text}`, rows([
          button(`do:${action}:${second}`, words.buttons.back, 4), button(`open:${second}`, words.open(Number(second))),
        ]));
      });
    case 'do':
      if (typed.includes(first) && Object.hasOwn(board.actions, first)) return ask(first, second);
      return later(config, i, (v) => change(v, second, first, { price: third }));
    default: return now(say(words.notYours));
  }
}

export async function handle(config: BotConfig, i: Interaction): Promise<object> {
  if (i.type === PING) return { type: 1 };
  if (i.type === AUTOCOMPLETE) {
    const wanted = String(i.data?.options?.find((o) => o.focused)?.value ?? '').toLowerCase();
    if (i.data?.name === 'price') return { type: 8, data: { choices: await priceChoices(wanted) } };
    return { type: 8, data: { choices: SPOTS.filter((s) => s.name.toLowerCase().includes(wanted)).slice(0, 25) } };
  }
  if (i.type === COMMAND) return command(config, i);
  if (i.type === COMPONENT) return click(config, i);
  if (i.type === SUBMIT) {
    const values = fields(i.data?.components);
    const [verb, action = '', id = ''] = (i.data?.custom_id ?? '').split(':');
    if (verb === 'post') return later(config, i, (v) => make(v, values));
    if (verb === 'report') return later(config, i, (v) => fileReport(config, v, values.what ?? ''));
    if (verb === 'modal' && typed.includes(action)) return later(config, i, (v) => change(v, id, action, values));
  }
  return now(say(words.notYours));
}
