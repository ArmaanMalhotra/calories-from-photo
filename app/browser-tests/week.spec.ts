import { readFileSync, statSync } from 'node:fs';

import { button, describeMeal, expect, tab, test } from './app';

/** Width and height from a PNG's header. */
const size = (path: string) => {
  const b = readFileSync(path);
  expect(b.subarray(1, 4).toString()).toBe('PNG');
  return [b.readUInt32BE(16), b.readUInt32BE(20)];
};

test('a week on Progress, and a picture of it to keep', async ({ page, look }) => {
  await page.goto('');
  await describeMeal(page, '2 eggs and toast');
  await tab(page, 'Progress').click();
  await expect(page.getByText(/^Average \d+ kcal on 1 day$/)).toBeVisible();
  await look('week');
  await button(page, 'Previous week').click();
  await expect(page.getByText('Nothing logged that week')).toBeVisible();
  await button(page, 'Next week').click();

  await button(page, 'Share as a picture').click();
  const picture = page.getByRole('img', { name: /^Picture: My week/ });
  await expect(picture).toBeVisible();
  await expect(picture).toHaveAccessibleName(/1 of 7 days logged\. \d+ kcal a day/);
  await look('share-week');
  await page.getByRole('switch', { name: 'Show calories' }).click();
  await expect(picture).toHaveAccessibleName(/1 of 7 days logged\.$/);

  await page.getByRole('radio', { name: 'Day' }).click();
  const day = page.getByRole('img', { name: /^Picture: Today/ });
  await expect(day).toHaveAccessibleName(/1 meal\.$/);
  await page.getByRole('switch', { name: 'Show calories' }).click();
  await expect(day).toHaveAccessibleName(/kcal so far/);
  await look('share-day');

  // Browsers under test have no share sheet, so the picture is downloaded.
  await page.evaluate(() => Object.defineProperty(navigator, 'canShare', { value: undefined }));
  const download = page.waitForEvent('download');
  await button(page, /^(Save|Share) picture$/).click();
  const file = await download;
  expect(file.suggestedFilename()).toMatch(/^today-.+\.png$/);
  const path = await file.path();
  expect(size(path)[0]).toBe(1080);
  expect(statSync(path).size).toBeGreaterThan(20_000);
});

test('someone under 18 is never offered calories in a picture', async ({ page }) => {
  await page.goto('');
  await describeMeal(page, '2 eggs and toast');
  await page.goto('onboarding');
  await page.getByText('Maintain weight').click();
  await page.getByText('Female').click();
  await page.getByPlaceholder('30').fill('16');
  await button(page, 'Next').click();
  await page.getByText('kg / cm').click();
  await page.getByPlaceholder('170').fill('165');
  await page.getByPlaceholder('70', { exact: true }).fill('60');
  await button(page, 'Next').click();
  await page.getByText('Light exercise').click();
  await button(page, 'Use this target').click();
  await expect(page.getByText(/calories left/i)).toBeVisible();
  await page.goto('share');
  await expect(page.getByRole('img', { name: /^Picture: My week.*1 of 7 days logged\.$/ })).toBeVisible();
  await expect(page.getByRole('switch', { name: 'Show calories' })).toBeHidden();
});

test('calories typed on their own never show as 0 g of anything', async ({ page, look }) => {
  await page.goto('');
  await describeMeal(page, 'lunch 650 kcal');
  await expect(button(page, /^Lunch, 650 calories/)).toBeVisible();
  await expect(page.getByText('Protein, carbs and fat not known')).toBeVisible();
  await expect(page.getByText(/\b0 g/)).toHaveCount(0);
  await look('calories-only-today');
  await tab(page, 'Progress').click();
  await expect(page.getByText('Average 650 kcal on 1 day')).toBeVisible();
  await expect(page.getByText('Protein not known').last()).toBeVisible();
  await button(page, 'Share as a picture').click();
  await expect(page.getByRole('img', { name: /^Picture: My week/ })).toBeVisible();
  await look('calories-only-share');
});
