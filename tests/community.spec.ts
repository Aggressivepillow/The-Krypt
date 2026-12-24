import { expect, test, type APIRequestContext } from '@playwright/test';
import pg from 'pg';
import { monthlyNight } from '../src/server/payday';
import { signed } from './bot-keys';

const FAKE = 'http://localhost:4330';
let count = 0;

/** A member of the stand-in server, as Discord would report a click or a command. */
function member(request: APIRequestContext, name: string, roles: string[] = []) {
  const id = `${process.pid}${Date.now()}${++count}`;
  const send = async (type: number, data: object) => {
    const token = `tok-${id}-${++count}`;
    const body = JSON.stringify({
      type, token, application_id: '10001', guild_id: '50005', data,
      member: { user: { id, username: name, global_name: name }, roles },
    });
    const response = await request.post('/discord/interactions', { headers: signed(body), data: body });
    expect(response.status()).toBe(200);
    return { token, reply: await response.json() };
  };
  const answer = async (sending: ReturnType<typeof send>): Promise<{ content: string }> => {
    const { token } = await sending;
    let sent: { content: string } | null = null;
    await expect.poll(async () => (sent = await (await request.get(`${FAKE}/answer?token=${token}`)).json())).not.toBeNull();
    return sent!;
  };
  return { id, send, answer };
}

const fill = (what: string) => ({ custom_id: 'report', components: [{ type: 18, component: { custom_id: 'what', value: what } }] });

test('a report goes only to the private channel, once an hour', async ({ request }) => {
  const teller = member(request, 'Tess Teller');
  expect((await teller.send(2, { name: 'report' })).reply.type).toBe(9);
  const text = `Someone took my crate @everyone ${teller.id}`;
  expect((await teller.answer(teller.send(5, fill(text)))).content).toContain('Sent');

  const posted = (await (await request.get(`${FAKE}/posted`)).json()) as
    { channel: string; content: string; allowed_mentions: { parse: string[]; users?: string[] } }[];
  const mine = posted.filter((p) => p.content.includes(text));
  expect(mine).toHaveLength(1);
  expect(mine[0]!.channel).toBe('703');
  // Only the owner is pinged, whatever was typed.
  expect(mine[0]!.allowed_mentions).toEqual({ parse: [], users: ['4'] });

  expect((await teller.answer(teller.send(5, fill('again')))).content).toContain('within the last hour');
});

test('the start button tells a seeker and a worker their own next step', async ({ request }) => {
  const seeker = (await member(request, 'Sy').send(3, { custom_id: 'start' })).reply.data;
  expect(seeker.flags).toBe(64);
  expect(seeker.content).toContain('puts your name forward');
  const worker = (await member(request, 'Wy', ['90002']).send(3, { custom_id: 'start' })).reply.data;
  expect(worker.content).toContain('/shoutouts on');
});

test('shout-outs can be switched on and off', async ({ request }) => {
  const runner = member(request, 'Ro', ['90002']);
  const set = (setting: string) => runner.answer(runner.send(2, { name: 'shoutouts', options: [{ name: 'setting', value: setting }] }));
  expect((await set('on')).content).toContain('called out');
  expect((await set('off')).content).toContain('No more');
});

test('the monthly night is the Saturday closest to the 15th, at 7 pm Eastern', ({}, info) => {
  test.skip(info.project.name !== 'desktop', 'No browser in it.');
  expect(monthlyNight(2027, 0).toISOString()).toBe('2027-01-17T00:00:00.000Z');
  // May 2027: the 15th is itself a Saturday, on summer time.
  expect(monthlyNight(2027, 4).toISOString()).toBe('2027-05-15T23:00:00.000Z');
  // December 2027 rolls into the next year.
  expect(monthlyNight(2026, 12).toISOString()).toBe(monthlyNight(2027, 0).toISOString());
});

const sql = async <Row extends pg.QueryResultRow>(text: string, values: unknown[] = []) => {
  const client = new pg.Client(process.env.TEST_DATABASE_URL || 'postgres://postgres@localhost:4331/postgres');
  await client.connect();
  try {
    return (await client.query<Row>(text, values)).rows;
  } finally {
    await client.end();
  }
};
const posts = async (request: APIRequestContext) =>
  (await (await request.get(`${FAKE}/posted`)).json()) as { channel: string; content: string }[];
const daily = async (request: APIRequestContext) =>
  (await request.get('/cron/daily', { headers: { authorization: 'Bearer only-for-tests-cron' } })).json();

test('the daily run reminds once of a stalled job and calls out a new rank once', async ({ request }, info) => {
  test.skip(info.project.name !== 'desktop', 'The run covers the whole database, so it is tried once.');
  const runner = member(request, 'Ro', ['90002']);
  await runner.answer(runner.send(2, { name: 'shoutouts', options: [{ name: 'setting', value: 'on' }] }));
  await request.post(`${FAKE}/member`, { data: { user: { id: runner.id, username: 'Ro' }, roles: ['90002'] } });
  // A price nobody has answered for three days, and enough finished jobs for the next rank.
  const [job] = await sql<{ id: number }>(
    `INSERT INTO requests (status, koffer, title, details, destination, seeker_id, seeker_name, updated_at)
     VALUES ('priced', 'drops', 'Old', '', '', $1, 'Ro', now() - interval '3 days') RETURNING id`,
    [`${runner.id}1`],
  );
  await sql(
    `INSERT INTO requests (status, koffer, title, details, destination, seeker_id, seeker_name, broker_id, harvester_id, runner_id)
     SELECT 'closed', 'drops', 'Done', '', '', $2, 'Sam', $2, $2, $1 FROM generate_series(1, 12)
     UNION ALL SELECT 'closed', 'drops', 'Done', '', '', $2, 'Sam', $3, $2, $1 FROM generate_series(1, 12)`,
    [runner.id, `${runner.id}2`, `${runner.id}3`],
  );

  for (let run = 0; run < 2; run++) {
    expect(await daily(request)).toMatchObject({ 'job reminders': 'done', 'rank shout-outs': 'done' });
  }
  const all = await posts(request);
  expect(all.filter((p) => p.channel === `dm-${runner.id}1` && p.content.includes(`#${job!.id} has a price`))).toHaveLength(1);
  const called = all.filter((p) => p.content.startsWith(`<@${runner.id}> is now`));
  expect(called).toHaveLength(1);
  expect(called[0]!.channel).toBe('702');
});
