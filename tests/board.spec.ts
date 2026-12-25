import { expect, test, type Browser, type Page } from '@playwright/test';
import { SignJWT } from 'jose';
import pg from 'pg';
import { goal } from '../src/data/krypt';

const SITE = 'http://localhost:4321';
let count = 0;

/** A signed-in member with an ID of their own, so that tests running at once do not meet. */
async function member(browser: Browser, name: string, roles: string[] = []): Promise<Page> {
  const id = `${process.pid}${Date.now()}${++count}`;
  const value = await new SignJWT({ name, roles })
    .setProtectedHeader({ alg: 'HS256' }).setIssuer('the-krypt').setSubject(id).setExpirationTime('1h')
    .sign(new TextEncoder().encode('only-for-tests-only-for-tests-only-for-tests'));
  const context = await browser.newContext();
  await context.addCookies([{ name: 'krypt', value, url: SITE, httpOnly: true, sameSite: 'Lax' }]);
  return context.newPage();
}

const press = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).click();
const confirm = async (page: Page, name: string) => {
  await page.locator('summary', { hasText: name }).click();
  await page.locator('details[open]').getByRole('button').click();
};
const standing = (page: Page) => page.locator('.ledger > .does');

async function ask(page: Page, title: string): Promise<string> {
  await page.goto('/board/');
  await page.getByRole('link', { name: 'Post a request' }).click();
  await page.getByLabel('Dead drops').check();
  await page.getByLabel('What do you want?').fill(title);
  await page.getByLabel('What should the harvester know?').fill('Secret detail');
  await page.getByLabel('Additional info or requests').fill('Grim HEX locker');
  await press(page, 'Post it');
  await expect(page).toHaveURL(/\/board\/\d+\/$/);
  return page.url();
}
async function price(page: Page, url: string, [total, harvester, runner]: [string, string, string]) {
  await page.goto(url);
  await page.getByLabel('Price for the seeker').fill(total);
  await page.getByLabel('Pay for the harvester').fill(harvester);
  await page.getByLabel('Pay for the runner').fill(runner);
  await press(page, 'Send the price');
}

test('a job goes from hand to hand, and each side learns only its own part', async ({ browser }) => {
  const seeker = await member(browser, 'Sal Seeker');
  const broker = await member(browser, 'Bo Broker', ['broker']);
  const harvester = await member(browser, 'Hal Harvester', ['harvester']);
  const runner = await member(browser, 'Ru Runner', ['runner']);
  const outsider = await member(browser, 'Otto Other', ['harvester', 'runner']);
  const text = async (page: Page) => { await page.goto(url); return page.locator('main').innerText(); };

  const title = `Route <b>${Date.now()}</b>`;
  const url = await ask(seeker, title);
  await expect(seeker.getByRole('heading', { level: 1 })).toHaveText(title);

  // Before it is priced, only brokers see it.
  for (const page of [harvester, runner]) expect(await text(page)).toContain('not yours to read');
  await broker.goto('/board/');
  await broker.getByRole('link', { name: title }).click();
  await price(broker, url, ['1,500,000', '600000', '200 000']);
  await expect(standing(broker)).toContainText('Priced');

  const quoted = await text(seeker);
  expect(quoted).toContain('1,500,000 aUEC');
  expect(quoted).not.toContain('600,000');
  await press(seeker, 'Agree to the price');

  const offered = await text(harvester);
  expect(offered).toContain('Secret detail');
  expect(offered).toContain('600,000 aUEC');
  for (const hidden of ['Sal Seeker', 'Grim HEX', '1,500,000', '200,000']) expect(offered).not.toContain(hidden);
  await press(harvester, 'Take the hunt');
  expect(await text(outsider)).toContain('not yours to read');
  await harvester.getByLabel('Where does it lie?').fill('Under the third crate');
  await press(harvester, 'I found it');

  // Someone who has not taken the koffer is not told where it lies.
  const lying = await text(outsider);
  expect(lying).toContain('Grim HEX');
  expect(lying).not.toContain('third crate');
  const sealed = await text(runner);
  for (const hidden of [title, 'Secret detail', 'Sal Seeker', 'Hal Harvester', '600,000', 'third crate']) expect(sealed).not.toContain(hidden);
  await press(runner, 'Take the koffer');
  await expect(runner.locator('main')).toContainText('Under the third crate');
  expect(await runner.content()).not.toContain('Secret detail');
  await press(runner, 'I delivered it');

  const delivered = await text(seeker);
  for (const hidden of ['Hal Harvester', 'Ru Runner', 'third crate']) expect(delivered).not.toContain(hidden);
  await press(seeker, 'Koffer received');
  await expect(standing(seeker)).toHaveText('Done');
  // Details and places are erased for everyone, the broker included.
  const kept = await text(broker);
  expect(kept).toContain('Hal Harvester');
  for (const gone of ['Secret detail', 'Grim HEX', 'third crate']) expect(kept).not.toContain(gone);
});

