import { expect, test, type Page } from '@playwright/test';

const enter = async (page: Page) => {
  await page.goto('/');
  await page.locator('#threshold').click({ position: { x: 40, y: 40 } });
  await expect(page.locator('#threshold')).toBeHidden({ timeout: 8000 });
};
const run = async (page: Page, command: string) => {
  await page.locator('#command').fill(command);
  await page.locator('#command').press('Enter');
};
const last = (page: Page) => page.locator('#output > div').last();

test('a click anywhere on the black page opens the doors', async ({ page }) => {
  const problems: string[] = [];
  page.on('pageerror', (e) => problems.push(e.message));
  page.on('console', (m) => m.type() === 'error' && problems.push(m.text()));
  await page.goto('/');
  await expect(page.locator('#inside')).toHaveJSProperty('inert', true);
  await page.locator('#threshold').click({ position: { x: 40, y: 40 } });
  await expect(page.locator('#threshold')).toBeHidden({ timeout: 8000 });
  await expect(page.locator('#inside')).toHaveJSProperty('inert', false);
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
  expect(problems).toEqual([]);
});

test('the keyboard opens the doors', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#inside')).toHaveJSProperty('inert', true);
  // Nothing but the title is on the page at first.
  await expect(page.locator('#enter span')).toHaveCSS('opacity', '0');
  await page.keyboard.press('Enter');
  await expect(page.locator('#threshold')).toBeHidden({ timeout: 8000 });
});

test('the word Enter appears once the smoke has gone', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#threshold')).toHaveClass(/waiting/, { timeout: 15000 });
});

test('a section link skips the entrance', async ({ page }) => {
  await page.goto('/#roles');
  await expect(page.locator('#threshold')).toBeHidden();
});

test('a reload in the same visit skips the entrance', async ({ page }) => {
  await enter(page);
  await page.reload();
  await expect(page.locator('#threshold')).toBeHidden();
});

test('reduced motion shows a still title and opens quickly', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await expect(page.locator('.still-title')).toBeVisible();
  await page.locator('#enter').click();
  await expect(page.locator('#threshold')).toBeHidden({ timeout: 1500 });
});

test('the site is readable without JavaScript', async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto('/');
  await expect(page.locator('#threshold')).toBeHidden();
  await expect(page.getByRole('heading', { name: 'Broker' })).toBeVisible();
  await context.close();
});

test('a click still opens the page when the script does not load', async ({ page }) => {
  await page.route('**/*.js', (route) => route.abort());
  await page.goto('/');
  await page.locator('#threshold').click({ position: { x: 40, y: 40 } });
  await expect(page.locator('#threshold')).toBeHidden();
  await expect(page.getByRole('heading', { level: 1 })).toBeInViewport();
});

test('terminal answers, recalls and rejects commands', async ({ page }) => {
  await enter(page);
  await run(page, 'Runners');
  await expect(last(page)).toContainText('Carries koffers');
  await run(page, 'knox');
  await expect(last(page)).toContainText('You read the light');
  // Names every JavaScript object has must not be treated as commands.
  for (const word of ['constructor', '__proto__', 'nonsense']) {
    await run(page, word);
    await expect(last(page)).toContainText('Try help');
  }
  await page.locator('#command').press('ArrowUp');
  await expect(page.locator('#command')).toHaveValue('nonsense');
  await page.locator('[data-run=koffers]').click();
  await expect(last(page)).toContainText('Dead drops');
  await run(page, 'clear');
  await expect(page.locator('#output > div')).toHaveCount(0);
});

test('typed markup is shown as text', async ({ page }) => {
  await enter(page);
  await run(page, '<img src=x onerror=alert(1)>');
  await expect(last(page)).toContainText('<img src=x');
  await expect(page.locator('#output img')).toHaveCount(0);
});

test('a second click skips the airlock, a double click does not', async ({ page }) => {
  await page.goto('/');
  const threshold = page.locator('#threshold');
  await threshold.dblclick({ position: { x: 40, y: 40 } });
  await expect(threshold).toHaveClass(/opening/);
  await page.waitForTimeout(700);
  await expect(threshold).toBeVisible();
  await threshold.click({ position: { x: 40, y: 40 } });
  await expect(threshold).toBeHidden({ timeout: 500 });
});

