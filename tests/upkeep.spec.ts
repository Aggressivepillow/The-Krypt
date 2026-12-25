/** The health address, the daily ledger copy, "forget me", the privacy page and the app manifest. */
import { expect, test, type Browser, type Page } from '@playwright/test';
import { SignJWT } from 'jose';
import pg from 'pg';

const SITE = 'http://localhost:4321';
const DATABASE_URL = process.env.TEST_DATABASE_URL || 'postgres://postgres@localhost:4331/postgres';
let count = 0;

async function member(browser: Browser, name: string, roles: string[] = []) {
  const id = `${process.pid}${Date.now()}8${++count}`;
  const value = await new SignJWT({ name, roles })
    .setProtectedHeader({ alg: 'HS256' }).setIssuer('the-krypt').setSubject(id).setExpirationTime('1h')
    .sign(new TextEncoder().encode('only-for-tests-only-for-tests-only-for-tests'));
  const context = await browser.newContext();
  await context.addCookies([{ name: 'krypt', value, url: SITE, httpOnly: true, sameSite: 'Lax' }]);
  return { id, name, page: await context.newPage() };
}

async function sql(text: string, values: unknown[] = []) {
  const client = new pg.Client({ connectionString: DATABASE_URL });
  await client.connect();
  try {
    return (await client.query(text, values)).rows;
  } finally {
    await client.end();
  }
}

async function forgetMe(page: Page) {
  await page.goto('/dossier/');
  await page.locator('summary', { hasText: 'Forget me' }).click();
  await page.getByRole('button', { name: 'Yes, forget me' }).click();
}

test('the health address answers', async ({ request }) => {
  const response = await request.get('/health');
  expect(response.status()).toBe(200);
  expect(await response.text()).toBe('ok');
});

test('the daily task needs its secret, and posts the ledger without details or places', async ({ browser, request }) => {
  for (const headers of [undefined, { authorization: 'Bearer wrong' }]) {
    expect((await request.get('/cron/daily', { headers })).status()).toBe(404);
  }
  const seeker = await member(browser, 'Sal');
  await seeker.page.goto('/board/new/');
  const title = `Copied ${Date.now()}`;
  await seeker.page.getByLabel('Dead drops').check();
  await seeker.page.getByLabel('What do you want?').fill(title);
  await seeker.page.getByLabel('What should the harvester know?').fill('Unsent detail');
  await seeker.page.getByLabel('Additional info or requests').fill('Unsent place');
  await seeker.page.getByRole('button', { name: 'Post it' }).click();

  const response = await request.get('/cron/daily', { headers: { authorization: 'Bearer only-for-tests-cron' } });
  expect(await response.json()).toMatchObject({ 'ledger copy': 'done' });
  const posted = await (await request.get('http://localhost:4330/api/webhooks/1/test')).text();
  expect(posted).toContain('krypt-ledger-');
  expect(posted).toContain(title);
  expect(posted).not.toContain('Unsent detail');
  expect(posted).not.toContain('Unsent place');
});

test('a member can take themselves out, once none of their jobs are open', async ({ browser }) => {
  const seeker = await member(browser, `Sam ${Date.now()}`);
  const worker = await member(browser, 'Wen', ['broker', 'runner']);
  const other = await member(browser, 'Ola', ['ambassador']);
  // Makes the tables.
  await worker.page.goto('/board/');
  await other.page.goto('/claims/');
  const [job] = await sql(
    `INSERT INTO requests (status, koffer, title, details, destination, seeker_id, seeker_name, broker_id, broker_name, dropped_by)
     VALUES ('priced', 'drops', 'My own title', '', '', $1, $2, $3, $4, 'Ola, ' || $2) RETURNING id`,
    [seeker.id, seeker.name, worker.id, worker.name],
  );
  await sql(`INSERT INTO claims (kind, subject, member_id, member_name) VALUES ('recruit', $1, $2, 'Sam')`,
    [`Recruit ${seeker.id}`, seeker.id]);
  // Finished long before anybody else, so the mark for coming first is theirs.
  await sql(`INSERT INTO keyholders (season, member_id, member_name, finished_at) VALUES ('sample', $1, $2, '2000-01-01')`,
    [seeker.id, seeker.name]);
  const listed = async () => (await sql('SELECT 1 FROM keyholders WHERE member_id = $1', [seeker.id])).length;
  await seeker.page.goto('/dossier/');
  await expect(seeker.page.getByText('First through the door')).toBeVisible();
  const row = async () => (await sql('SELECT * FROM requests WHERE id = $1', [job!.id]))[0]!;
  const claimed = async () => (await sql('SELECT 1 FROM claims WHERE member_id = $1', [seeker.id])).length;

  await forgetMe(seeker.page);
  await expect(seeker.page.getByRole('alert')).toContainText('not finished');
  expect((await row()).seeker_name).toBe(seeker.name);
  expect(await claimed()).toBe(1);
  expect(await listed()).toBe(1);

  await sql("UPDATE requests SET status = 'closed' WHERE id = $1", [job!.id]);
  await forgetMe(seeker.page);
  await expect(seeker.page).toHaveURL(/problem=forgotten/);
  await expect(seeker.page.getByRole('alert')).toContainText('signed out');
  const left = await row();
  expect(left).toMatchObject({ seeker_name: 'Forgotten member', title: 'Erased', dropped_by: 'Ola', broker_id: worker.id, broker_name: worker.name });
  expect(left.seeker_id).toMatch(/^gone:/);
  expect(await claimed()).toBe(0);
  expect(await listed()).toBe(0);
  await seeker.page.goto('/dossier/');
  await expect(seeker.page).toHaveURL(/\/enlist\/$/);
});

test('the privacy page is linked from every page, and the site can be installed', async ({ page, request }) => {
  await page.goto('/enlist/');
  await page.getByRole('contentinfo').getByRole('link', { name: 'Privacy' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('What we keep');
  const href = await page.locator('link[rel=manifest]').getAttribute('href');
  const manifest = await (await request.get(href!)).json();
  for (const icon of manifest.icons) expect((await request.get(icon.src)).status()).toBe(200);
});