test('a finished job moves the shared goal along', async ({ browser }) => {
  test.skip(Date.now() >= Date.parse(goal.until), 'the goal has ended');
  const seeker = await member(browser, 'Gus');
  const broker = await member(browser, 'Gil', ['broker', 'harvester', 'runner']);
  const runner = await member(browser, 'Gia', ['runner']);
  // Other tests finish jobs at the same time, so the count is only known to grow.
  const count = async () => {
    await seeker.goto('/board/');
    return Number((await seeker.locator('.goal').innerText()).match(/(\d+) of \d+ koffers/)![1]);
  };
  const before = await count();
  const url = await ask(seeker, `Goal ${Date.now()}`);
  await price(broker, url, ['100', '50', '20']);
  await seeker.goto(url);
  await press(seeker, 'Agree to the price');
  await broker.goto(url);
  await press(broker, 'Take the hunt');
  await broker.getByLabel('Where does it lie?').fill('Adrift');
  await press(broker, 'I found it');
  await runner.goto(url);
  await press(runner, 'Take the koffer');
  await press(runner, 'I delivered it');
  await seeker.goto(url);
  await press(seeker, 'Koffer received');
  await expect(standing(seeker)).toHaveText('Done');
  expect(await count()).toBeGreaterThan(before);
});

test('an exact spot is told only to those on the job, and erased with it', async ({ browser }) => {
  const seeker = await member(browser, 'Sal');
  const [broker, otherBroker] = [await member(browser, 'Bo', ['broker']), await member(browser, 'Bea', ['broker'])];
  const harvester = await member(browser, 'Hal', ['harvester']);
  const [runner, otherRunner] = [await member(browser, 'Ru', ['runner']), await member(browser, 'Ro', ['runner'])];
  const text = async (page: Page) => { await page.goto(url); return page.locator('main').innerText(); };

  await seeker.goto('/board/new/');
  await seeker.getByLabel('What do you want?').fill('Exact spot');
  await seeker.getByLabel('Additional info or requests').fill('A wreck');
  await seeker.getByLabel('Planet or moon').fill('Daymar');
  await seeker.getByText('Add exact coordinates').click();
  await seeker.getByLabel('Latitude').fill('-12.3456');
  await seeker.getByLabel('Longitude').fill('190');
  await press(seeker, 'Post it');
  // A mistake keeps what was typed, and leaves the fields open.
  await expect(seeker.getByRole('alert')).toContainText('cannot be read');
  await expect(seeker.getByLabel('Latitude')).toHaveValue('-12.3456');
  await expect(seeker.getByLabel('Planet or moon')).toHaveValue('Daymar');
  await seeker.getByLabel('Longitude').fill('45,5 w');
  await press(seeker, 'Post it');
  await expect(seeker).toHaveURL(/\/board\/\d+\/$/);
  const url = seeker.url();
  const goal = 'Stanton, Daymar, 12.3456° S, 45.5° W';
  await expect(seeker.locator('dl')).toContainText(goal);

  for (const page of [broker, otherBroker]) {
    const offered = await text(page);
    expect(offered).toContain('Sealed until you take the job');
    expect(offered).not.toContain('Daymar');
  }
  await price(broker, url, ['100', '50', '20']);
  await expect(broker.locator('dl')).toContainText(goal);
  await seeker.goto(url);
  await press(seeker, 'Agree to the price');
  await expect(standing(seeker)).toContainText('Agreed');

  // The harvester is not told where the koffer goes, only that they must leave it somewhere.
  const hunt = await text(harvester);
  for (const hidden of ['Daymar', 'Sealed until']) expect(hunt).not.toContain(hidden);
  await press(harvester, 'Take the hunt');
  await harvester.getByLabel('Where does it lie?').fill('Adrift');
  await harvester.getByText('Add exact coordinates').click();
  await harvester.getByLabel('Star system').selectOption('Pyro');
  await harvester.getByLabel('Your /showlocation line').fill('Coordinates: x:-43498588585.727356 y:-18397314648.922775 z:33676.674324');
  await press(harvester, 'I found it');
  const lies = 'Pyro, x:-43498588586 y:-18397314649 z:33677';
  await expect(harvester.locator('dl')).toContainText(lies);
  expect(await text(seeker)).not.toContain('Pyro');

  expect(await text(runner)).toContain('Sealed until you take the job');
  await press(runner, 'Take the koffer');
  await expect(runner.locator('dl')).toContainText(lies);
  await expect(runner.locator('dl')).toContainText(goal);
  expect(await text(otherRunner)).not.toContain('Pyro');

  // A runner who puts it down is no longer on the job, and a new place replaces the old spot.
  await runner.locator('summary', { hasText: 'Put the koffer down' }).click();
  await runner.getByLabel('Where do you leave it?').fill('Elsewhere');
  await press(runner, 'Yes, do it');
  await expect(standing(runner)).toContainText('waiting for a runner');
  expect(await runner.content()).not.toContain('Daymar');
  expect(await text(broker)).not.toContain('Pyro');
  // The harvester is not told the new place. The broker is told who knew the old one.
  expect(await text(harvester)).not.toContain('Elsewhere');
  await expect(broker.locator('dl')).toContainText('Put down before by');
  expect(await text(otherRunner)).not.toContain('Put down before');
  await confirm(broker, 'Call the deal off');
  await expect(standing(broker)).toHaveText('Called off');
  await expect(broker.locator('main')).not.toContainText('Daymar');
});

