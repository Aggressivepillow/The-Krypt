import { expect, test, type Browser, type Page } from '@playwright/test';
import { SignJWT } from 'jose';
import { signed } from './bot-keys';

const SITE = 'http://localhost:4321';
const FAKE = 'http://localhost:4330';
let count = 0;
const unique = () => `${process.pid}${Date.now()}${++count}`;

async function member(browser: Browser, name: string, roles: string[] = []): Promise<Page> {
  const value = await new SignJWT({ name, roles })
    .setProtectedHeader({ alg: 'HS256' }).setIssuer('the-krypt').setSubject(unique()).setExpirationTime('1h')
    .sign(new TextEncoder().encode('only-for-tests-only-for-tests-only-for-tests'));
  const context = await browser.newContext();
  await context.addCookies([{ name: 'krypt', value, url: SITE, httpOnly: true, sameSite: 'Lax' }]);
  return context.newPage();
}
const press = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).click();

test('a job carries its hurry, its messages and its thanks, and the messages go when it ends', async ({ browser }) => {
  const seeker = await member(browser, 'Sal Talker');
  const broker = await member(browser, 'Bo Talker', ['broker']);
  const harvester = await member(browser, 'Hal Talker', ['harvester']);
  const runner = await member(browser, 'Ru Talker', ['runner']);
  const outsider = await member(browser, 'Otto Talker', ['harvester']);
  const title = `Talk ${unique()}`;

  await seeker.goto('/board/new/');
  await seeker.getByLabel('Goods').check();
  await seeker.getByLabel('What do you want?').fill(title);
  await seeker.getByLabel('Additional info or requests').fill('Grim HEX locker');
  await seeker.getByLabel('How soon?').selectOption('1');
  await seeker.getByLabel('Ask for a guard on the run').check();
  await press(seeker, 'Post it');
  await expect(seeker).toHaveURL(/\/board\/\d+\/$/);
  const url = seeker.url();
  await expect(seeker.locator('main')).toContainText('Needed by');
  await expect(seeker.locator('main')).toContainText('Wanted on the run');
  // Nobody is on the other side yet.
  await expect(seeker.getByLabel('Your message')).toHaveCount(0);

  await broker.goto(url);
  await broker.getByLabel('Price for the seeker').fill('100');
  await broker.getByLabel('Pay for the harvester').fill('40');
  await broker.getByLabel('Pay for the runner').fill('30');
  await press(broker, 'Send the price');
  await broker.getByLabel('Your message').fill('Which colour <b>crate</b>?');
  await press(broker, 'Send a message');

  await seeker.goto(url);
  const said = seeker.locator('.said');
  await expect(said).toContainText('Broker Which colour <b>crate</b>?');
  await expect(said).not.toContainText('Bo Talker');
  await press(seeker, 'Agree to the price');
  await outsider.goto(url);
  await expect(outsider.locator('main')).toContainText(title);
  await expect(outsider.locator('main')).not.toContainText('crate');

  await harvester.goto(url);
  await press(harvester, 'Take the hunt');
  await expect(harvester.locator('.said')).toContainText('crate');
  await harvester.getByLabel('Where does it lie?').fill('Third shelf');
  await press(harvester, 'I found it');
  await runner.goto(url);
  await press(runner, 'Take the koffer');
  await press(runner, 'I delivered it');

  await seeker.goto(url);
  await seeker.getByLabel('How did it go?').selectOption('3');
  await seeker.getByLabel('A word to the crew').fill('Quick and quiet');
  await press(seeker, 'Thank the crew');
  await expect(seeker.getByRole('button', { name: 'Thank the crew' })).toHaveCount(0);
  await runner.goto(url);
  await expect(runner.locator('main')).toContainText('Superb: Quick and quiet');

  await press(seeker, 'Koffer received');
  await expect(seeker.locator('.said')).toHaveCount(0);
  await seeker.getByRole('link', { name: 'Ask again' }).click();
  await expect(seeker.getByLabel('What do you want?')).toHaveValue(title);
  await expect(seeker.getByLabel('Goods')).toBeChecked();

  await outsider.goto('/tally/');
  await expect(outsider.locator('main')).toContainText(/\d+ koffers? delivered/);
  await expect(outsider.locator('main')).not.toContainText(title);
});

test('in Discord, the same job takes a hurry, a message and can be asked again', async ({ request }) => {
  const person = (name: string, roles: string[] = []) => {
    const id = unique();
    const send = async (type: number, data: object, message?: object) => {
      const token = `tok-${unique()}`;
      const body = JSON.stringify({
        type, token, application_id: '10001', guild_id: '50005', data, message,
        member: { user: { id, username: name, global_name: name }, roles },
      });
      return { token, reply: await (await request.post('/discord/interactions', { headers: signed(body), data: body })).json() };
    };
    const answer = async (type: number, data: object) => {
      const { token } = await send(type, data);
      let sent: any = null;
      await expect.poll(async () => (sent = await (await request.get(`${FAKE}/answer?token=${token}`)).json())).not.toBeNull();
      return sent;
    };
    const fill = (custom_id: string, values: Record<string, string | string[]>) => answer(5, {
      custom_id,
      components: Object.entries(values).map(([k, v]) => ({ type: 18, component: Array.isArray(v) ? { custom_id: k, values: v } : { custom_id: k, value: v } })),
    });
    return { send, answer, fill };
  };
  const seeker = person('Sal Chat');
  const broker = person('Bo Chat', ['90001']);

  const posted = await seeker.fill('post', { koffer: ['goods'], title: 'Cold `beer`', details: '', destination: 'Hangar', soon: ['7', '3', 'escort'] });
  const text = posted.embeds[0].description;
  expect(text).toContain('Needed by');
  expect(text).toContain('Wanted on the run');
  const id = /#(\d+)/.exec(posted.embeds[0].title)![1];

  await broker.fill(`modal:price:${id}`, { price: '100', 'harvester-pay': '40', 'runner-pay': '30' });
  const after = await broker.fill(`modal:say:${id}`, { message: 'How much? @everyone' });
  expect(after.embeds[0].description).toContain('Broker: `How much? @everyone`');

  // The form that asks again is filled in from the message whose button was pressed.
  const { reply } = await seeker.send(3, { custom_id: 'again:goods' }, { embeds: posted.embeds });
  expect(reply.type).toBe(9);
  expect(JSON.stringify(reply.data)).toContain("Cold 'beer'");
});
