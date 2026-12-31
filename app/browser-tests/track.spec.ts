import { button, describeMeal, expect, tab, test } from './app';

test('water, exercise and fibre stay hidden until switched on', async ({ page, look }) => {
  await page.goto('');
  await describeMeal(page, '2 eggs and toast');
  await expect(page.getByText('Sodium')).toBeHidden();
  await button(page, /Also track water/).click();
  for (const name of ['Fibre, sugar and sodium', 'Water', 'Exercise']) {
    await page.getByRole('switch', { name, exact: true }).click();
    await expect(page.getByRole('switch', { name, exact: true })).toBeChecked();
  }
  await look('track-settings');
  await tab(page, 'Today').click();
  await expect(page.getByText('of 2,300 mg')).toBeVisible();
  await button(page, 'Add a glass of water').click();
  await button(page, 'Add a glass of water').click();
  await expect(page.getByText('16 fl oz')).toBeVisible();

  await button(page, 'Add exercise').click();
  await expect(page.getByText('Add your weight for an estimate')).toBeVisible();
  await page.getByPlaceholder('155').fill('154.3');
  await expect(page.getByText('About 98 kcal')).toBeVisible(); // walking, 30 minutes, 70 kg: 2.8 METs above rest
  await look('exercise');
  await button(page, 'Add').click();
  await expect(page.getByText('Walking, moderate · 30 min · 98 kcal')).toBeVisible();
  await look('track-today');
  await page.reload();
  await expect(page.getByText('16 fl oz')).toBeVisible();
  await button(page, 'Remove Walking, moderate').click();
  await expect(page.getByText('Nothing added')).toBeVisible();
});
