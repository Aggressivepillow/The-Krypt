import { expect, test, type Browser, type Page } from '@playwright/test';
import { SignJWT } from 'jose';
import pg from 'pg';

const SITE = 'http://localhost:4321';
let count = 0;

async function member(browser: Browser, name: string, roles: string[]): Promise<Page> {
  const value = await new SignJWT({ name, roles })
    .setProtectedHeader({ alg: 'HS256' }).setIssuer('the-krypt').setSubject(`8${process.pid}${Date.now()}${++count}`).setExpirationTime('1h')
    .sign(new TextEncoder().encode('only-for-tests-only-for-tests-only-for-tests'));
  const context = await browser.newContext();
  await context.addCookies([{ name: 'krypt', value, url: SITE, httpOnly: true, sameSite: 'Lax' }]);
  return context.newPage();
}
/** Tests run at once in one database, so every claim needs a name of its own. */
const unique = (text: string) => `${text} ${process.pid}${Date.now()}${++count}`;
const claim = async (page: Page, label: string, subject: string, button: string) => {
  await page.goto('/claims/');
  await page.getByLabel(label).fill(subject);
  await page.getByRole('button', { name: button }).click();
};
const recruit = (page: Page, subject: string) => claim(page, 'Who did you recruit?', subject, 'Claim the recruit');
const judge = async (page: Page, word: string, subject: string) => {
  await page.goto('/claims/');
  if (word === 'Strike it') {
    await page.locator('summary', { hasText: word }).and(page.getByLabel(`${word}: ${subject}`, { exact: true })).click();
    word = 'Yes, strike it';
  }
  await page.getByRole('button', { name: `${word}: ${subject}`, exact: true }).click();
};
const send = async (page: Page, form: Record<string, string>, origin = SITE) =>
  (await page.request.post('/claims/', { form, headers: { origin }, maxRedirects: 0 })).status();
const jobs = async (page: Page) => { await page.goto('/dossier/'); return page.locator('.title').innerText(); };

test('a claim counts once the Architekt confirms it, and no longer once it is struck', async ({ browser }) => {
  const ambassador = await member(browser, 'Amb <b>Sable</b>', ['ambassador']);
  const squad = await member(browser, 'Sundown', ['hit-squad']);
  const architekt = await member(browser, 'Archi', ['architekt']);
  const name = unique('Rook');
  const callout = unique('Stolen koffer');

  await recruit(ambassador, `@${name}`);
  await expect(ambassador.locator('.claims li')).toContainText([name]);
  await expect(ambassador.locator('.claims li')).toContainText(['Waiting for the Architekt']);
  expect(await jobs(ambassador)).toContain('0 jobs finished');
  await claim(squad, 'Which callout was settled?', callout, 'Claim the callout');

  await architekt.goto('/dossier/');
  await architekt.getByRole('link', { name: /waiting for your word/ }).click();
  await expect(architekt.locator('.claims li', { hasText: name })).toContainText('Amb <b>Sable</b>');
  await judge(architekt, 'Confirm', name);
  await judge(architekt, 'Confirm', callout);
  expect(await jobs(ambassador)).toContain('1 job finished');
  expect(await jobs(squad)).toContain('1 job finished');
  await expect(squad.getByRole('heading', { name: 'The Hit Squad' })).toBeVisible();

  await judge(architekt, 'Strike it', name);
  expect(await jobs(ambassador)).toContain('0 jobs finished');
});

test('a recruit counts once, whoever claims them and however it is written', async ({ browser }) => {
  const first = await member(browser, 'First', ['ambassador']);
  const second = await member(browser, 'Second', ['ambassador']);
  const architekt = await member(browser, 'Archi', ['architekt']);
  const name = unique('Wren');
  await recruit(first, name);
  await recruit(second, ` ${name.toUpperCase()} `);
  await judge(architekt, 'Confirm', name);
  await judge(architekt, 'Confirm', name.toUpperCase());
  await expect(architekt.getByRole('alert')).toContainText('already counted');
  await judge(architekt, 'Refuse', name.toUpperCase());
  expect(await jobs(first)).toContain('1 job finished');
  expect(await jobs(second)).toContain('0 jobs finished');
});

