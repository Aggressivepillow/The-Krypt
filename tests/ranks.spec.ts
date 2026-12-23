import { expect, test, type Browser, type Page } from '@playwright/test';
import { SignJWT } from 'jose';
import pg from 'pg';
import { lore, ranks } from '../src/data/krypt';

const SITE = 'http://localhost:4321';
let count = 0;

async function member(browser: Browser, roles: string[]): Promise<{ id: string; page: Page }> {
  const id = `7${process.pid}${Date.now()}${++count}`;
  const value = await new SignJWT({ name: 'Vex', roles })
    .setProtectedHeader({ alg: 'HS256' }).setIssuer('the-krypt').setSubject(id).setExpirationTime('1h')
    .sign(new TextEncoder().encode('only-for-tests-only-for-tests-only-for-tests'));
  const context = await browser.newContext();
  await context.addCookies([{ name: 'krypt', value, url: SITE, httpOnly: true, sameSite: 'Lax' }]);
  return { id, page: await context.newPage() };
}

const parts = ['broker_id', 'harvester_id', 'runner_id'];
/**
 * Writes jobs straight to the test database. The site must have made its table already.
 * Someone else did the parts that are not named.
 */
async function addJobs(id: string, status: string, columns: string[], amount: number) {
  const database = new pg.Client(process.env.TEST_DATABASE_URL || 'postgres://postgres@localhost:4331/postgres');
  await database.connect();
  try {
    await database.query(
      `INSERT INTO requests (status, koffer, title, details, destination, seeker_id, seeker_name, ${parts.join(', ')})
       SELECT $1, 'goods', 'Rank test', '', '', 'nobody', 'Nobody', ${parts.map((part) => (columns.includes(part) ? '$2::text' : "'colleague'")).join(', ')} FROM generate_series(1, $3::int)`,
      [status, id, amount],
    );
  } finally {
    await database.end();
  }
}
const title = (page: Page) => page.locator('.title');

test('the ladder climbs', () => {
  const needs = ranks.flatMap((rank) => rank.jobs ?? []);
  expect(needs[0]).toBe(0);
  expect(needs).toEqual([...new Set(needs)].sort((a, b) => a - b));
  expect(new Set(ranks.map((rank) => rank.id)).size).toBe(ranks.length);
});

test('finished jobs raise a rank, and nothing else does', async ({ browser }) => {
  const { id, page } = await member(browser, ['harvester', 'runner']);
  const [first, second, third] = ranks as [typeof ranks[0], typeof ranks[0], typeof ranks[0]];
  await page.goto('/dossier/');
  await expect(title(page).getByRole('heading')).toHaveText(first.name);
  await expect(title(page)).toContainText(`0 jobs finished. ${second.jobs} more to ${second.name}.`);

  // Jobs that are under way or were called off do not count. One done in two parts counts once.
  await addJobs(id, 'delivered', ['runner_id'], 5);
  await addJobs(id, 'called-off', ['broker_id'], 5);
  await addJobs(id, 'closed', ['harvester_id', 'runner_id'], 1);
  await page.reload();
  await expect(title(page)).toContainText(`1 job finished. ${second.jobs! - 1} more to ${second.name}.`);

  // A job that one member did alone does not count at all.
  await addJobs(id, 'closed', parts, 5);
  await page.reload();
  await expect(title(page)).toContainText('1 job finished.');

  await addJobs(id, 'closed', ['harvester_id'], second.jobs! - 1);
  await page.reload();
  await expect(title(page).getByRole('heading')).toHaveText(second.name);
  await expect(title(page)).toContainText(`${third.jobs! - second.jobs!} more to ${third.name}.`);

  await addJobs(id, 'closed', ['broker_id'], 500);
  await page.reload();
  await expect(title(page).getByRole('heading')).toHaveText(ranks.findLast((rank) => rank.jobs !== undefined)!.name);
  await expect(title(page)).not.toContainText('more to');
});

test('a seeker has no rank, and the last one is given by hand', async ({ browser }) => {
  const seeker = await member(browser, []);
  await seeker.page.goto('/dossier/');
  await expect(title(seeker.page)).toHaveCount(0);
  const named = await member(browser, ['runner', 'voidwalker']);
  await named.page.goto('/dossier/');
  await expect(title(named.page).getByRole('heading')).toHaveText('Voidwalker');
  await expect(title(named.page)).not.toContainText('finished');
});

test('the dossier still opens without a database', async ({ browser }) => {
  const { page } = await member(browser, ['runner']);
  await page.goto('http://localhost:4323/dossier/');
  await expect(page.getByRole('heading', { name: 'Runner' })).toBeVisible();
  await expect(title(page)).toHaveCount(0);
  await page.goto('http://localhost:4324/dossier/');
  await expect(page.getByRole('heading', { name: 'Runner' })).toBeVisible();
  await expect(page.getByRole('alert')).toContainText('rank is not shown');
});

test('the ranks and the stories can be reached and read', async ({ page }) => {
  await page.goto('/#main');
  await page.getByRole('link', { name: 'See the ranks' }).click();
  await expect(page.locator('.rungs h2')).toHaveText(['The Architekt', ...ranks.map((rank) => rank.name).reverse()]);
  await page.getByRole('link', { name: 'Read the stories' }).click();
  await expect(page.locator('article h2')).toHaveText(lore.stories.map((story) => story.title));
  // The vault is for those who find it.
  await expect(page.locator('main')).not.toContainText(/knox/i);

  await page.goto('/#main');
  await page.locator('#command').fill('ranks');
  await page.locator('#command').press('Enter');
  await expect(page.locator('#output > div').last()).toContainText('Voidwalker');
  await page.locator('#command').fill('lore');
  await page.locator('#command').press('Enter');
  await expect(page).toHaveURL(/\/lore\/$/);
});

for (const path of ['/ranks/', '/lore/']) {
  test(`${path} fits a narrow screen`, async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 700 });
    await page.goto(path);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  });
}
