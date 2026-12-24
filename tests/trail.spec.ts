import { expect, test, type Page } from '@playwright/test';

const INVITE = 'https://discord.gg/not-a-real-invite';
const NO_INVITE = 'http://localhost:4325';
const NEXT_SEASON = 'http://localhost:4326';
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
  // The file that ls shows leads there too.
  await run('cat .knox');
  await expect(page.locator('#output > div').last()).toContainText('Type descend');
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

test('a door can hide a drawing in a sound', async ({ page }) => {
  await page.goto('/knox/');
  // The sound of a later door stays closed.
  expect((await page.request.get('/knox/signal.wav?2')).status()).toBe(404);
  await say(page, 'uno');
  await expect(page.locator('audio')).toHaveAttribute('src', '/knox/signal.wav?2');
  const response = await page.request.get('/knox/signal.wav');
  expect(response.headers()['content-type']).toBe('audio/wav');
  const file = await response.body();
  expect(file.subarray(0, 4).toString()).toBe('RIFF');
  expect(file.readUInt32LE(40)).toBe(file.length - 44);

  // How strong a tone is in the first or the second half. The sample draws high, then middle, and never low.
  const samples = Array.from({ length: (file.length - 44) / 2 }, (_, i) => file.readInt16LE(44 + i * 2));
  const strength = (hertz: number, half: 0 | 1) => {
    const size = samples.length / 2;
    let [a, b] = [0, 0];
    for (let i = 0; i < size; i++) {
      const turn = (2 * Math.PI * hertz * i) / 8000;
      a += samples[half * size + i]! * Math.cos(turn);
      b += samples[half * size + i]! * Math.sin(turn);
    }
    return Math.hypot(a, b) / size;
  };
  for (const [hertz, halves] of [[3500, [true, false]], [2000, [false, true]], [500, [false, false]]] as const) {
    expect(strength(hertz, 0) > 1000).toBe(halves[0]);
    expect(strength(hertz, 1) > 1000).toBe(halves[1]);
  }
  // The browser can play it.
  expect(await page.evaluate(() => new Promise<number>((done, fail) => {
    const sound = document.querySelector('audio')!;
    sound.onloadedmetadata = () => done(sound.duration);
    sound.onerror = () => fail(new Error('no sound'));
    sound.preload = 'metadata';
    sound.load();
  }))).toBeCloseTo(0.36, 2);
});

test('a side route can be taken and left, and ends where the doors end', async ({ page }) => {
  await page.goto('/knox/');
  await expect(page.locator('.footnote')).toHaveText('sample footnote');
  await page.getByRole('button', { name: 'Sample side way' }).click();
  await expect(title(page)).toHaveText('Side sample');
  await expect(page.locator('.footnote')).toHaveCount(0);
  await page.getByRole('button', { name: 'Go back to the first way' }).click();
  await expect(title(page)).toHaveText('First sample');
  // Offered at the first door only, but the word works at any main door.
  await say(page, 'uno');
  await expect(page.getByRole('button', { name: 'Sample side way' })).toHaveCount(0);
  await say(page, 'Sample turn!');
  await expect(title(page)).toHaveText('Side sample');
  // Going back keeps the place on the main way.
  await page.getByRole('button', { name: 'Go back to the first way' }).click();
  await expect(title(page)).toHaveText('Second sample');
  await say(page, 'sample turn');
  await say(page, 'sideways');
  await expect(title(page)).toHaveText('Sample end');
});

test('a touch screen is told at the first door that there is an easier way', async ({ page, isMobile }) => {
  await page.goto('/knox/');
  await expect(page.locator('.handheld')).toBeVisible({ visible: isMobile });
  await say(page, 'uno');
  await expect(page.locator('.handheld')).toHaveCount(0);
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
  expect(empty.headers().location).toBe('/knox/?wrong#say');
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

test('riddles sit in the code of pages that are built once', async ({ page, request }) => {
  const front = await (await request.get('/')).text();
  expect(front).toContain('<!-- sample riddle one -->');
  expect(front).not.toContain('sample riddle two');
  await page.goto('/ranks/');
  await expect(page.locator('meta[name=riddle]')).toHaveAttribute('content', 'sample riddle two');
  await page.goto('/lore/');
  await expect(page.locator('body')).toHaveAttribute('data-riddle', 'sample riddle three');
});

test('the picture on the front page carries the mark', async ({ page }) => {
  await page.goto('/#main');
  const hall = page.locator('.hall');
  await expect.poll(() => hall.evaluate((i: HTMLImageElement) => i.currentSrc)).toMatch(/\/marked\/hall-(computer|phone)-[0-9a-f]{8}\.webp$/);
  // The sample mark is a white square in a dark corner.
  const light = await hall.evaluate(async (i: HTMLImageElement) => {
    await i.decode();
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 40;
    const context = canvas.getContext('2d')!;
    // Drawn from a new image, because the page may show a scaled copy.
    const whole = new Image();
    whole.src = i.currentSrc;
    await whole.decode();
    context.drawImage(whole, 0, 0);
    return [[8, 8], [30, 30]].map(([x, y]) => context.getImageData(x!, y!, 1, 1).data[0]!);
  });
  expect(light[0]).toBeGreaterThan(200);
  expect(light[1]).toBeLessThan(60);
});

test('a new season starts everybody at the first door', async ({ page }) => {
  await page.goto('/knox/');
  await expect(page.getByText('These doors change on 1 April 2999.')).toBeVisible();
  await say(page, 'uno');
  await expect(title(page)).toHaveText('Second sample');
  // The same visitor, on a site with the same secret and the next season.
  await page.goto(`${NEXT_SEASON}/knox/`);
  await expect(title(page)).toHaveText('First sample');
  await expect(page.getByText('These doors change on')).toHaveCount(0);
  await say(page, 'uno');
  await expect(title(page)).toHaveText('Second sample');
});

test('without an invite the place is kept', async ({ page }) => {
  await page.goto(`${NO_INVITE}/knox/`);
  for (const word of ['uno', 'two', 'three']) await say(page, word);
  await expect(title(page)).toHaveText('Sample end');
  await expect(page.getByText('Your place is kept, so')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Enter the Discord' })).toHaveCount(0);
});

test('the hatch is welded shut until the trail is set up', async ({ page, request }) => {
  await page.goto(`${CLOSED}/knox/`);
  await expect(page.getByText('welded shut')).toBeVisible();
  await expect(page.getByLabel('What is the word?')).toHaveCount(0);
  expect((await request.get(`${CLOSED}/knox/attic/`)).status()).toBe(404);
  expect(await (await request.get(`${CLOSED}/robots.txt`)).text()).toContain('User-agent');
});

test('the trail works without JavaScript and fits a small screen', async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false, reducedMotion: 'reduce', viewport: { width: 360, height: 700 } });
  const page = await context.newPage();
  await page.goto('http://localhost:4321/knox/');
  await page.getByText('Ask the crew for a hint').click();
  await expect(page.getByText('Sample hint.')).toBeVisible();
  await say(page, 'nonsense');
  // On a small screen the reason has to be in view, not somewhere below the drawing.
  await expect(page.getByRole('alert')).toBeInViewport({ ratio: 1 });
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