test('nobody can confirm, strike or claim beyond their role', async ({ browser }) => {
  const ambassador = await member(browser, 'Amb', ['ambassador']);
  const runner = await member(browser, 'Ru', ['runner', 'broker', 'harvester']);
  const architekt = await member(browser, 'Archi', ['architekt', 'ambassador']);
  const name = unique('Finch');
  await recruit(ambassador, name);
  await architekt.goto('/claims/');
  const id = await architekt.locator('.claims li', { hasText: name }).locator('[name=id]').inputValue();

  for (const word of ['confirm', 'refuse', 'strike']) {
    expect(await send(ambassador, { do: word, id })).toBe(409);
    expect(await send(runner, { do: word, id })).toBe(403);
  }
  // An ambassador has no callouts, a runner claims nothing, and the Architekt cannot claim either.
  expect(await send(ambassador, { do: 'callout', subject: 'x' })).toBe(409);
  expect(await send(runner, { do: 'recruit', subject: 'x' })).toBe(403);
  expect(await send(architekt, { do: 'recruit', subject: 'x' })).toBe(409);
  // Another site cannot make the Architekt confirm something.
  expect(await send(architekt, { do: 'confirm', id }, 'https://example.com')).toBe(403);
  // Another member's claims are not shown.
  const other = await member(browser, 'Other', ['ambassador']);
  await other.goto('/claims/');
  await expect(other.locator('main')).not.toContainText(name);
  await ambassador.reload();
  await expect(ambassador.locator('.claims li')).toContainText(['Waiting for the Architekt']);
  // A judged claim cannot be judged again.
  expect(await send(architekt, { do: 'refuse', id })).toBe(303);
  expect(await send(architekt, { do: 'confirm', id })).toBe(409);
});

test('claims are checked and limited', async ({ browser }) => {
  const ambassador = await member(browser, 'Amb', ['ambassador']);
  expect(await send(ambassador, { do: 'recruit', subject: ' @ ' })).toBe(400);
  expect(await send(ambassador, { do: 'recruit', subject: 'x'.repeat(101) })).toBe(400);
  // Sent all at once, still no more than five get in. An invisible name is no name.
  expect(await send(ambassador, { do: 'recruit', subject: '\u200b\u3164' })).toBe(400);
  const answers = await Promise.all(Array.from({ length: 9 }, () => send(ambassador, { do: 'recruit', subject: unique('Bulk') })));
  expect(answers.filter((status) => status === 303)).toHaveLength(5);
  await recruit(ambassador, 'Sixth');
  await expect(ambassador.getByRole('alert')).toContainText('five claims waiting');
  await expect(ambassador.getByLabel('Who did you recruit?')).toHaveValue('Sixth');
});

test('the claims table is closed to other database users', async ({ browser }) => {
  await recruit(await member(browser, 'Amb', ['ambassador']), unique('Hidden'));
  const database = new pg.Client(process.env.TEST_DATABASE_URL || 'postgres://postgres@localhost:4331/postgres');
  await database.connect();
  try {
    const role = `claims_${process.pid}_${Date.now()}`;
    await database.query(`BEGIN; CREATE ROLE ${role}; GRANT SELECT ON claims TO ${role}; SET LOCAL ROLE ${role}`);
    expect((await database.query('SELECT id FROM claims')).rows).toEqual([]);
  } finally {
    await database.query('ROLLBACK');
    await database.end();
  }
});

test('claims need a session and a database, and fit a narrow screen', async ({ page, browser }) => {
  await page.goto('/claims/');
  await expect(page).toHaveURL(`${SITE}/enlist/?next=%2Fclaims%2F`);
  const both = await member(browser, 'Both', ['ambassador', 'hit-squad']);
  await both.goto('http://localhost:4323/claims/');
  await expect(both).toHaveURL(/\/dossier\/$/);
  expect((await both.goto('http://localhost:4324/claims/'))!.status()).toBe(503);
  await both.setViewportSize({ width: 360, height: 700 });
  await recruit(both, unique('W'.repeat(70)));
  expect(await both.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
});
