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

test('foods that share a plate start smaller, and "A little" is one tap away', async ({ page, look }) => {
  await page.goto('');
  await upload(page, 'thanksgiving');
  await expect(button(page, 'Add Corn on the cob')).toBeVisible({ timeout: 120_000 });
  const kcal = async () => Number((await button(page, /^Save ·/).innerText()).replace(/\D/g, ''));
  await expect(page.getByText('How much was there? This is a usual amount, not measured.')).toBeVisible();
  const alone = await kcal();
  const beside = page.getByText('How much was there? This is a usual amount beside other foods, not measured.');
  await button(page, 'Add Corn on the cob').click();
  await expect(beside).toHaveCount(2);
  // Taken off again, the food that's left goes back to its usual serving.
  await button(page, /^Corn on the cob,/).click();
  await button(page, 'Remove Corn on the cob').click();
  await expect(beside).toHaveCount(0);
  expect(await kcal()).toBe(alone);
  await button(page, 'Add Corn on the cob').click();
  await expect(beside).toHaveCount(2);
  const both = await kcal();
  await button(page, 'A little').first().click();
  await expect(button(page, 'A little').first()).toHaveAttribute('aria-pressed', 'true');
  await expect(beside).toHaveCount(1);
  expect(await kcal()).toBeLessThan(both);
  await button(page, 'A little').first().scrollIntoViewIfNeeded();
  await look('plate-sizes');
});

test('a plate counted in part asks before saving, and the saved meal still says so', async ({ page, look }) => {
  await page.goto('');
  await upload(page, 'thanksgiving');
  await expect(button(page, 'Add Corn on the cob')).toBeVisible({ timeout: 120_000 });
  await button(page, /^Save ·/).click();
  await expect(page.getByText(/^Only .+ is counted\. Was that everything\?$/)).toBeVisible();
  await look('plate-ask');
  await button(page, 'No, there was more').click();
  await expect(button(page, 'Add Corn on the cob')).toBeInViewport();
  await button(page, /^Save part ·/).click();
  // Today: no range, and the meal says why.
  await expect(page.getByText('There may be more on one plate')).toBeVisible();
  await expect(page.getByText(/^Likely/)).toBeHidden();
  await look('plate-partly-today');
  await button(page, /there may be more on the plate\. Open to edit/).click();
  await expect(page.getByText(/^Only .+ counted$/)).toBeVisible();
  await look('plate-partly-saved');
  await button(page, 'Nothing else').click();
  await expect(page.getByText('Likely')).toBeVisible();
  await button(page, /^Save changes/).click();
  await expect(page.getByText(/Likely \d/)).toBeVisible();
  await expect(page.getByText(/There may be more/)).toBeHidden();
});

test('the plate on the first screen is named right, and its peas are one tap away', async ({ page, look }) => {
  await page.goto('');
  await expect(page.getByText('Log your first meal')).toBeVisible();
  await look('first-screen');
  await button(page, 'Try the fish and chips photo').click();
  await agree(page);
  await expect(page.getByRole('textbox', { name: 'Meal name' })).toHaveValue('Fish and chips', { timeout: 75_000 });
  await button(page, 'Add Peas').click({ timeout: 60_000 });
  await expect(page.getByRole('textbox', { name: 'Meal name' })).toHaveValue(/peas/i);
  await look('example-plate');
});
