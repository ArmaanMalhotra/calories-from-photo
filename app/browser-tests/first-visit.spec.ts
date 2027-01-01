import { agree, button, describeMeal, expect, tab, test } from './app';

test('from the link to a saved meal and a target, without an account', async ({ page, look }) => {
  await page.goto('');
  await expect(page.getByText('Log your first meal')).toBeVisible();
  await look('first-visit');

  await button(page, 'Try the cheeseburger photo').click();
  await agree(page);
  await expect(page.getByText(/closest match/i).first()).toBeVisible({ timeout: 75_000 });
  await expect(page.getByRole('radio', { name: /cheeseburger/i }).first()).toBeVisible();
  await look('photo-review');
  // An example is only shown: nothing is added to the day, and the button leads to a real meal.
  await expect(page.getByText('This is an example, so it isn’t added to your day.')).toBeVisible();
  await expect(button(page, /^Save/)).toBeHidden();
  await button(page, 'Log your own meal').click();
  await page.getByText('Search or describe').click();
  await page.getByPlaceholder(/describe your meal/).fill('a banana');
  await button(page, /^Save ·/).click();
  await expect(button(page, /Open to edit/)).toHaveCount(1);

  await button(page, 'Set a daily target').click();
  await page.getByText('Lose weight').click();
  await page.getByText('Female').click();
  await page.getByPlaceholder('30').fill('30');
  await button(page, 'Next').click();
  await page.getByText('lb / ft').click();
  await page.getByPlaceholder('5', { exact: true }).fill('5');
  await page.getByPlaceholder('8', { exact: true }).fill('6');
  await page.getByPlaceholder('155').fill('150');
  await button(page, 'Next').click();
  await page.getByText('Light exercise').click();
  await button(page, 'Use this target').click();
  await expect(page.getByText(/calories left/i)).toBeVisible();

  await describeMeal(page, '2 eggs, toast with butter and a black coffee');
  await look('today');
  await page.reload();
  await expect(page.getByText(/egg/i).first()).toBeVisible();
  await tab(page, 'Progress').click();
  await look('progress');
});

test('under 18, a weight-loss goal gets no calorie cut', async ({ page }) => {
  await page.goto('onboarding');
  await page.getByText('Lose weight').click();
  await page.getByText('Female').click();
  await page.getByPlaceholder('30').fill('15');
  await button(page, 'Next').click();
  await page.getByText('kg / cm').click();
  await page.getByPlaceholder('170').fill('165');
  await page.getByPlaceholder('70', { exact: true }).fill('60');
  await button(page, 'Next').click();
  await page.getByText('Light exercise').click();
  await expect(page.getByText(/Growing bodies need the energy/)).toBeVisible();
});