test('coordinates are checked on the server', async ({ browser }) => {
  const good = { koffer: 'goods', title: 'x', details: '', destination: 'y' };
  const ground = { system: 'Nyx', body: 'Delamar', latitude: '0', longitude: '-0' };
  const space = { system: 'Nyx', showlocation: 'x:1 y:-2.5 z:0' };
  const send = async (form: Record<string, string>) => {
    const page = await member(browser, 'Sal');
    const answer = await page.request.post('/board/new/', { form: { ...good, ...form }, headers: { origin: SITE }, maxRedirects: 0 });
    await page.context().close();
    return answer.status();
  };
  for (const form of [
    ground, space, { ...ground, latitude: '90', longitude: '180° E' }, { body: 'Pyro IV' }, { ...ground, system: '' },
    { system: 'Nyx' }, { place: 'Daymar: Jumptown' }, { system: 'Stanton', body: 'Daymar', place: 'Daymar: Jumptown' }, { ...ground, place: 'Delamar: Levski' },
  ]) {
    expect(await send(form as Record<string, string>), JSON.stringify(form)).toBe(303);
  }
  const bad: Record<string, string>[] = [
    { system: 'Earth' }, { destination: '' }, { body: 'Yela', place: 'Daymar: Jumptown' }, { system: 'Pyro', place: 'Daymar: Jumptown' },
    { place: 'Daymar: Levski' }, { place: 'Jumptown' }, { place: 'constructor: name' }, { ...space, place: 'Delamar: Levski' }, { ...ground, system: 'Earth' }, { ...ground, system: 'Stanton' }, { ...ground, body: '' }, { ...ground, body: 'Nyx II' }, { body: 'Earth' },
    { ...ground, latitude: '90.1' }, { ...ground, latitude: '-1 S' }, { ...ground, latitude: '1 E' }, { ...ground, longitude: '' },
    { ...ground, ...space }, { ...space, showlocation: 'x:1 y:2' }, { ...space, showlocation: 'x:1e9 y:2 z:3' }, { ...space, showlocation: '<b>x:1 y:2 z:3</b>' },
  ];
  for (const form of bad) expect(await send(form), JSON.stringify(form)).toBe(400);
});

