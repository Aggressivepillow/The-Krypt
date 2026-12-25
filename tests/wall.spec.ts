/** Close answers, the second hint and the wall of keyholders. */
import { expect, test, type Page } from '@playwright/test';
import { SignJWT } from 'jose';

const say = async (page: Page, word: string) => {
  await page.getByLabel('What is the word?').fill(word);
  await page.getByRole('button', { name: 'Say it' }).click();
};

test('a close answer gets its own words and opens nothing', async ({ page }) => {
  await page.goto('/knox/');
  await say(page, 'Sample, almost!');
  await expect(page.getByRole('alert')).toHaveText('Sample close.');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('First sample');
  await page.goto('/knox/?wrong');
  expect(await page.content()).not.toContain('Sample close.');
});

test('close answers can be added apart from the trail, for its season only', async ({ page }) => {
  await page.goto('/knox/');
  await say(page, 'uno');
  await say(page, 'twoish');
  await expect(page.getByRole('alert')).toHaveText('Added close.');
  // The same words are set for another season, so the next one does not use them.
  await page.goto('http://localhost:4326/knox/');
  await say(page, 'uno');
  await say(page, 'twoish');
  await expect(page.getByRole('alert')).toContainText('not the word');
});

test('the second hint waits half an hour', async ({ page }) => {
  await page.goto('/knox/');
  expect(await page.content()).not.toContain('Sample second hint.');
  await expect(page.getByText('after half an hour')).toBeVisible();
  // The same place, reached an hour ago, signed as the site signs it.
  const cookie = (await page.context().cookies()).find((c) => c.name === 'krypt-trail')!;
  const value = await new SignJWT({ opened: 0, season: 'sample', side: 0, since: Math.floor(Date.now() / 1000) - 3600 })
    .setProtectedHeader({ alg: 'HS256' }).setIssuer('the-krypt-trail').setExpirationTime('1h')
    .sign(new TextEncoder().encode('only-for-tests-only-for-tests-only-for-tests'));
  await page.context().addCookies([{ ...cookie, value }]);
  await page.reload();
  await page.getByText('Ask the crew again').click();
  await expect(page.getByText('Sample second hint.')).toBeVisible();
});

test('only a member who finished can put their name on the wall, and take it off again', async ({ page }, { project }) => {
  // The two sizes share one database, so each signs in as someone else.
  const who = project.name === 'phone' ? 'nicknamed' : 'member';
  const name = project.name === 'phone' ? 'Vex_Marrow' : 'Vex <b>Marrow</b>';
  await page.goto('/wall/');
  await expect(page).toHaveURL(/\/enlist\/\?next=\/wall\/$/);
  await page.getByRole('link', { name: 'Sign in with Discord' }).click();
  await page.getByRole('link', { name: who, exact: true }).click();
  await expect(page).toHaveURL(/\/wall\/$/);
  const mine = page.locator('.keyholders li', { hasText: name });
  await expect(page.getByRole('button', { name: 'Add my name' })).toHaveCount(0);

  await page.goto('/knox/');
  for (const word of ['uno', 'two', 'three']) await say(page, word);
  await page.getByRole('link', { name: 'Put your name on the wall of keyholders' }).click();
  await expect(mine).toHaveCount(0);
  await page.getByRole('button', { name: 'Add my name' }).click();
  await expect(mine).toHaveCount(1);
  await expect(page.getByRole('button', { name: 'Add my name' })).toHaveCount(0);
  await mine.getByRole('button', { name: /Take my name off/ }).click();
  await expect(mine).toHaveCount(0);
});
