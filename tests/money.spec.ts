/** The treasury's ledger in Discord. Its totals are shared, so these run one after another. */
import { expect, test, type APIRequestContext } from '@playwright/test';
import { SignJWT } from 'jose';
import { nextPayday } from '../src/server/payday';
import { signed } from './bot-keys';

test.describe.configure({ mode: 'serial' });

const FAKE = 'http://localhost:4330';
let count = 0;
const unique = () => `${process.pid}${Date.now()}7${++count}`;

interface Sent { content: string; components: { components: { custom_id: string }[] }[] }

async function send(request: APIRequestContext, who: { id: string; roles: string[] }, type: number, data: object): Promise<Sent> {
  const token = `tok-${unique()}`;
  const body = JSON.stringify({
    type, token, application_id: '10001', guild_id: '50005', data,
    member: { user: { id: who.id, username: `user${who.id}`, global_name: `User ${who.id}` }, roles: who.roles },
  });
  expect((await request.post('/discord/interactions', { headers: signed(body), data: body })).status()).toBe(200);
  let sent: Sent | null = null;
  await expect.poll(async () => (sent = await (await request.get(`${FAKE}/answer?token=${token}`)).json())).not.toBeNull();
  return sent!;
}

const options = (values: Record<string, string | number>) => Object.entries(values).map(([name, value]) => ({ name, value }));

test('the treasury records what it holds, owes and pays, and each member sees only their own', async ({ request }) => {
  const owner = { id: unique(), roles: ['90003'] };
  const seeker = { id: unique(), roles: [] };
  const broker = { id: unique(), roles: ['90001'] };
  const harvester = { id: unique(), roles: ['90004'] };
  const runner = { id: unique(), roles: ['90002'] };
  const command = (who: typeof owner, name: string, values = {}) => send(request, who, 2, { name, options: options(values) });
  const click = (who: typeof owner, custom_id: string, values?: string[]) => send(request, who, 3, { custom_id, values });
  const ledger = (sub: string, values: Record<string, string | number> = {}, member?: { id: string }) =>
    send(request, owner, 2, {
      name: 'ledger',
      options: [{ name: sub, options: options(member ? { member: member.id, ...values } : values) }],
      resolved: member ? { users: { [member.id]: { id: member.id, username: `user${member.id}` } } } : undefined,
    });

  const posted = await command(seeker, 'request', { koffer: 'goods', what: 'Crate', to: 'Area18' });
  const job = Number(/(?:ask|do):[a-z-]+:(\d+)/.exec(JSON.stringify(posted.components))![1]);
  await send(request, broker, 5, {
    custom_id: `modal:price:${job}`,
    components: Object.entries({ price: '1000', 'harvester-pay': '400', 'runner-pay': '300' })
      .map(([custom_id, value]) => ({ type: 18, component: { custom_id, value } })),
  });
  await click(seeker, `do:accept:${job}:1000`);
  await click(harvester, `do:hunt:${job}`);
  await command(harvester, 'leave', { job, where: 'here' });
  await click(runner, `do:carry:${job}`);
  expect((await ledger('settle', { job })).content).toContain('not delivered yet');
  await click(runner, `do:deliver:${job}`);

  expect((await command(broker, 'ledger')).content).toContain('not yours to do');
  expect((await click(broker, `paid:${harvester.id}:400`)).content).toContain('not yours to do');
  expect((await ledger('settle', { job })).content).toContain('Record the client’s payment');
  expect((await ledger('received', { amount: '1,000', job }, seeker)).content).toContain('Held for clients');
  expect((await ledger('settle', { job })).content).toContain('Done.');
  expect((await ledger('settle', { job })).content).toContain('already settled');

  // 1000 less 400 and 300 and the treasury's 15 percent.
  expect((await command(broker, 'owed')).content).toContain('You are owed: 150 aUEC');
  const mine = (await command(harvester, 'owed')).content;
  expect(mine).toContain('You are owed: 400 aUEC');
  expect(mine).not.toContain('300 aUEC');
  // Discord turns this into the reader's own time.
  expect(mine).toMatch(/Next payout: <t:\d+:F>/);

  const confirm = await click(owner, 'paypick', [harvester.id]);
  expect(confirm.components[0]!.components[0]!.custom_id).toBe(`paid:${harvester.id}:400`);
  await click(owner, `paid:${harvester.id}:400`);
  // A second press pays nothing.
  expect((await click(owner, `paid:${harvester.id}:400`)).content).toContain('more than is owed');
  expect((await command(harvester, 'owed')).content).toContain('You are owed: 0 aUEC');
  expect((await ledger('show')).content).toContain('On the treasury account: 600 aUEC');

  const bonus = await ledger('owe', { amount: '50', note: 'bonus' }, runner);
  const entry = Number(new RegExp(`#(\\d+) Owed to \`user${runner.id}\`: 50 aUEC`).exec(bonus.content)![1]);
  expect((await ledger('undo', { entry })).content).toContain('Done.');
});

test('payouts fall on Friday at 5 pm Eastern, in winter and in summer', () => {
  const next = (from: string) => nextPayday(new Date(from)).toISOString();
  expect(next('2026-12-24T12:00:00Z')).toBe('2026-12-25T22:00:00.000Z');
  expect(next('2026-12-25T22:00:00Z')).toBe('2027-01-01T22:00:00.000Z');
  expect(next('2027-06-01T12:00:00Z')).toBe('2027-06-04T21:00:00.000Z');
  // The week the clocks go forward.
  expect(next('2027-03-13T12:00:00Z')).toBe('2027-03-19T21:00:00.000Z');
});

test('"Forget me" waits for money on its way, then takes the name out of the treasury', async ({ request, browser }) => {
  const owner = { id: unique(), roles: ['90003'] };
  const member = { id: unique(), roles: [] };
  const name = `Gone ${member.id}`;
  const ledger = (sub: string, values: Record<string, string | number>) =>
    send(request, owner, 2, {
      name: 'ledger',
      options: [{ name: sub, options: options({ member: member.id, ...values }) }],
      resolved: { users: { [member.id]: { id: member.id, username: name } } },
    });
  await ledger('owe', { amount: '70', note: 'bonus' });

  const value = await new SignJWT({ name, roles: [] })
    .setProtectedHeader({ alg: 'HS256' }).setIssuer('the-krypt').setSubject(member.id).setExpirationTime('1h')
    .sign(new TextEncoder().encode('only-for-tests-only-for-tests-only-for-tests'));
  const context = await browser.newContext();
  await context.addCookies([{ name: 'krypt', value, url: 'http://localhost:4321', httpOnly: true, sameSite: 'Lax' }]);
  const page = await context.newPage();
  const forget = async () => {
    await page.goto('http://localhost:4321/dossier/');
    await page.locator('summary', { hasText: 'Forget me' }).click();
    await page.getByRole('button', { name: 'Yes, forget me' }).click();
  };
  await forget();
  await expect(page.getByText('the treasury still owes')).toBeVisible();

  await send(request, owner, 3, { custom_id: `paid:${member.id}:70` });
  await forget();
  await expect(page.getByText('the treasury still owes')).toBeHidden();
  const shown = (await send(request, owner, 2, { name: 'ledger', options: [{ name: 'show', options: [] }] })).content;
  expect(shown).not.toContain(name);
  expect(shown).toContain('Forgotten member');
});