test('a role is checked on the server, whatever the browser sends', async ({ browser }) => {
  const seeker = await member(browser, 'Sal', ['broker', 'harvester', 'runner']);
  const plain = await member(browser, 'Plain');
  const url = await ask(seeker, 'Role check');
  const send = (page: Page, form: Record<string, string>, origin = SITE) =>
    page.request.post(url, { form, headers: { origin }, maxRedirects: 0 });
  const quote = { do: 'price', price: '10', 'harvester-pay': '1', 'runner-pay': '1' };
  const everything = [quote, { do: 'accept', price: '10' }, { do: 'hunt' }, { do: 'found', pickup: 'x' }, { do: 'carry' },
    { do: 'deliver' }, { do: 'close' }, { do: 'withdraw' }, { do: 'call-off' }, { do: 'strike' }, { do: 'constructor' }, {}];
  // 404, because this member may not even see it.
  for (const form of everything) expect((await send(plain, form as Record<string, string>)).status()).toBe(404);
  // Nobody works on their own request, whatever roles they hold.
  expect((await send(seeker, quote)).status()).toBe(409);
  // Another site cannot post in a member's name.
  expect((await send(seeker, { do: 'withdraw' }, 'https://example.com')).status()).toBe(403);
  await seeker.reload();
  await expect(standing(seeker)).toHaveText('Waiting for a broker');
});

test('two people cannot take the same job', async ({ browser }) => {
  const seeker = await member(browser, 'Sal');
  const broker = await member(browser, 'Bo', ['broker']);
  const url = await ask(seeker, 'Race');
  await price(broker, url, ['100', '50', '50']);
  await seeker.goto(url);
  await press(seeker, 'Agree to the price');
  await expect(standing(seeker)).toContainText('Agreed');
  const racers = await Promise.all(Array.from({ length: 6 }, (_, i) => member(browser, `H${i}`, ['harvester'])));
  const answers = await Promise.all(racers.map((page) =>
    page.request.post(url, { form: { do: 'hunt' }, headers: { origin: SITE }, maxRedirects: 0 })));
  expect(answers.map((a) => a.status()).sort()).toEqual([303, 404, 404, 404, 404, 404]);
  await seeker.reload();
  await expect(standing(seeker)).toHaveText('A harvester is on it');
});

test('a seeker cannot agree to a price that changed meanwhile', async ({ browser }) => {
  const seeker = await member(browser, 'Sal');
  const broker = await member(browser, 'Bo', ['broker']);
  const url = await ask(seeker, 'Price change');
  await price(broker, url, ['100', '50', '60']);
  await expect(broker.getByRole('alert')).toContainText('more than the price');
  await expect(broker.getByLabel('Pay for the runner')).toHaveValue('60');
  await price(broker, url, ['100', '50', '-5']);
  await expect(broker.getByRole('alert')).toContainText('whole number');
  await price(broker, url, ['100', '50', '20']);
  await seeker.goto(url);
  await price(broker, url, ['900', '50', '20']);
  await expect(broker.locator('dl')).toContainText('900 aUEC');
  await press(seeker, 'Agree to the price');
  await expect(seeker.getByRole('alert')).toContainText('no longer possible');
  await expect(seeker.locator('dl')).toContainText('900 aUEC');
});