test('the airlock pictures load only for the entrance', async ({ page }) => {
  const doors: string[] = [];
  page.on('request', (request) => { if (request.url().includes('/door-')) doors.push(request.url()); });
  await page.goto('/#koffers');
  await page.waitForLoadState('networkidle');
  expect(doors).toEqual([]);
  await run(page, 'seal');
  await expect.poll(() => page.locator('.door img').evaluateAll((all) => all.every((img) => (img as HTMLImageElement).naturalWidth > 0))).toBe(true);
  expect(new Set(doors).size).toBe(3);
});

test('the menu fits every phone and leads to the board and the ranks', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('/ranks/');
  const menu = page.getByRole('navigation', { name: 'Menu' });
  expect(await menu.evaluate((nav) => nav.scrollWidth - nav.clientWidth)).toBeLessThanOrEqual(0);
  await expect(menu.getByRole('link', { name: 'Ranks' })).toHaveAttribute('aria-current', 'page');
  await menu.getByRole('link', { name: 'Board' }).click();
  await expect(page).toHaveURL(/\/enlist\/\?next=%2Fboard%2F$/); // Not signed in.
});

test('seal closes the doors again', async ({ page }) => {
  // Arriving by a section link must not stop the doors from closing.
  await page.goto('/#roles');
  await run(page, 'seal');
  await expect(page.locator('#threshold')).toBeVisible();
  await page.locator('#threshold').click({ position: { x: 40, y: 40 } });
  await expect(page.locator('#threshold')).toBeHidden({ timeout: 8000 });
});

for (const width of [360, 768, 1280]) {
  test(`nothing overflows sideways at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.goto('/#main');
    const over = await page.evaluate(() =>
      [...document.querySelectorAll('#inside *')]
        .filter((e) => !e.closest('svg') && e.getBoundingClientRect().right > innerWidth + 1)
        .map((e) => e.outerHTML.slice(0, 80)));
    expect(over).toEqual([]);
  });
}

test('the fansite notice is on the page', async ({ page }) => {
  await page.goto('/#main');
  await expect(page.locator('footer')).toContainText('unofficial Star Citizen fansite');
  await expect(page.locator('footer').getByRole('link', { name: 'Official Star Citizen site' })).toHaveAttribute('href', 'https://robertsspaceindustries.com/');
});

test('every picture loads, and a shared link has a preview', async ({ page, request }) => {
  await page.goto('/#main');
  for (const picture of await page.locator('main img').all()) {
    await picture.scrollIntoViewIfNeeded();
    await expect.poll(() => picture.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
  }
  const preview = new URL((await page.locator('meta[property="og:image"]').getAttribute('content'))!);
  expect(preview.protocol).toBe('https:');
  expect((await request.get(preview.pathname)).headers()['content-type']).toBe('image/jpeg');
});

test('a page names its own address, and its two main typefaces are asked for early', async ({ page }) => {
  const fetched: string[] = [];
  page.on('request', (request) => { if (request.resourceType() === 'font') fetched.push(new URL(request.url()).pathname); });
  await page.goto('/ranks/');
  const address = 'https://enter-the-krypt.vercel.app/ranks/';
  await expect(page.locator('link[rel=canonical]')).toHaveAttribute('href', address);
  await expect(page.locator('meta[property="og:url"]')).toHaveAttribute('content', address);
  await page.evaluate(() => document.fonts.ready);
  const early = await page.locator('link[rel=preload][as=font]').evaluateAll((links) => links.map((l) => l.getAttribute('href')!));
  expect(early).toHaveLength(2);
  // Each is downloaded once: a preload the stylesheet does not match would be a second copy.
  for (const font of early) expect(fetched.filter((path) => path === font)).toHaveLength(1);
  await page.goto('/no-such-page');
  await expect(page.locator('link[rel=canonical]')).toHaveCount(0);
});

test('the terminal keeps its quick commands on one line on an upright tablet', async ({ page }) => {
  await page.setViewportSize({ width: 768, height: 1024 });
  await page.goto('/#main');
  const tops = await page.locator('.quick button').evaluateAll((all) => all.map((b) => Math.round(b.getBoundingClientRect().top)));
  expect(new Set(tops).size).toBe(1);
});

test('the command buttons show on the first screen of a tall phone', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/#main');
  await expect(page.locator('.quick button').first()).toBeInViewport({ ratio: 1 });
});

test('the picture over a room leaves the first words on a phone screen', async ({ page }) => {
  // An upright phone with the browser's own bars showing.
  await page.setViewportSize({ width: 390, height: 664 });
  for (const path of ['/enlist/', '/knox/']) {
    await page.goto(path);
    await expect(page.locator('.room p').first()).toBeInViewport({ ratio: 1 });
  }
});
