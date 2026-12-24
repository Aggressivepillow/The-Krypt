import { expect, test, type APIRequestContext } from '@playwright/test';
import { signed } from './bot-keys';

const FAKE = 'http://localhost:4330';
const ROLE = { broker: '90001', runner: '90002', architekt: '90003', harvester: '90004', ambassador: '90005' };
let count = 0;
const unique = () => `${process.pid}${Date.now()}${++count}`;

interface Sent {
  content: string;
  embeds?: { description: string }[];
  components: { components: { custom_id: string; label?: string; options?: { value: string; label: string }[] }[] }[];
}

/** A member of the stand-in server, who clicks and types as Discord would report it. */
function member(request: APIRequestContext, name: string, roles: (keyof typeof ROLE)[] = []) {
  const id = unique();
  const send = async (type: number, data: object, extra: object = {}) => {
    const token = `tok-${unique()}`;
    const body = JSON.stringify({
      type, token, application_id: '10001', guild_id: '50005', data,
      member: { user: { id, username: name, global_name: name }, roles: roles.map((r) => ROLE[r]) }, ...extra,
    });
    const response = await request.post('/discord/interactions', { headers: signed(body), data: body });
    expect(response.status()).toBe(200);
    return { token, reply: await response.json() };
  };
  /** The private message that a deferred answer turns into. */
  const answer = async (sending: ReturnType<typeof send>): Promise<Sent> => {
    const { token, reply } = await sending;
    expect([5, 6]).toContain(reply.type);
    let sent: Sent | null = null;
    await expect.poll(async () => (sent = await (await request.get(`${FAKE}/answer?token=${token}`)).json())).not.toBeNull();
    return sent!;
  };
  return {
    id,
    send,
    command: (commandName: string, options: Record<string, string | number> = {}) =>
      answer(send(2, { name: commandName, options: Object.entries(options).map(([n, value]) => ({ name: n, value })) })),
    click: (custom_id: string) => answer(send(3, { custom_id })),
    opens: async (custom_id: string) => (await send(3, { custom_id })).reply,
    fill: (custom_id: string, values: Record<string, string>) =>
      answer(send(5, { custom_id, components: Object.entries(values).map(([k, value]) => ({ type: 18, component: { custom_id: k, value } })) })),
  };
}

const textOf = (sent: Sent) => `${sent.content}\n${sent.embeds?.map((e) => e.description).join('\n') ?? ''}`;
const buttons = (sent: Sent) => sent.components.flatMap((row) => row.components.map((c) => c.custom_id));
const numberOf = (sent: Sent) => buttons(sent).map((b) => /^(?:do|ask):[a-z-]+:(\d+)/.exec(b)?.[1]).find(Boolean)!;

const posts = async (request: APIRequestContext) =>
  (await (await request.get(`${FAKE}/posted`)).json()) as { channel: string; content: string }[];

test('only requests signed by Discord are answered', async ({ request }) => {
  const body = JSON.stringify({ type: 1 });
  const url = '/discord/interactions';
  const good = await request.post(url, { headers: signed(body), data: body });
  expect(await good.json()).toEqual({ type: 1 });
  expect((await request.post(url, { headers: { 'content-type': 'application/json' }, data: body })).status()).toBe(401);
  expect((await request.post(url, { headers: signed(body), data: `${body} ` })).status()).toBe(401);
  const old = Math.floor(Date.now() / 1000) - 3600;
  expect((await request.post(url, { headers: signed(body, old), data: body })).status()).toBe(401);
  // Closed where it is not set up.
  expect((await request.post(`http://localhost:4322${url}`, { headers: signed(body), data: body })).status()).toBe(404);
});

