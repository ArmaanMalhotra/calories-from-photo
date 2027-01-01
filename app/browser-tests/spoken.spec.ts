import { button, expect, tab, test } from './app';

test('screen readers hear what is chosen, on or open', async ({ page }) => {
  await page.goto('');
  await expect(tab(page, 'Today')).toHaveAttribute('aria-selected', 'true');
  await expect(tab(page, 'Progress')).toHaveAttribute('aria-selected', 'false');
  await expect(button(page, /^Today, /)).toHaveAttribute('aria-pressed', 'true');

  await button(page, 'Log a meal').first().click();
  await page.getByText('Search or describe').click();
  await page.getByPlaceholder(/describe your meal/).fill('1 banana');
  await page.getByText('Change amounts or foods').click();
  const heart = button(page, 'Keep in My foods');
  await expect(heart).toHaveAttribute('aria-pressed', 'false');
  await heart.click();
  await expect(button(page, 'Remove from My foods')).toHaveAttribute('aria-pressed', 'true');
  const row = button(page, /^Banana, .*details/);
  await expect(row).toHaveAttribute('aria-expanded', 'false');
  await row.click();
  await expect(row).toHaveAttribute('aria-expanded', 'true');

  await page.goto('onboarding');
  await page.getByRole('radio', { name: /Lose weight/ }).click(); // moves on by itself
  const sex = page.getByRole('radio', { name: 'Female' });
  await expect(sex).toHaveAttribute('aria-checked', 'false');
  await sex.click();
  await expect(sex).toHaveAttribute('aria-checked', 'true');
});
