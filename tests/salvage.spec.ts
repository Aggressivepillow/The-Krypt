import { expect, test, type Page } from '@playwright/test';

const CLOSED = 'http://localhost:4322';

const say = async (page: Page, word: string) => {
  await page.getByLabel('What is the word?').fill(word);
  await page.getByRole('button', { name: 'Log it' }).click();
};

test('the terminal leads to the lost koffers, which can be recovered in any order', async ({ page }) => {
  await page.goto('/#main');
  await page.locator('#command').fill('salvage');
  await page.locator('#command').press('Enter');
  await expect(page).toHaveURL(/\/salvage\/$/);
  await say(page, 'nonsense');
  await expect(page.getByRole('alert')).toContainText('No koffer');
  await say(page, ' BLUE! ');
  await expect(page.getByRole('status')).toHaveText('Second one is back.');
  await expect(page.locator('.count')).toHaveText('1 of 2 recovered.');
  await expect(page.getByText('All sampled')).toHaveCount(0);
  await say(page, 'red-sample');
  await expect(page.locator('.count')).toHaveText('2 of 2 recovered.');
  await expect(page.getByRole('heading', { name: 'All sampled' })).toBeVisible();
  await page.goto('/salvage/?got=1');
  await expect(page.locator('.recovered')).toHaveCount(2);
});

test('a made-up address does not claim a koffer', async ({ page }) => {
  await page.goto('/salvage/?got=1');
  await expect(page.locator('.count')).toHaveText('0 of 2 recovered.');
  await expect(page.getByRole('status')).toHaveCount(0);
});

test('files are served as what they are, and run nothing', async ({ page, request }) => {
  const log = await request.get('/salvage/sample.log');
  expect(log.headers()['content-type']).toContain('text/plain');
  expect(log.headers()['x-sample']).toBe('sample header');
  expect(log.headers()['x-content-type-options']).toBe('nosniff');
  const dialogs: string[] = [];
  page.on('dialog', (dialog) => { dialogs.push(dialog.message()); void dialog.dismiss(); });
  const drawing = await page.goto('/salvage/sample.svg');
  expect(drawing!.headers()['content-security-policy']).toContain('sandbox');
  expect(dialogs).toEqual([]);
  expect((await request.get('/salvage/other.txt')).status()).toBe(404);
  expect((await request.get('/salvage/constructor')).status()).toBe(404);
});

test('the setting may also be plain JSON', async ({ page }) => {
  await page.goto('http://localhost:4325/salvage/');
  await expect(page.locator('.count')).toHaveText('0 of 2 recovered.');
});

test('nothing is lost while the hunt is not set up', async ({ page, request }) => {
  await page.goto(`${CLOSED}/salvage/`);
  await expect(page.getByText('Nothing has been reported lost')).toBeVisible();
  expect((await request.get(`${CLOSED}/salvage/sample.log`)).status()).toBe(404);
});
