import { expect, test, type Browser, type Page } from '@playwright/test';
import { SignJWT } from 'jose';
import pg from 'pg';
import { ladders, lore, voidwalker } from '../src/data/krypt';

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

const ladder = (role: string) => ladders.find(({ id }) => id === role)!.ranks;

test('every ladder climbs, and every rank has its own name', () => {
  for (const { ranks } of ladders) {
    const needs = ranks.map((rank) => rank.jobs!);
    expect(needs[0]).toBe(0);
    expect(needs).toEqual([...new Set(needs)].sort((a, b) => a - b));
  }
  const all = [...ladders.flatMap(({ ranks }) => ranks), voidwalker];
  expect(new Set(all.map((rank) => rank.id)).size).toBe(all.length);
});

test('finished jobs raise the rank of the role they were done in, and nothing else does', async ({ browser }) => {
  const { id, page } = await member(browser, ['harvester', 'runner']);
  const [harvester, runner] = [ladder('harvester'), ladder('runner')];
  const own = (role: string) => page.locator('.title', { has: page.locator('.of', { hasText: role }) });
  await page.goto('/dossier/');
  await expect(own('Harvester').getByRole('heading')).toHaveText(harvester[0]!.name);
  await expect(own('Runner').getByRole('heading')).toHaveText(runner[0]!.name);
  await expect(own('Runner')).toContainText(`0 jobs finished. ${runner[1]!.jobs} more to ${runner[1]!.name}.`);
  await expect(own('Runner').locator('blockquote')).toContainText(runner[0]!.lore.quote);

  // Jobs that are under way or were called off do not count. One done in two parts counts for both.
  await addJobs(id, 'delivered', ['runner_id'], 5);
  await addJobs(id, 'called-off', ['harvester_id'], 5);
  await addJobs(id, 'closed', ['harvester_id', 'runner_id'], 1);
  await page.reload();
  await expect(own('Harvester')).toContainText('1 job finished.');
  await expect(own('Runner')).toContainText('1 job finished.');

  // A job that one member did alone does not count at all.
  await addJobs(id, 'closed', parts, 5);
  await page.reload();
  await expect(own('Runner')).toContainText('1 job finished.');

  await addJobs(id, 'closed', ['runner_id'], runner[1]!.jobs! - 1);
  await page.reload();
  await expect(own('Runner').getByRole('heading')).toHaveText(runner[1]!.name);
  await expect(own('Harvester').getByRole('heading')).toHaveText(harvester[0]!.name);

  await addJobs(id, 'closed', ['runner_id'], 500);
  await page.reload();
  await expect(own('Runner').getByRole('heading')).toHaveText(runner.at(-1)!.name);
  await expect(own('Runner')).not.toContainText('more to');
});

test('a seeker has no rank, and the last one is given by hand', async ({ browser }) => {
  const seeker = await member(browser, []);
  await seeker.page.goto('/dossier/');
  await expect(title(seeker.page)).toHaveCount(0);
  const named = await member(browser, ['runner', 'voidwalker']);
  await named.page.goto('/dossier/');
  await expect(title(named.page).getByRole('heading')).toHaveText('Voidwalker');
  await expect(title(named.page)).not.toContainText('finished');
  // Someone this high is not told to wait for a role.
  const walker = await member(browser, ['voidwalker']);
  await walker.page.goto('/dossier/');
  await expect(walker.page.locator('main')).not.toContainText('An ambassador can give you');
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
  await expect(page.locator('.card :is(h2, h3)')).toHaveText(['The Architekt', voidwalker.name, ...ladders.flatMap(({ ranks }) => ranks.map((rank) => rank.name))]);
  await expect(page.locator('.card blockquote')).toHaveCount(31);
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