test('a hunt and a koffer can be put down for someone else', async ({ browser }) => {
  const seeker = await member(browser, 'Sal');
  const broker = await member(browser, 'Bo', ['broker']);
  const worker = await member(browser, 'Wyn', ['harvester', 'runner']);
  const url = await ask(seeker, 'Put down');
  await price(broker, url, ['100', '50', '20']);
  await seeker.goto(url);
  await press(seeker, 'Agree to the price');
  await expect(standing(seeker)).toContainText('Agreed');
  await worker.goto(url);
  await press(worker, 'Take the hunt');
  await confirm(worker, 'Give up the hunt');
  await expect(standing(worker)).toHaveText('Agreed, waiting for a harvester');
  await press(worker, 'Take the hunt');
  await worker.getByLabel('Where does it lie?').fill('First place');
  await press(worker, 'I found it');
  await press(worker, 'Take the koffer');
  await worker.locator('summary', { hasText: 'Put the koffer down' }).click();
  await worker.getByLabel('Where do you leave it?').fill('Second place');
  await press(worker, 'Yes, do it');
  await expect(standing(worker)).toHaveText('Found, waiting for a runner');
  await broker.goto(url);
  await expect(broker.locator('dl')).toContainText('Second place');
  await confirm(broker, 'Call the deal off');
  await expect(standing(broker)).toHaveText('Called off');
  await expect(broker.locator('main')).not.toContainText('Second place');
});

test('the Architekt sees every request and can strike one', async ({ browser }) => {
  const seeker = await member(browser, 'Sal Seeker');
  const architekt = await member(browser, 'Archi', ['architekt']);
  const url = await ask(seeker, 'Strike me');
  await architekt.goto(url);
  await expect(architekt.locator('dl')).toContainText('Sal Seeker');
  await confirm(architekt, 'Strike it from the ledger');
  await expect(architekt).toHaveURL(/\/board\/$/);
  expect((await seeker.goto(url))!.status()).toBe(404);
});

test('a seeker can have five requests open, and keeps what was typed when refused', async ({ browser }) => {
  const seeker = await member(browser, 'Sal');
  let url = '';
  for (let i = 1; i <= 5; i++) url = await ask(seeker, `Number ${i}`);
  await seeker.goto('/board/new/');
  await seeker.getByLabel('What do you want?').fill('Sixth');
  await seeker.getByLabel('What should the harvester know?').fill('</textarea><script>x</script>');
  await seeker.getByLabel('Additional info or requests').fill('Lorville');
  await press(seeker, 'Post it');
  await expect(seeker.getByRole('alert')).toContainText('five requests open');
  await expect(seeker.getByLabel('What should the harvester know?')).toHaveValue('</textarea><script>x</script>');
  await seeker.goto(url);
  await confirm(seeker, 'Withdraw the request');
  await expect(standing(seeker)).toHaveText('Withdrawn by the seeker');
  await ask(seeker, 'Sixth');
});

test('the limits hold for requests sent at once, and for a whole day', async ({ browser }) => {
  const send = (page: Page, url = '/board/new/', form: Record<string, string> = { koffer: 'goods', title: 'x', destination: 'y' }) =>
    page.request.post(url, { form, headers: { origin: SITE }, maxRedirects: 0 });
  const hasty = await member(browser, 'Hasty');
  const answers = await Promise.all(Array.from({ length: 15 }, () => send(hasty)));
  expect(answers.filter((a) => a.status() === 303)).toHaveLength(5);

  const restless = await member(browser, 'Restless');
  for (let i = 0; i < 20; i++) {
    const posted = await send(restless);
    expect(posted.status()).toBe(303);
    expect((await send(restless, posted.headers().location, { do: 'withdraw' })).status()).toBe(303);
  }
  const refused = await send(restless);
  expect(refused.status()).toBe(400);
  expect(await refused.text()).toContain('twenty requests in a day');
});

