import { expect, test, type Page } from '@playwright/test';

const run = async (page: Page, command: string) => {
  await page.locator('#command').fill(command);
  await page.locator('#command').press('Enter');
};
const last = (page: Page) => page.locator('#output > div').last();

test('the spare koffer can be cracked by reasoning alone', async ({ page }) => {
  await page.goto('/#main');
  await run(page, 'ls');
  await expect(last(page)).toContainText('spare.koffer');
  await run(page, 'cat spare.koffer');
  await expect(last(page)).toContainText('Type crack');

  let codes: string[] = [];
  for (let n = 0; n < 10000; n++) {
    const code = String(n).padStart(4, '0');
    if (new Set(code).size === 4) codes.push(code);
  }
  const score = (guess: string, lock: string) => {
    const placed = [...guess].filter((d, i) => d === lock[i]).length;
    return `${placed}/${[...guess].filter((d) => lock.includes(d)).length - placed}`;
  };
  await run(page, 'crack');
  await run(page, '1123');
  await expect(last(page)).toContainText('did not count');
  let tries = 0;
  for (; tries < 8; tries++) {
    await run(page, codes[0]!);
    const answer = (await last(page).textContent())!;
    if (answer.includes('Click.')) break;
    const [, placed, misplaced] = answer.match(/(\d) right and in place, (\d) right but/)!;
    codes = codes.filter((code) => score(codes[0]!, code) === `${placed}/${misplaced}`);
    expect(answer).toContain(`Tries left: ${7 - tries}`);
  }
  // Taking the first code that still fits can need nine tries, so losing is allowed, with the lock shown.
  await expect(last(page)).toContainText(tries < 8 ? 'smaller koffer' : 'changed its mind');
  // The lock is gone, so digits are ordinary words again.
  await run(page, '1234');
  await expect(last(page)).toContainText('Try help');
});

test('a lock can be put back, and other commands work meanwhile', async ({ page }) => {
  await page.goto('/#main');
  await run(page, 'crack');
  await run(page, 'tome');
  await expect(last(page)).toContainText('Confidentiality');
  await run(page, 'abort');
  await expect(last(page)).toContainText('put it back');
  await run(page, 'abort');
  await expect(last(page)).toContainText('Try help');
});

test('scanning and hailing do not repeat until everything was said', async ({ page }) => {
  await page.goto('/#main');
  for (const [word, count] of [['scan', 4], ['hail', 6]] as const) {
    const heard = new Set<string | null>();
    for (let i = 0; i < count; i++) {
      await run(page, word);
      heard.add(await last(page).textContent());
    }
    expect(heard.size).toBe(count);
  }
});

for (const motion of ['no-preference', 'reduce'] as const) {
  test(`a jump ends at another section, motion ${motion}`, async ({ page }) => {
    const problems: string[] = [];
    page.on('pageerror', (e) => problems.push(e.message));
    page.on('console', (m) => m.type() === 'error' && problems.push(m.text()));
    await page.emulateMedia({ reducedMotion: motion });
    await page.goto('/#main');
    await run(page, 'jump');
    await expect(page.locator('.jump')).toHaveCount(motion === 'reduce' ? 0 : 1);
    await expect(last(page)).toContainText('Close enough');
    await expect(page.locator('.jump')).toHaveCount(0);
    expect(await page.evaluate(() => scrollY)).toBeGreaterThan(100);
    expect(problems).toEqual([]);
  });
}

test('the lights go out and come back, and the page still works', async ({ page }) => {
  await page.goto('/#main');
  await run(page, 'blackout');
  await expect(page.locator('.blackout')).toBeVisible();
  await page.locator('[data-run=koffers]').click();
  await expect(last(page)).toContainText('Dead drops');
  await page.keyboard.press('Escape');
  await expect(page.locator('.blackout')).toHaveCount(0);
  await run(page, 'blackout');
  await run(page, 'power');
  await expect(page.locator('.blackout')).toHaveCount(0);
});
