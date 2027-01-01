import { button, expect, tab, test } from './app';

test('half a pizza asks for the size, then counts half of it', async ({ page, look }) => {
  await page.goto('food');
  const box = page.getByPlaceholder(/describe your meal/);
  await box.fill('half a pepperoni pizza and a side salad');
  await expect(page.getByText('How big was the pizza?')).toBeVisible();
  await expect(button(page, 'Choose a size to continue')).toBeDisabled();
  await look('typed-question');
  await page.getByRole('radio', { name: /^Large/ }).click();
  await expect(page.getByRole('radio', { name: /^Large/ })).toHaveAttribute('aria-checked', 'true');
  await look('typed-answer');
  await expect(button(page, /^Save · 1,?[2-5]\d\d kcal/)).toBeVisible();
  await button(page, 'Change amounts or foods').click();
  await expect(button(page, /^Pepperoni pizza, ½ large pizza/)).toBeVisible();
  await look('typed-review');
  await button(page, /^Save/).click();
  await expect(tab(page, 'Today')).toBeVisible();
});

test('a dish named with its filling is counted once', async ({ page }) => {
  await page.goto('food');
  await page.getByPlaceholder(/describe your meal/).fill('a chicken burrito bowl');
  await expect(button(page, /^Save · 4\d\d kcal/)).toBeVisible();
  await expect(page.getByText('Chicken burrito bowl', { exact: true }).first()).toBeVisible();
});
