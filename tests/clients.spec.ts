/** The page for clients, and the date of the next monthly night on the front page. */
import { expect, test } from '@playwright/test';

test('the page for clients is linked from the front page and the footer', async ({ page }) => {
  await page.goto('/enlist/');
  await page.getByRole('contentinfo').getByRole('link', { name: 'What to expect' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('What to expect');
  await page.goto('/#join');
  await page.locator('#join').getByRole('link', { name: 'What to expect' }).click();
  await expect(page).toHaveURL(/\/clients\/$/);
});

test.describe('the next night', () => {
  test.use({ timezoneId: 'America/New_York' });
  for (const [today, shown] of [
    ['2026-12-01T12:00:00Z', 'Next: The first koffer, Saturday, January 16 at 7:00 PM EST.'],
    // Still the same night an hour after it starts.
    ['2027-01-17T01:00:00Z', 'Next: The first koffer, Saturday, January 16 at 7:00 PM EST.'],
    ['2027-01-20T12:00:00Z', 'Next: Saturday, February 13 at 7:00 PM EST.'],
    ['2027-05-01T12:00:00Z', 'Next: Saturday, May 15 at 7:00 PM EDT.'],
    ['2027-12-25T12:00:00Z', 'Next: Saturday, January 15 at 7:00 PM EST.'],
  ] as const) {
    test(`on ${today}`, async ({ page }) => {
      await page.clock.setFixedTime(today);
      await page.goto('/#join');
      await expect(page.locator('#next-night')).toHaveText(shown);
    });
  }
});