test('a job goes from hand to hand inside Discord, and each side learns only its own part', async ({ request }) => {
  const seeker = member(request, 'Sal Seeker');
  const broker = member(request, 'Bo Broker', ['broker']);
  const harvester = member(request, 'Hal Harvester', ['harvester']);
  const runner = member(request, 'Ru Runner', ['runner']);
  const outsider = member(request, 'Otto Other', ['harvester', 'runner']);

  const posted = await seeker.command('request', {
    koffer: 'dead-drops', what: 'Route `@everyone` [x](http://bad.example)', to: 'Grim HEX locker', details: 'Secret detail',
    place: 'at:Hurston: Lorville',
  });
  expect(textOf(posted)).toContain('Your request is in');
  expect(textOf(posted)).toContain('`Stanton, Hurston, Lorville`');
  // Typed text cannot leave its code span.
  expect(textOf(posted)).toContain("`Route '@everyone' [x](http://bad.example)`");
  const id = numberOf(posted);

  for (const page of [harvester, runner]) expect(textOf(await page.click(`open:${id}`))).toContain('not yours to read');
  const notice = `Request #${id} waits for a price.`;
  await expect.poll(async () => (await posts(request)).filter((p) => p.content.endsWith(notice)))
    .toEqual([expect.objectContaining({ channel: '700', content: `<@&90001> ${notice}` })]);

  expect(textOf(await broker.click(`open:${id}`))).toContain('Price guide');
  const modal = await broker.opens(`do:price:${id}`);
  expect(modal.type).toBe(9);
  expect(textOf(await broker.fill(`modal:price:${id}`, { price: '100', 'harvester-pay': '90', 'runner-pay': '20' })))
    .toContain('would cost more than the price');
  await broker.fill(`modal:price:${id}`, { price: '5,000', 'harvester-pay': '1000', 'runner-pay': '500' });
  await expect.poll(async () => (await posts(request)).some((p) => p.channel === `dm-${seeker.id}` && p.content.includes(`#${id}`))).toBe(true);

  const offered = await seeker.click(`open:${id}`);
  expect(buttons(offered)).toContain(`do:accept:${id}:5000`);
  expect(textOf(offered)).not.toContain('Harvester is paid');
  await seeker.click(`do:accept:${id}:5000`);

  const hunt = await harvester.click(`open:${id}`);
  expect(textOf(hunt)).toContain('Secret detail');
  for (const hidden of ['Grim HEX', 'Lorville', 'Sal Seeker']) expect(textOf(hunt)).not.toContain(hidden);
  await harvester.click(`do:hunt:${id}`);
  // Too late for anyone else.
  expect(textOf(await outsider.click(`do:hunt:${id}`))).toContain('Someone may have been faster');
  expect((await harvester.opens(`do:found:${id}`)).type).toBe(9);
  await harvester.command('leave', { job: Number(id), where: 'behind the crates', place: 'body:Daymar' });

  const carry = await runner.click(`open:${id}`);
  expect(textOf(carry)).not.toContain('behind the crates');
  expect(textOf(await runner.click(`do:carry:${id}`))).toContain('behind the crates');
  await runner.click(`do:deliver:${id}`);
  expect(textOf(await seeker.click(`do:close:${id}`))).toContain('**Done**');

  // The finished job counts toward a rank.
  expect(textOf(await broker.command('rank'))).toContain('1 done.');
});

test('actions that undo something are asked twice, and lists show only what a member may see', async ({ request }) => {
  const seeker = member(request, 'Sue');
  const sent = await seeker.fill('post', { koffer: 'goods', title: 'A crate', destination: 'Area18' });
  const id = numberOf(sent);
  const list = await seeker.click('mine');
  expect(list.components[0]!.components[0]!.options!.map((o) => o.value)).toContain(id);
  expect(buttons(await seeker.click(`ask:withdraw:${id}`))).toContain(`do:withdraw:${id}`);
  expect(textOf(await seeker.click(`open:${id}`))).toContain('Waiting for a broker');
  expect(textOf(await seeker.click(`do:withdraw:${id}`))).toContain('Withdrawn by the seeker');
  expect(textOf(await seeker.command('request', { koffer: 'goods', what: 'x', place: 'Nowhere at all' }))).toContain('cannot be read');
});

