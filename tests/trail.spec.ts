import { expect, test, type Page } from '@playwright/test';

const INVITE = 'https://discord.gg/not-a-real-invite';
const NO_INVITE = 'http://localhost:4325';
const CLOSED = 'http://localhost:4322';

const say = async (page: Page, word: string) => {
  await page.getByLabel('What is the word?').fill(word);
  await page.getByRole('button', { name: 'Say it' }).click();
};
const title = (page: Page) => page.getByRole('heading', { level: 1 });
const progress = async (page: Page) => (await page.context().cookies()).find((c) => c.name === 'krypt-trail');

test('the word in the light leads down to the first door', async ({ page }) => {
  await page.goto('/#main');
  const run = async (command: string) => {
    await page.locator('#command').fill(command);
    await page.locator('#command').press('Enter');
  };
  await run('knox');
  await expect(page.locator('#output > div').last()).toContainText('Type descend');
  await run('descend');
  await expect(page).toHaveURL(/\/knox\/$/);
  await expect(title(page)).toHaveText('First sample');
});

test('the whole trail ends in the invite, which is on no page before that', async ({ page }) => {
  const problems: string[] = [];
  page.on('console', (m) => m.type() === 'error' && problems.push(m.text()));
  const noInvite = async () => expect(await page.content()).not.toContain(INVITE);

  await page.goto('/knox/');
  expect(await page.content()).toContain('<!-- sample comment -->');
  await noInvite();
  await say(page, 'nonsense');
  await expect(page.getByRole('alert')).toContainText('not the word');
  await expect(title(page)).toHaveText('First sample');
  // Case, spaces and punctuation do not count.
  await say(page, ' SAMPLE-one! ');
  await expect(title(page)).toHaveText('Second sample');
  await expect(page.locator('.behind li')).toHaveText(['Sample One']);
  await noInvite();
  expect((await page.reload())!.headers()['x-sample']).toBe('sample header');
  await say(page, 'two');
  await expect(title(page)).toHaveText('Third sample');
  expect(await page.evaluate(() => document.cookie)).toContain('knox-sample=sample.cookie');
  expect(await page.locator('.plate').evaluate((i: HTMLImageElement) => i.naturalWidth)).toBe(1);
  await noInvite();
  await say(page, 'three');
  await expect(title(page)).toHaveText('Sample end');
  await expect(page.getByRole('link', { name: 'Enter the Discord' })).toHaveAttribute('href', INVITE);
  expect(await progress(page)).toMatchObject({ httpOnly: true, sameSite: 'Lax' });
  expect(problems).toEqual([]);
});

test('doors cannot be skipped', async ({ page, request }) => {
  await page.goto('/knox/');
  await say(page, 'three');
  await expect(title(page)).toHaveText('First sample');
  // Naming a later door in the form changes nothing.
  await page.locator('[name=door]').evaluate((e: HTMLInputElement) => { e.value = '3'; });
  await say(page, 'three');
  await expect(title(page)).toHaveText('First sample');

  await say(page, 'uno');
  await expect(title(page)).toHaveText('Second sample');
  const cookie = (await progress(page))!;
  const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const [head, body, signature] = cookie.value.split('.') as [string, string, string];
  const claims = { ...JSON.parse(Buffer.from(body, 'base64url').toString()), opened: 3 };
  for (const value of [`${head}.${encode(claims)}.${signature}`, `${encode({ alg: 'none' })}.${encode(claims)}.`]) {
    await page.context().addCookies([{ ...cookie, value }]);
    await page.goto('/knox/');
    await expect(title(page)).toHaveText('First sample');
  }
  // A place on the trail is not a sign-in.
  const response = await request.get('/dossier/', { headers: { cookie: `krypt=${cookie.value}` }, maxRedirects: 0 });
  expect(response.headers().location).toBe('/enlist/');
});

test('a form without a word, or from another site, opens nothing', async ({ request }) => {
  const empty = await request.post('/knox/', { headers: { origin: 'http://localhost:4321' }, form: { door: '1' }, maxRedirects: 0 });
  expect(empty.headers().location).toBe('/knox/?wrong');
  const foreign = await request.post('/knox/', { headers: { origin: 'https://example.com' }, form: { door: '1', word: 'uno' }, maxRedirects: 0 });
  expect(foreign.status()).toBe(403);
});

test('side rooms and robots.txt come from the setting', async ({ page, request }) => {
  expect(await (await request.get('/robots.txt')).text()).toContain('Disallow: /knox/attic/');
  await page.goto('/knox/attic/');
  await expect(page.locator('.wall span')).toHaveText(['Line one.', 'Line two.']);
  expect(await page.content()).toContain('<!-- room comment -->');
  for (const path of ['/knox/constructor/', '/knox/cellar/', '/nowhere/']) {
    expect((await page.goto(path))!.status()).toBe(404);
    await expect(title(page)).toHaveText('This grave is empty');
  }
});

test('without an invite the place is kept', async ({ page }) => {
  await page.goto(`${NO_INVITE}/knox/`);
  for (const word of ['uno', 'two', 'three']) await say(page, word);
  await expect(title(page)).toHaveText('Sample end');
  await expect(page.getByText('Your place is kept, so')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Enter the Discord' })).toHaveCount(0);
});

test('the stair ends at a wall until the trail is set up', async ({ page, request }) => {
  await page.goto(`${CLOSED}/knox/`);
  await expect(page.getByText('it ends at a wall')).toBeVisible();
  await expect(page.getByLabel('What is the word?')).toHaveCount(0);
  expect((await request.get(`${CLOSED}/knox/attic/`)).status()).toBe(404);
  expect(await (await request.get(`${CLOSED}/robots.txt`)).text()).toContain('User-agent');
});

test('the trail works without JavaScript and fits a small screen', async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 360, height: 700 } });
  const page = await context.newPage();
  await page.goto('http://localhost:4321/knox/');
  await page.getByText('Whisper me something').click();
  await expect(page.getByText('Sample hint.')).toBeVisible();
  await say(page, 'uno');
  await expect(title(page)).toHaveText('Second sample');
  await context.close();
});

test('the front page has a few things to find', async ({ page }) => {
  const said: string[] = [];
  page.on('console', (m) => said.push(m.text()));
  await page.goto('/#main');
  expect(said.join()).toContain('You brought tools');
  expect(await page.content()).toContain('<!-- You looked under the hull plating.');
  await page.locator('#command').fill('sudo');
  await page.locator('#command').press('Enter');
  await expect(page.locator('#output > div').last()).toContainText('one Architekt');
  await expect(page.locator('.on-paper')).toBeHidden();
  await page.emulateMedia({ media: 'print' });
  await expect(page.locator('.on-paper')).toBeVisible();
});
