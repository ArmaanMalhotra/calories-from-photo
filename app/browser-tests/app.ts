import path from 'node:path';

import { expect, test as base, type Page } from '@playwright/test';

/** A page that fails its test if anything goes wrong in the console, and saves named pictures to look at. */
export const test = base.extend<{ look: (name: string) => Promise<void> }>({
  page: async ({ page }, run) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    // Inner addresses are answered by the 404 page, on GitHub Pages too.
    page.on('console', (m) => m.type() === 'error' && !/404/.test(m.text()) && errors.push(m.text()));
    await run(page);
    expect(errors).toEqual([]);
  },
  look: async ({ page }, run, info) => {
    await run(async (name) => {
      await page.waitForTimeout(400); // let fades finish
      await page.screenshot({ path: `browser-tests/pictures/${info.project.name}-${name}.png` });
    });
  },
});
export { expect };

export const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name });
export const tab = (page: Page, name: 'Today' | 'Progress' | 'Settings') => page.getByRole('tab', { name });

export async function describeMeal(page: Page, text: string) {
  await button(page, 'Log a meal').first().click();
  await page.getByText('Search or describe').click();
  await page.getByPlaceholder(/describe your meal/).fill(text);
  await button(page, /^Save ·/).click();
  await expect(tab(page, 'Today')).toBeVisible();
}

/** Logs a photo the way someone logs their own, since the app's examples are never saved. The Thanksgiving plate is only for tests. */
export async function upload(page: Page, file: 'cheeseburger' | 'thanksgiving' | 'pad-thai') {
  await button(page, 'Log a meal').first().click();
  const chooser = page.waitForEvent('filechooser');
  await button(page, /^(Upload|Choose) a photo$/).click();
  await (await chooser).setFiles(path.join(__dirname, file === 'thanksgiving' ? 'photos' : '../public/samples', `${file}.jpg`));
  await agree(page);
}

/** Phones are asked before the big download; computers aren't. */
export async function agree(page: Page) {
  const yes = button(page, /^Download \(/);
  await expect(yes.or(page.getByText(/Setting up photo|Looking at your meal|closest match/i)).first()).toBeVisible();
  if (await yes.isVisible()) await yes.click();
}

/** Saves a photographed meal; when the photo seems to show more, says that was everything. */
export async function savePhoto(page: Page) {
  await button(page, /^Save ·/).click();
  const yes = button(page, /^Yes, save/);
  await expect(yes.or(tab(page, 'Today'))).toBeVisible({ timeout: 60_000 });
  if (await yes.isVisible()) await yes.click();
  await expect(tab(page, 'Today')).toBeVisible();
}