test('one seeker with many requests does not hide the others', async ({ browser }) => {
  const harvester = await member(browser, 'Hal', ['harvester']);
  const crowd = `crowd-${process.pid}-${Date.now()}`;
  const database = new pg.Client(process.env.TEST_DATABASE_URL || 'postgres://postgres@localhost:4331/postgres');
  await harvester.goto('/board/'); // Makes sure that the table is there.
  await database.connect();
  try {
    const add = `INSERT INTO requests (status, koffer, title, details, destination, seeker_id, seeker_name)
      SELECT 'agreed', 'goods', $1, '', 'y', $2, 'Sal' FROM generate_series(1, $3::int)`;
    await database.query(add, ['Many', crowd, 40]);
    await database.query(add, [`Single ${crowd}`, `${crowd}-2`, 1]);
    await harvester.reload();
    await expect(harvester.getByRole('link', { name: `Single ${crowd}` })).toBeVisible();
  } finally {
    await database.query('DELETE FROM requests WHERE seeker_id IN ($1, $2)', [crowd, `${crowd}-2`]);
    await database.end();
  }
});

test('a request that skips the form is still checked', async ({ browser }) => {
  const seeker = await member(browser, 'Sal');
  const good = { koffer: 'goods', title: 'x', details: '', destination: 'y' };
  const send = async (form: Record<string, string>) =>
    (await seeker.request.post('/board/new/', { form, headers: { origin: SITE }, maxRedirects: 0 })).status();
  expect(await send({ ...good, koffer: 'weapons' })).toBe(400);
  expect(await send({ ...good, title: ' \u202e ' })).toBe(400);
  // Characters that take no ink would make a request without a visible name.
  for (const title of ['\u200b', '\u3164', '\u200e\u2060', '\u2800']) expect(await send({ ...good, title })).toBe(400);
  expect(await send({ ...good, title: 'x'.repeat(81) })).toBe(400);
  expect(await send({ ...good, title: 'null\u0000byte' })).toBe(303);
  for (const id of ['0', '-1', '1e3', '99999999999999', 'x']) {
    expect((await seeker.request.get(`/board/${id}/`)).status()).toBe(404);
  }
});

test('another database user cannot read the requests, even when allowed to', async ({ browser }) => {
  await ask(await member(browser, 'Sal'), 'Not for the web API');
  const database = new pg.Client(process.env.TEST_DATABASE_URL || 'postgres://postgres@localhost:4331/postgres');
  await database.connect();
  try {
    const role = `visitor_${process.pid}_${Date.now()}`;
    // Rolled back at the end, so that nothing of it stays.
    await database.query(`BEGIN; CREATE ROLE ${role}; GRANT SELECT ON requests TO ${role}`);
    expect((await database.query('SELECT id FROM requests')).rows.length).toBeGreaterThan(0);
    await database.query(`SET LOCAL ROLE ${role}`);
    expect((await database.query('SELECT id FROM requests')).rows).toEqual([]);
  } finally {
    await database.query('ROLLBACK');
    await database.end();
  }
});

test('the board needs a session and a database', async ({ page, browser }) => {
  for (const path of ['/board/', '/board/new/', '/board/1/']) {
    await page.goto(path);
    await expect(page).toHaveURL(`${SITE}/enlist/?next=${encodeURIComponent(path)}`);
  }
  await expect(page.getByText('strikes them')).toBeVisible();
  // A session from before the board has no ID in it, so its owner signs in again.
  const old = await new SignJWT({ name: 'Old', roles: [] })
    .setProtectedHeader({ alg: 'HS256' }).setIssuer('the-krypt').setExpirationTime('1h')
    .sign(new TextEncoder().encode('only-for-tests-only-for-tests-only-for-tests'));
  await page.context().addCookies([{ name: 'krypt', value: old, url: SITE }]);
  await page.goto('/board/');
  await expect(page).toHaveURL(`${SITE}/enlist/?next=%2Fboard%2F`);

  // The site on this port has sign-in but no database, or one that does not answer.
  for (const [port, message] of [[4323, 'not up yet'], [4324, 'does not answer']] as const) {
    const visitor = await member(browser, 'Sal');
    expect((await visitor.goto(`http://localhost:${port}/board/`))!.status()).toBe(503);
    await expect(visitor.getByRole('alert')).toContainText(message);
    await visitor.goto(`http://localhost:${port}/dossier/`);
    await expect(visitor.getByRole('link', { name: 'Go to the board' })).toHaveCount(port === 4323 ? 0 : 1);
  }
});

