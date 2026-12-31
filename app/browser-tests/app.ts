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
  await page.getByText(/^Review ·/).click();
  await button(page, /^Save/).click();
  await expect(tab(page, 'Today')).toBeVisible();
}

/** Phones are asked before the big download; computers aren't. */
export async function agree(page: Page) {
  const yes = button(page, /^Download \(/);
  await expect(yes.or(page.getByText(/Setting up photo|Looking at your meal|closest match/i)).first()).toBeVisible();
  if (await yes.isVisible()) await yes.click();
}
