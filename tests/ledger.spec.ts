/** Stuck jobs, the price guide, and the ledger copy that only the Architekt can take. */
import { expect, test, type Browser, type Page } from '@playwright/test';
import { SignJWT } from 'jose';
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import pg from 'pg';

const SITE = 'http://localhost:4321';
const DATABASE_URL = process.env.TEST_DATABASE_URL || 'postgres://postgres@localhost:4331/postgres';
let count = 0;

async function member(browser: Browser, name: string, roles: string[] = []): Promise<Page> {
  const id = `${process.pid}${Date.now()}9${++count}`;
  const value = await new SignJWT({ name, roles })
    .setProtectedHeader({ alg: 'HS256' }).setIssuer('the-krypt').setSubject(id).setExpirationTime('1h')
    .sign(new TextEncoder().encode('only-for-tests-only-for-tests-only-for-tests'));
  const context = await browser.newContext();
  await context.addCookies([{ name: 'krypt', value, url: SITE, httpOnly: true, sameSite: 'Lax' }]);
  return context.newPage();
}

const press = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).click();
const standing = (page: Page) => page.locator('.ledger > .does');
const idOf = (url: string) => Number(url.match(/(\d+)\/$/)![1]);

async function ask(page: Page, title: string): Promise<string> {
  await page.goto('/board/new/');
  await page.getByLabel('Dead drops').check();
  await page.getByLabel('What do you want?').fill(title);
  await page.getByLabel('What should the harvester know?').fill('Secret detail');
  await page.getByLabel('Additional info or requests').fill('Grim HEX locker');
  await press(page, 'Post it');
  await expect(page).toHaveURL(/\/board\/\d+\/$/);
  return page.url();
}

/** Makes a job look as if nobody had touched it for some days. */
async function age(url: string, days: number) {
  const client = new pg.Client({ connectionString: DATABASE_URL });
  await client.connect();
  await client.query('UPDATE requests SET updated_at = now() - make_interval(days => $2) WHERE id = $1', [idOf(url), days]);
  await client.end();
}

test('a job that is left alone moves on by itself', async ({ browser }) => {
  const seeker = await member(browser, 'Sal');
  const broker = await member(browser, 'Bo', ['broker']);
  const harvester = await member(browser, 'Hal', ['harvester']);
  const runner = await member(browser, 'Ru', ['runner']);
  const url = await ask(seeker, `Stuck ${Date.now()}`);
  await broker.goto(url);
  await broker.getByLabel('Price for the seeker').fill('100');
  await broker.getByLabel('Pay for the harvester').fill('40');
  await broker.getByLabel('Pay for the runner').fill('30');
  await press(broker, 'Send the price');
  await seeker.goto(url);
  await press(seeker, 'Agree to the price');
  const hunt = async () => {
    await harvester.goto(url);
    await press(harvester, 'Take the hunt');
  };
  const carry = async (place: string) => {
    await harvester.getByLabel('Where does it lie?').fill(place);
    await press(harvester, 'I found it');
    await runner.goto(url);
    await press(runner, 'Take the koffer');
  };

  // A quiet hunt is offered again.
  await hunt();
  await age(url, 8);
  await harvester.goto(url);
  await expect(standing(harvester)).toContainText('Agreed');

  // A koffer that never arrives has to be found again, and the broker is told who had it.
  await hunt();
  await carry('Third crate');
  await age(url, 8);
  // The runner is too late to deliver it.
  await press(runner, 'I delivered it');
  await expect(runner.getByRole('alert')).toBeVisible();
  await broker.goto(url);
  await expect(standing(broker)).toContainText('Agreed');
  await expect(broker.locator('dl')).toContainText('Put down before by');
  await expect(broker.locator('main')).not.toContainText('Third crate');

  // A delivered koffer closes without the seeker, and not too soon.
  await hunt();
  await carry('Fourth crate');
  // The new harvester still sees where they themselves left it, although a runner once lost this job.
  await harvester.goto(url);
  await expect(harvester.locator('dl')).toContainText('Fourth crate');
  await press(runner, 'I delivered it');
  await age(url, 2);
  await seeker.goto(url);
  await expect(standing(seeker)).toContainText('Delivered');
  await age(url, 4);
  await seeker.goto(url);
  await expect(standing(seeker)).toHaveText('Done');
  await expect(seeker.locator('main')).not.toContainText('Grim HEX');
});

test('only the Architekt can download the ledger, and it can be put back', async ({ browser }, info) => {
  const seeker = await member(browser, 'Sal');
  const broker = await member(browser, 'Bo', ['broker', 'harvester', 'runner']);
  const boss = await member(browser, 'Ark', ['architekt']);
  const title = `Kept ${Date.now()}`;
  const url = await ask(seeker, title);

  for (const page of [seeker, broker]) {
    expect((await page.request.get('/board/backup.json')).status()).toBe(404);
    await page.goto('/board/');
    await expect(page.getByRole('link', { name: 'Download a copy of the ledger' })).toHaveCount(0);
  }
  const stranger = await browser.newContext();
  expect((await stranger.request.get(`${SITE}/board/backup.json`)).status()).toBe(404);

  await boss.goto('/board/');
  const [download] = await Promise.all([
    boss.waitForEvent('download'),
    boss.getByRole('link', { name: 'Download a copy of the ledger' }).click(),
  ]);
  expect(download.suggestedFilename()).toMatch(/^krypt-ledger-\d{4}-\d\d-\d\d\.json$/);
  const text = readFileSync(await download.path(), 'utf8');
  expect(text).toContain(title);
  for (const hidden of ['Secret detail', 'Grim HEX']) expect(text).not.toContain(hidden);

  // Only this test's job goes back, so that other tests running at once are left alone.
  const file = info.outputPath('ledger.json');
  const requests = (JSON.parse(text).requests as { id: number }[]).filter((row) => row.id === idOf(url));
  writeFileSync(file, JSON.stringify({ requests, claims: [] }));
  await boss.goto(url);
  await boss.locator('summary', { hasText: 'Strike it from the ledger' }).click();
  await boss.locator('details[open]').getByRole('button').click();
  await expect(boss).toHaveURL(/\/board\/$/);
  const env = { ...process.env, DATABASE_URL };
  expect(execFileSync('node', ['scripts/restore.ts', file], { env, encoding: 'utf8' })).toContain('requests: 1 added');
  await boss.goto(url);
  await expect(standing(boss)).toHaveText('Called off');
  await expect(boss.getByRole('heading', { level: 1 })).toHaveText(title);

  // A newer entry under the same number is left alone, and the old one is reported as not restored.
  writeFileSync(file, JSON.stringify({ requests: requests.map((row) => ({ ...row, created_at: '2020-01-01T00:00:00.000Z' })), claims: [] }));
  expect(execFileSync('node', ['scripts/restore.ts', file], { env, encoding: 'utf8' })).toContain('NOT restored');
});

test('a broker sees the price guide beside the form, and the seeker does not', async ({ browser }) => {
  const seeker = await member(browser, 'Sal');
  const broker = await member(browser, 'Bo', ['broker']);
  const url = await ask(seeker, 'Guide');
  await expect(seeker.locator('main')).not.toContainText('Price guide');
  await broker.goto(url);
  await expect(broker.locator('.guide')).toContainText('Dead drops, 20,000 aUEC to 60,000 aUEC');
});
