import { expect, test, type APIRequestContext } from '@playwright/test';
import { easternTime } from '../src/server/payday';
import { FAKE, member, type Sent } from './discord-member';

/** A time on a US Eastern clock, some days from now. */
const soon = () => {
  const day = new Date(Date.now() + 3 * 86_400_000).toISOString().slice(0, 10);
  return `${day} 20:00`;
};

type Someone = ReturnType<typeof member>;

/** A press on the public message, which is rewritten in place. */
async function press(request: APIRequestContext, who: Someone, custom_id: string) {
  const { token, reply } = await who.send(3, { custom_id });
  expect(reply).toEqual({ type: 6 });
  let sent: Sent | null = null;
  let followup: { content: string; flags: number } | null = null;
  await expect.poll(async () => {
    sent = await (await request.get(`${FAKE}/answer?token=${token}`)).json();
    followup = await (await request.get(`${FAKE}/followup?token=${token}`)).json();
    return sent ?? followup;
  }).not.toBeNull();
  return { sent: sent as Sent | null, followup: followup as { content: string; flags: number } | null };
}

const body = (sent: Sent) => sent.embeds![0]!.description;

test('the Architekt posts an operation and members take seats on it', async ({ request }) => {
  const owner = member(request, 'Boss', ['architekt']);
  const pilot = member(request, 'Pia');
  const guard = member(request, 'Gus', ['runner']);
  const time = soon();

  const refused = await pilot.send(2, { name: 'op', options: [{ name: 'title', value: 'Mine' }, { name: 'time', value: time }] });
  expect(refused.reply.data.content).toContain('not yours to do');
  const bad = await owner.send(2, { name: 'op', options: [{ name: 'title', value: 'Hunt' }, { name: 'time', value: '2020-01-01 20:00' }] });
  expect(bad.reply).toMatchObject({ type: 4, data: { flags: 64 } });

  const { token, reply } = await owner.send(2, { name: 'op', options: [{ name: 'title', value: 'Hunt `@everyone`' }, { name: 'time', value: time }] });
  // Not flagged as private: everybody sees it.
  expect(reply).toEqual({ type: 5, data: {} });
  let posted: Sent | null = null;
  await expect.poll(async () => (posted = await (await request.get(`${FAKE}/answer?token=${token}`)).json())).not.toBeNull();
  const first = posted!.components[0]!.components[0]!.custom_id;
  const id = first.split(':')[1]!;
  expect(body(posted!)).toContain("`Hunt '@everyone'`");
  expect(body(posted!)).toContain(`<t:${easternTime(time)!.getTime() / 1000}:F>`);

  await press(request, pilot, `opsit:${id}:pilot`);
  expect(body((await press(request, guard, `opsit:${id}:guard`)).sent!)).toContain(`**Pilot** (1): <@${pilot.id}>`);
  // Taking another seat moves, and does not add a second.
  const moved = body((await press(request, pilot, `opsit:${id}:medic`)).sent!);
  expect(moved).toContain(`**Medic** (1): <@${pilot.id}>`);
  expect(moved).not.toContain('**Pilot**');
  expect(body((await press(request, guard, `opleave:${id}`)).sent!)).not.toContain(guard.id);

  // The crew of the split starts from the seats.
  const draft = await owner.command('split', { total: 1000, op: Number(id), percent: 0 });
  expect(draft.content).toContain('1 on the run, 1,000 aUEC each');

  expect((await press(request, pilot, `opclose:${id}`)).followup).toMatchObject({ content: expect.stringContaining('not yours'), flags: 64 });
  const closed = (await press(request, owner, `opclose:${id}`)).sent!;
  expect(body(closed)).toContain('Sign-ups are closed');
  expect(closed.components).toEqual([]);
  expect((await press(request, guard, `opsit:${id}:pilot`)).followup!.content).toContain('closed or gone');
});

test('workers say they are on, and only those who hand out work see who', async ({ request }) => {
  const harvester = member(request, 'Hana', ['harvester']);
  const other = member(request, 'Rui', ['runner']);
  const broker = member(request, 'Brix', ['broker']);
  expect((await member(request, 'Nobody').command('tonight')).content).toContain('not yours to do');
  expect((await harvester.command('tonight')).content).toContain('You are not listed');
  expect((await harvester.click('ready:on')).content).toContain('You are listed until');
  expect((await other.command('tonight')).content).not.toContain(harvester.id);
  expect((await broker.command('tonight')).content).toMatch(new RegExp(`<@${harvester.id}>: Harvester, until <t:\\d+:t>`));
  await harvester.click('ready:off');
  expect((await broker.command('tonight')).content).not.toContain(harvester.id);
});

test('brokers can look up what a cargo trades for', async ({ request }) => {
  const broker = member(request, 'Bram', ['broker']);
  const { reply } = await broker.send(4, { name: 'price', options: [{ name: 'commodity', value: 'lara', focused: true }] });
  expect(reply).toEqual({ type: 8, data: { choices: [{ name: 'Laranite', value: '1' }] } });
  const answer = (await broker.command('price', { commodity: '1' })).content;
  expect(answer).toContain('Bought at about 2,700 aUEC a SCU');
  expect(answer).toContain('Sold at about 3,100 aUEC a SCU');
  expect((await broker.command('price', { commodity: 'widow' })).content).toContain('illegal');
  expect((await broker.command('price', { commodity: 'Unobtainium' })).content).toContain('No cargo');
  expect((await member(request, 'Sam').command('price', { commodity: '1' })).content).toContain('not yours to do');
});

test('a time is read on a US Eastern clock, summer and winter', () => {
  expect(easternTime('2027-01-31 20:00')!.toISOString()).toBe('2027-02-01T01:00:00.000Z');
  expect(easternTime('2027-06-01 9:30')!.toISOString()).toBe('2027-06-01T13:30:00.000Z');
  // The hour that is skipped when the clocks go forward.
  expect(easternTime('2027-03-14 02:30')).toBeNull();
  expect(easternTime('tomorrow')).toBeNull();
});
