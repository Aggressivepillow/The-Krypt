import { expect, test, type Page } from '@playwright/test';

const CLOSED = 'http://localhost:4322';

const signIn = async (page: Page, who: string) => {
  await page.goto('/enlist/');
  await page.getByRole('link', { name: 'Sign in with Discord' }).click();
  await page.getByRole('link', { name: who }).click();
};
const session = async (page: Page) => (await page.context().cookies()).find((c) => c.name === 'krypt');

test('a server member gets their name and roles', async ({ page }) => {
  await signIn(page, 'member');
  await expect(page).toHaveURL(/\/dossier\/$/);
  await expect(page.getByText('Your name is in the ledger.')).toBeVisible();
  // The name is shown as typed, never as markup.
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Vex <b>Marrow</b>');
  await expect(page.getByRole('heading', { level: 2 })).toHaveText(['Shade', 'Mare', 'Broker', 'Runner']);
  expect(await session(page)).toMatchObject({ httpOnly: true, sameSite: 'Lax' });
  await expect(page.getByText('Omniscient')).toHaveCount(0);
  // Going back to enlist while signed in leads to the dossier.
  await page.goto('/enlist/');
  await expect(page).toHaveURL(/\/dossier\/$/);
});

test('a nickname in the server is shown instead of the Discord name', async ({ page }) => {
  await signIn(page, 'nicknamed');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Vex_Marrow');
  await expect(page.getByRole('heading', { level: 2 })).toHaveText(['Seeker']);
});

test('the Architekt gets a title and tagline', async ({ page }) => {
  await signIn(page, 'owner');
  await expect(page.getByRole('heading', { level: 2 })).toHaveText(['The Architekt']);
  await expect(page.getByText('Omniscient', { exact: true })).toBeVisible();
});

test('someone outside the server is a seeker, and can sign out', async ({ page }) => {
  await signIn(page, 'stranger');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('nobody');
  await expect(page.getByRole('heading', { level: 2 })).toHaveText(['Seeker']);
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page).toHaveURL(/\/enlist\/$/);
  expect(await session(page)).toBeUndefined();
  await page.goto('/dossier/');
  await expect(page).toHaveURL(/\/enlist\/$/);
});

test('a name that cannot be seen is replaced by the user name', async ({ page }) => {
  await signIn(page, 'unseen');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('faint');
});

test('turning back at Discord and a failed exchange are explained', async ({ page }) => {
  await signIn(page, 'cancel');
  await expect(page.getByRole('alert')).toContainText('You turned back');
  await signIn(page, 'broken');
  await expect(page.getByRole('alert')).toContainText('did not answer properly');
  expect(await session(page)).toBeUndefined();
});

test('an answer that this browser did not ask for is refused', async ({ page, browser }) => {
  const other = await browser.newContext();
  const attacker = await other.newPage();
  await attacker.goto('http://localhost:4321/auth/discord');
  const link = await attacker.getByRole('link', { name: 'member' }).evaluate((a: HTMLAnchorElement) => a.href);
  await other.close();

  await page.goto(link);
  await expect(page.getByRole('alert')).toContainText('did not start here');
  await page.goto('/auth/discord');
  await page.goto(link);
  await expect(page.getByRole('alert')).toContainText('did not start here');
  expect(await session(page)).toBeUndefined();
});

test('an altered or unsigned session is ignored', async ({ page }) => {
  await signIn(page, 'stranger');
  await expect(page).toHaveURL(/\/dossier\/$/);
  const cookie = (await session(page))!;
  const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const [head, body, signature] = cookie.value.split('.') as [string, string, string];
  const claims = { ...JSON.parse(Buffer.from(body, 'base64url').toString()), roles: ['ambassador'] };
  for (const value of [`${head}.${encode(claims)}.${signature}`, `${encode({ alg: 'none' })}.${encode(claims)}.`]) {
    await page.context().addCookies([{ ...cookie, value }]);
    await page.goto('/dossier/');
    await expect(page).toHaveURL(/\/enlist\/$/);
  }
});

test('another site cannot sign a visitor out', async ({ request }) => {
  const response = await request.post('/auth/leave', {
    headers: { origin: 'https://example.com', 'sec-fetch-site': 'cross-site', 'content-type': 'application/x-www-form-urlencoded' },
    maxRedirects: 0,
  });
  expect(response.status()).toBe(403);
});

test('visitor pages are not cached or framed, and carry a content policy', async ({ request }) => {
  const response = await request.get('/enlist/');
  expect(response.headers()).toMatchObject({ 'cache-control': 'private, no-store', 'x-frame-options': 'DENY' });
  const policy = response.headers()['content-security-policy'] ?? (await response.text());
  expect(policy).toContain("default-src 'self'");
});

test('sign-in stays closed until it is set up', async ({ page }) => {
  await page.goto(`${CLOSED}/auth/discord`);
  await expect(page).toHaveURL(`${CLOSED}/enlist/`);
  await expect(page.getByText('The rolls are closed')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Sign in with Discord' })).toHaveCount(0);
});

test('the terminal leads to the enlist page, which fits the screen', async ({ page }) => {
  const problems: string[] = [];
  page.on('console', (m) => m.type() === 'error' && problems.push(m.text()));
  await page.goto('/#main');
  await page.locator('#command').fill('enlist');
  await page.locator('#command').press('Enter');
  await expect(page).toHaveURL(/\/enlist\/$/);
  await page.setViewportSize({ width: 360, height: 700 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  expect(problems).toEqual([]);
});

test('the roles on a dossier stay readable on a narrow screen', async ({ page }) => {
  for (const width of [768, 1024]) {
    await page.setViewportSize({ width, height: 900 });
    await page.context().clearCookies();
    await signIn(page, 'member');
    const text = await page.locator('.held li > div').first().boundingBox();
    expect(text!.width).toBeGreaterThan(300);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
  }
});

test('sign-in leads back to the page that asked for it', async ({ page }) => {
  await page.goto('/board/new/');
  await expect(page).toHaveURL(/\/enlist\/\?next=%2Fboard%2Fnew%2F$/);
  await page.getByRole('link', { name: 'Sign in with Discord' }).click();
  await page.getByRole('link', { name: 'member' }).click();
  await expect(page).toHaveURL('http://localhost:4321/board/new/');
  // A signed-in member who follows the same link goes straight there.
  await page.goto('/enlist/?next=%2Fclaims%2F');
  await expect(page).toHaveURL('http://localhost:4321/claims/');
});

test('sign-in cannot be made to lead anywhere else', async ({ page }) => {
  for (const next of ['https://example.com/', '//example.com/', '/\\example.com', '/board/../auth/leave', '/knox/']) {
    await page.context().clearCookies();
    await page.goto(`/enlist/?next=${encodeURIComponent(next)}`);
    const link = page.getByRole('link', { name: 'Sign in with Discord' });
    await expect(link).toHaveAttribute('href', '/auth/discord');
    // Asking the sign-in address directly gets no further.
    await page.goto(`/auth/discord?next=${encodeURIComponent(next)}`);
    await page.getByRole('link', { name: 'member' }).click();
    await expect(page).toHaveURL('http://localhost:4321/dossier/');
  }
});
