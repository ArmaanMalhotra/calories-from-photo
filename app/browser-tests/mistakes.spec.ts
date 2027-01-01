import { button, describeMeal, expect, tab, test } from './app';

test('a deleted meal can be brought back', async ({ page, look }) => {
  await page.goto('');
  await describeMeal(page, '2 eggs and toast');
  await button(page, /Open to edit/).click();
  await button(page, 'Delete meal').click();
  await expect(page.getByText(/^Deleted /)).toBeVisible();
  await expect(button(page, /Open to edit/)).toBeHidden();
  await look('deleted');
  await button(page, 'Undo').click();
  await expect(button(page, /Open to edit/)).toBeVisible();
  await page.reload();
  await expect(button(page, /Open to edit/)).toHaveCount(1);
});

test('a weigh-in has a delete button, and comes back too', async ({ page }) => {
  await page.goto('progress');
  await page.getByPlaceholder(/./).first().fill('150');
  await page.getByRole('button', { name: 'Log', exact: true }).click();
  await button(page, /^Delete the weigh-in/).click();
  await expect(button(page, /^Delete the weigh-in/)).toBeHidden();
  await button(page, 'Undo').click();
  await expect(button(page, /^Delete the weigh-in/)).toBeVisible();
});

test('Enter after typing a meal goes on to check it', async ({ page }) => {
  await page.goto('food');
  const box = page.getByPlaceholder(/describe your meal/);
  await box.fill('2 eggs and toast');
  await box.press('Enter');
  await expect(button(page, 'More Toast')).toBeVisible();
});

test('a damaged photo gets a plain answer', async ({ page }) => {
  await page.goto('');
  await button(page, 'Log a meal').first().click();
  const chooser = page.waitForEvent('filechooser');
  const said = page.waitForEvent('dialog');
  await button(page, /^(Upload|Choose) a photo$/).click();
  await (await chooser).setFiles({ name: 'broken.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('not a photo') });
  const dialog = await said;
  expect(dialog.message()).toMatch(/Couldn’t open that photo\s+Try a different one\.$/);
  await dialog.accept();
});

test('a food whose numbers can hardly be right is asked about', async ({ page }) => {
  await page.goto('my-food?kind=food');
  await page.getByPlaceholder(/granola/).fill('Odd bar');
  await page.getByPlaceholder('250').fill('50');
  await page.getByPlaceholder('0', { exact: true }).first().fill('500');
  const asked = page.waitForEvent('dialog');
  const click = button(page, 'Save and log it').click();
  const dialog = await asked;
  expect(dialog.message()).toContain('add up to about 2000 kcal');
  await dialog.dismiss();
  await click;
  await expect(button(page, 'Save and log it')).toBeVisible();
});

test('other days aren’t called today, and empty days have no empty rings', async ({ page, look }) => {
  await page.goto('');
  await describeMeal(page, 'a banana');
  await expect(page.getByText('calories today')).toBeVisible();
  await button(page, 'Previous week').click();
  await expect(page.getByText('calories', { exact: true })).toBeVisible();
  await expect(page.getByText('calories today')).toBeHidden();
  await expect(page.getByText('Protein')).toBeHidden();
  await look('another-day');
});

test('online AI choices are one tap away, not in the way', async ({ page }) => {
  await page.goto('settings');
  await expect(page.getByRole('radio', { name: 'Gemini' })).toBeHidden();
  await button(page, 'Use an online AI instead').click();
  await expect(page.getByRole('radio', { name: 'Gemini' })).toBeVisible();
  await expect(tab(page, 'Settings')).toBeVisible();
});