test('doing and undoing does not ping a role again', async ({ request }) => {
  const seeker = member(request, 'Sid');
  const broker = member(request, 'Bex', ['broker']);
  const harvester = member(request, 'Hex', ['harvester']);
  const id = numberOf(await seeker.command('request', { koffer: 'goods', what: 'Again', to: 'Area18' }));
  await broker.fill(`modal:price:${id}`, { price: '100', 'harvester-pay': '10', 'runner-pay': '10' });
  await seeker.click(`do:accept:${id}:100`);
  const waiting = async () => (await posts(request)).filter((p) => p.content.endsWith(`Request #${id} waits for a harvester.`)).length;
  await expect.poll(waiting).toBe(1);
  await harvester.click(`do:hunt:${id}`);
  // A field named "do" cannot swap the action for another one.
  await harvester.fill(`modal:found:${id}`, { do: 'strike', pickup: 'here' });
  expect(textOf(await seeker.click(`open:${id}`))).toContain('waiting for a runner');
  const other = numberOf(await seeker.command('request', { koffer: 'goods', what: 'Twice', to: 'Area18' }));
  await broker.fill(`modal:price:${other}`, { price: '100', 'harvester-pay': '10', 'runner-pay': '10' });
  await seeker.click(`do:accept:${other}:100`);
  const again = async () => (await posts(request)).filter((p) => p.content.endsWith(`Request #${other} waits for a harvester.`)).length;
  await expect.poll(again).toBe(1);
  await harvester.click(`do:hunt:${other}`);
  await harvester.click(`do:drop-hunt:${other}`);
  await seeker.click(`open:${other}`);
  expect(await again()).toBe(1);
});

test('a claim waits for the Architekt, and only the Architekt judges it', async ({ request }) => {
  const squad = member(request, 'Nia');
  expect(textOf(await squad.command('claim', { kind: 'recruit', subject: 'Someone' }))).toContain('Nobody here takes claims');
  expect(textOf(await squad.command('claims'))).toContain('not yours to do');
  expect(textOf(await squad.click('judge:confirm:1'))).toContain('not yours to do');
  expect((await squad.send(2, { name: 'panel' })).reply.data.content).toContain('not yours to do');
  const owner = member(request, 'Boss', ['architekt']);
  const panel = (await owner.send(2, { name: 'panel' })).reply;
  expect(panel.type).toBe(4);
  expect(panel.data.flags).toBeUndefined();

  const ambassador = member(request, 'Amb', ['ambassador']);
  const recruit = `Recruit ${unique()}`;
  expect(textOf(await ambassador.command('claim', { kind: 'recruit', subject: recruit }))).toContain('Claimed');
  const waiting = await owner.command('claims');
  // Tests that run at once share the list, so the claim is found in the select or in the text.
  const option = waiting.components.flatMap((r) => r.components).flatMap((c) => c.options ?? []).find((o) => o.label.includes(recruit));
  const id = option?.value ?? /#(\d+) Recruit: /.exec(textOf(waiting))![1]!;
  expect(textOf(await owner.click(`judge:confirm:${id}`))).toBeTruthy();
  expect(textOf(await ambassador.command('rank'))).toContain('1 done.');
});

test('a button in a direct message does nothing for someone who is not in the server', async ({ request }) => {
  const someone = member(request, 'Gone');
  const body = JSON.stringify({ type: 3, token: `tok-${unique()}`, application_id: '10001', data: { custom_id: 'mine' }, user: { id: someone.id, username: 'gone' } });
  expect((await request.post('/discord/interactions', { headers: signed(body), data: body })).status()).toBe(200);
  const token = JSON.parse(body).token;
  await expect.poll(async () => (await (await request.get(`${FAKE}/answer?token=${token}`)).json())?.content).toContain('only for members');
});

test('places can be searched while typing', async ({ request }) => {
  const { reply } = await member(request, 'Pat').send(4, { name: 'request', options: [{ name: 'place', value: 'lorvi', focused: true }] });
  expect(reply).toEqual({ type: 8, data: { choices: [{ name: 'Lorville (Hurston)', value: 'at:Hurston: Lorville' }] } });
});
