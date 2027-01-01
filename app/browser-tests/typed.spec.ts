import { button, expect, tab, test } from './app';

test('half a pizza asks for the size, then counts half of it', async ({ page, look }) => {
  await page.goto('food');
  const box = page.getByPlaceholder(/describe your meal/);
  await box.fill('half a pepperoni pizza and a side salad');
  await expect(page.getByText('How big was the pizza?')).toBeVisible();
  await expect(button(page, 'Choose one to continue')).toBeDisabled();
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

test('every food and weight typed is counted once, or the page asks', async ({ page, look }) => {
  await page.goto('food');
  const box = page.getByPlaceholder(/describe your meal/);
  await box.fill('steak and chips');
  await expect(page.getByText('Which chips?')).toBeVisible();
  await expect(button(page, 'Choose one to continue')).toBeDisabled();
  await look('typed-which-chips');
  await page.getByRole('radio', { name: 'Fries' }).click();
  await expect(button(page, /^Save · [56]\d\d kcal/)).toBeVisible();
  await page.getByRole('radio', { name: 'Crisps from a bag' }).click();
  await expect(page.getByText('Potato chips', { exact: true })).toBeVisible();
  for (const [text, save] of [['pasta 100g dry', 371], ['rice 75g uncooked', 274], ['cereal 40g', 152], ['skinny latte', 108], ['omelette with 2 eggs', 204], ['diet coke 330ml', 7], ['porridge with oats and milk', 307], ['tuna sandwich no mayo', 222]] as const) {
    await box.fill(text);
    await expect(button(page, `Save · ${save} kcal`)).toBeVisible();
  }
  await box.fill('chicken and rice 400g');
  await expect(page.getByText('Read as 400 g altogether.')).toBeVisible();
  await look('typed-altogether');
});
