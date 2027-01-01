import path from 'node:path';

import { agree, button, expect, test, upload } from './app';

const LOOKING = 'Looking for other foods in the photo…';

test('other foods on the plate can be added with a tap', async ({ page, look }) => {
  await page.goto('');
  await upload(page, 'thanksgiving');
  await expect(page.getByText(LOOKING)).toBeVisible({ timeout: 75_000 });
  await look('plate-looking');
  await expect(page.getByText('Is any of this there too?')).toBeVisible({ timeout: 60_000 });
  const corn = button(page, 'Add Corn on the cob');
  await expect(corn).toBeVisible();
  const before = await button(page, /^Save/).innerText();
  await corn.click();
  await expect(corn).toBeHidden();
  await expect(button(page, 'More Corn on the cob')).toBeVisible();
  expect(await button(page, /^Save/).innerText()).not.toBe(before);
  await button(page, 'More Corn on the cob').scrollIntoViewIfNeeded();
  await look('plate-review');
  await button(page, /^Save/).click();
  await expect(page.getByText(/corn on the cob/i).first()).toBeVisible();
});

test('a photo with no food in it offers the nearest foods, and fills in nothing', async ({ page }) => {
  await page.goto('');
  await button(page, 'Log a meal').first().click();
  const chooser = page.waitForEvent('filechooser');
  await button(page, /^(Upload|Choose) a photo$/).click();
  await (await chooser).setFiles(path.join(__dirname, '../public/icon-512.png'));
  await agree(page);
  await expect(page.getByText(/We couldn’t spot any food/)).toBeVisible({ timeout: 75_000 });
  await expect(button(page, 'Save')).toBeDisabled();
  await button(page, /^Add .+ calories$/).first().click();
  await expect(button(page, /^Save ·/)).toBeEnabled();
});

test('a food chosen while it’s still looking stays chosen', async ({ page }) => {
  await page.goto('');
  await upload(page, 'thanksgiving');
  await expect(page.getByText(LOOKING)).toBeVisible({ timeout: 75_000 });
  const second = page.getByRole('radio').nth(1);
  const name = await second.innerText();
  await second.click();
  await expect(page.getByText(LOOKING)).toBeHidden({ timeout: 60_000 });
  await expect(page.getByRole('radio', { name, exact: true })).toHaveAttribute('aria-checked', 'true');
  await expect(button(page, `More ${name}`)).toBeVisible();
});