test('the board works without JavaScript and fits a narrow screen', async ({ browser }) => {
  const seeker = await member(browser, 'Sal');
  const problems: string[] = [];
  seeker.on('console', (m) => m.type() === 'error' && problems.push(m.text()));
  await seeker.setViewportSize({ width: 360, height: 700 });
  const url = await ask(seeker, 'W'.repeat(80));
  await seeker.goto('/board/new/');
  // Its one script, the search over planets and moons, runs under the site's content policy.
  await seeker.getByRole('combobox', { name: 'Planet or moon' }).fill('yel');
  await seeker.getByRole('combobox', { name: 'Planet or moon' }).press('ArrowDown');
  await seeker.getByRole('combobox', { name: 'Planet or moon' }).press('Enter');
  await expect(seeker.getByRole('combobox', { name: 'Planet or moon' })).toHaveValue('Yela');
  await seeker.getByText('Add exact coordinates').click();
  expect(await seeker.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  for (const path of ['/board/', '/board/new/', url]) {
    await seeker.goto(path);
    expect(await seeker.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  }
  expect(problems).toEqual([]);
});

test('the system, planet or moon and location lists follow each other', async ({ browser }) => {
  const seeker = await member(browser, 'Sal');
  await seeker.goto('/board/new/');
  const system = seeker.getByLabel('Star system');
  const body = seeker.getByRole('combobox', { name: 'Planet or moon' });
  const place = seeker.getByLabel('Location there');
  const found = seeker.getByRole('listbox').getByRole('option');

  await body.click();
  await expect(found).toHaveCount(30);
  await body.fill('crusader');
  await expect(found).toHaveText(['Crusader', 'Cellin, moon of Crusader', 'Daymar, moon of Crusader', 'Yela, moon of Crusader']);
  await found.filter({ hasText: 'Daymar' }).click();
  await expect(body).toHaveValue('Daymar');
  await expect(system).toHaveValue('Stanton');
  await expect(place.locator('optgroup')).toHaveCount(1);
  await place.selectOption('Daymar: Jumptown');

  // Another system clears what is not in it.
  await system.selectOption('Pyro');
  await expect(body).toHaveValue('');
  await expect(place).toHaveValue('');
  await body.fill('mon');
  await body.press('ArrowDown');
  await body.press('Enter');
  await expect(body).toHaveValue('Monox');
  await expect(seeker).toHaveURL(/\/board\/new\/$/);

  // A name that is not on the list stops the form.
  await seeker.getByLabel('What do you want?').fill('Typed wrong');
  await body.fill('zzz');
  await expect(seeker.getByRole('status')).toHaveText('None found.');
  await press(seeker, 'Post it');
  await expect(seeker).toHaveURL(/\/board\/new\/$/);

  // A location picked first fills in the body and the system. It is enough without any words.
  await body.fill('');
  await system.selectOption('');
  await place.selectOption('Delamar: Levski');
  await expect(body).toHaveValue('Delamar');
  await expect(system).toHaveValue('Nyx');
  await press(seeker, 'Post it');
  await expect(seeker.locator('dl')).toContainText('Nyx, Delamar, Levski');

  const state = await seeker.context().storageState();
  const context = await browser.newContext({ javaScriptEnabled: false, storageState: state, reducedMotion: 'reduce' });
  const plain = await context.newPage();
  await plain.goto(`${SITE}/board/new/`);
  await expect(plain.getByRole('listbox')).toHaveCount(0);
  await plain.getByLabel('What do you want?').fill('No script');
  await plain.getByLabel('Planet or moon').selectOption('Pyro IV');
  await press(plain, 'Post it');
  await expect(plain.locator('dl')).toContainText('Pyro, Pyro IV');
});

test('a price with a decimal point is refused, not read as a whole number', async ({ browser }) => {
  const seeker = await member(browser, 'Sal');
  const broker = await member(browser, 'Bo', ['broker']);
  const url = await ask(seeker, 'Decimals');
  for (const total of ['1.5', '2,5', '1 0', '1,000.000']) {
    await price(broker, url, [total, '0', '0']);
    await expect(broker.getByRole('alert')).toContainText('whole number');
    await expect(broker.getByLabel('Price for the seeker')).toHaveValue(total);
  }
  await price(broker, url, ['1.500.000', "600'000", '200 000']);
  await expect(broker.locator('dl')).toContainText('1,500,000 aUEC');
  await expect(broker.locator('dl')).toContainText('600,000 aUEC');
});

test('a row on the board names the place, when the place is all the seeker gave', async ({ browser }) => {
  const seeker = await member(browser, 'Sal');
  await seeker.goto('/board/new/');
  await seeker.getByLabel('What do you want?').fill('Only a place');
  await seeker.getByLabel('Planet or moon').fill('Daymar');
  await press(seeker, 'Post it');
  await expect(seeker).toHaveURL(/\/board\/\d+\/$/);
  await seeker.goto('/board/');
  await expect(seeker.locator('.ledger li', { hasText: 'Only a place' })).toContainText('to Stanton, Daymar');
});

test('pressing a button twice sends the form once', async ({ browser }) => {
  const seeker = await member(browser, 'Sal');
  await seeker.goto('/board/new/');
  await seeker.getByLabel('What do you want?').fill('Once only');
  await seeker.getByLabel('Additional info or requests').fill('Grim HEX locker');
  let posts = 0;
  // A slow answer leaves time for a second press.
  await seeker.route('**/board/new/', async (route) => {
    if (route.request().method() === 'POST') {
      posts++;
      await new Promise((done) => setTimeout(done, 500));
    }
    await route.continue();
  });
  await seeker.evaluate(() => {
    const form = document.querySelector<HTMLFormElement>('form.paper')!;
    form.requestSubmit();
    setTimeout(() => form.requestSubmit(), 100);
  });
  await expect(seeker).toHaveURL(/\/board\/\d+\/$/);
  expect(posts).toBe(1);
});

test('a broker can give up a job until a harvester takes it', async ({ browser }) => {
  const seeker = await member(browser, 'Sal');
  const first = await member(browser, 'Bo First', ['broker']);
  const second = await member(browser, 'Bea Second', ['broker']);
  const harvester = await member(browser, 'Hal', ['harvester']);
  const url = await ask(seeker, 'Handed back');
  const send = async (page: Page) => (await page.request.post(url, { form: { do: 'drop-price' }, headers: { origin: SITE }, maxRedirects: 0 })).status();

  await price(first, url, ['100', '50', '20']);
  await expect(standing(first)).toContainText('Priced');
  // Only the broker who holds it.
  expect(await send(seeker)).toBe(409);
  expect(await send(second)).toBe(404);
  await confirm(first, 'Give up the job');
  await expect(standing(first)).toHaveText('Waiting for a broker');
  await seeker.goto(url);
  await expect(seeker.locator('main')).not.toContainText('Bo First');
  await expect(seeker.locator('dl')).not.toContainText('aUEC');

  // It can be handed back after the seeker agreed, and then they are asked again.
  await price(second, url, ['300', '50', '20']);
  await seeker.goto(url);
  await press(seeker, 'Agree to the price');
  await second.goto(url);
  await confirm(second, 'Give up the job');
  await expect(standing(second)).toHaveText('Waiting for a broker');

  await price(first, url, ['200', '50', '20']);
  await seeker.goto(url);
  await press(seeker, 'Agree to the price');
  await harvester.goto(url);
  await press(harvester, 'Take the hunt');
  await first.goto(url);
  await expect(first.locator('summary', { hasText: 'Give up the job' })).toHaveCount(0);
  expect(await send(first)).toBe(409);
});
