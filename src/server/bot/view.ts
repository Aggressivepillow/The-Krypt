import { board, discord as words } from '../../data/krypt';
import type { Shown } from '../board';
import { facts, guarded, partName } from '../facts';
import { amount, date } from '../format';

/** What the Krypt's messages look like. Everything a member typed is shown as code: no links, no pings. */

export interface Message {
  content?: string;
  embeds?: { title?: string; description: string; color: number }[];
  components?: unknown[];
  allowed_mentions?: { parse: never[]; roles?: string[]; users?: string[] };
}

const LILAC = 0xb9a0e6;
export const quiet = { parse: [] as never[] };

export const code = (text: string) => `\`${text.replace(/`/g, "'").replace(/\s+/g, ' ')}\``;
export const block = (text: string) => `\`\`\`\n${text.replace(/`/g, "'")}\n\`\`\``;

export const button = (custom_id: string, label: string, style: 1 | 2 | 4 = 2) => ({ type: 2, style, custom_id, label });
/** Discord takes five buttons in a row. */
export const rows = (buttons: unknown[]) =>
  Array.from({ length: Math.ceil(buttons.length / 5) }, (_, i) => ({ type: 1, components: buttons.slice(i * 5, i * 5 + 5) }));

export const select = (custom_id: string, placeholder: string, options: { label: string; value: string; description?: string }[]) =>
  ({ type: 1, components: [{ type: 3, custom_id, placeholder, options }] });

/** A plain answer, which replaces whatever the message showed before. */
export const say = (content: string, components: unknown[] = []): Message =>
  ({ content, embeds: [], components, allowed_mentions: quiet });

export const short = (text: string, length: number) => [...text].slice(0, length).join('');
export const titleOf = (request: Shown) => request.title ?? `${board.sealed} ${request.id}`;

function guide({ koffer }: Shown): string {
  const range = board.guide.ranges[koffer.id];
  if (!range) return '';
  const goods = koffer.id === 'goods' ? ` ${board.guide.goods} ${words.price.hint}` : '';
  return `**${board.guide.title}:** ${koffer.name}, ${amount(range[0])} to ${amount(range[1])}. ${board.guide.text}${goods} ${board.guide.split}`;
}

export function requestView(request: Shown, note?: string): Message {
  const { id } = request;
  const lines = [
    `**${board.statuses[request.status]}**`,
    ...(request.title ? [code(request.title)] : []),
    ...(request.details ? [block(request.details)] : []),
    ...facts(request).map(([name, value]) => `${name}: ${code(value)}`),
    ...(request.messages?.length
      ? [`**${board.messages.title}**`, ...request.messages.map((m) => `${partName(m.from)}: ${code(m.text)}`)]
      : []),
    ...request.actions.filter((a) => !guarded.includes(a)).map((a) => `*${board.actions[a].text}*`),
    // Shown above the price button, since the form itself opens before anything can be looked up.
    ...(request.actions.includes('price') ? [guide(request)].filter(Boolean) : []),
  ];
  const buttons = request.actions.map((action) => {
    if (guarded.includes(action)) return button(`ask:${action}:${id}`, board.actions[action].button, 4);
    // The price travels with the button, so that nobody agrees to one that changed meanwhile.
    if (action === 'accept') return button(`do:accept:${id}:${request.price}`, words.accept(amount(request.price!)), 1);
    return button(`do:${action}:${id}`, board.actions[action].button, 1);
  });
  // Everything needed to post it again travels in the button and in the message above it.
  if (request.again) buttons.push(button(`again:${request.koffer.id}`, board.form.again, 1));
  return {
    content: note ?? '',
    embeds: [{ title: `#${id} ${request.title ? '' : board.sealed}`.trim(), description: lines.join('\n'), color: LILAC }],
    components: rows(buttons),
    allowed_mentions: quiet,
  };
}

export function listView(mine: Shown[], others: Shown[]): Message {
  const all = [...mine, ...others];
  const post = rows([button('post', words.buttons.post, 1)]);
  if (!all.length) return say(words.empty, post);
  const options = all.slice(0, 25).map((r) => ({
    label: short(`#${r.id} ${titleOf(r)}`, 100),
    value: String(r.id),
    description: short([
      r.neededBy && `Needed by ${date(r.neededBy)}`, r.escort && 'Escort wanted', r.mine && board.sections.mine, board.statuses[r.status],
    ].filter(Boolean).join('. '), 100),
  }));
  return say(all.length > 25 ? words.more(all.length) : board.payment, [select('open', words.pick, options), ...post]);
}
