import { button, describeMeal, expect, tab, test } from './app';

const search = 'Search, or describe your meal';

test('make a food and a recipe, find them, and add them from Today with one tap', async ({ page, look }) => {
  await page.goto('');
  await describeMeal(page, '2 eggs and toast');
  await button(page, 'Log a meal').first().click();
  await page.getByText('Search or describe').click();
  await button(page, 'Add your own').click();
  await button(page, 'New food').click();
  await page.getByPlaceholder(/granola/).fill('House granola');
  await page.getByPlaceholder('250').fill('220');
  await page.getByPlaceholder('optional').fill('50');
  await look('new-food');
  await button(page, 'Save and log it').click();
  await expect(button(page, /^House granola, 1 serving/)).toBeVisible();
  await button(page, 'More House granola').click();
  await expect(button(page, /^House granola, 1½ servings/)).toBeVisible();
  await button(page, /^Save · 330/).click();
  await expect(button(page, /^House granola, .*Open to edit/)).toBeVisible();

  await page.goto('my-food?kind=recipe');
  await page.getByPlaceholder(/Lentil/).fill('Bean pot');
  for (const [type, pick] of [['black bean', /^Add Black beans/i], ['white rice', /^Add White rice/i]] as const) {
    await page.getByText(/^Add (a|another) food/).click();
    await page.getByPlaceholder('Search foods').fill(type);
    await button(page, pick).first().click();
  }
  await expect(page.getByText(/kcal per serving/)).toBeVisible();
  await look('recipe');
  await button(page, 'Just save').click();
  await expect(tab(page, 'Today')).toBeVisible();

  await page.goto('food');
  await page.getByPlaceholder(search).fill('bean p');
  await expect(button(page, /^Add Bean pot, 1 serving/)).toBeVisible();

  await page.goto('');
  await button(page, /^Log Bean pot/).click();
  await expect(page.getByText('Added Bean pot')).toBeVisible();
  await expect(button(page, /^Bean pot, .* Open to edit/)).toBeVisible();
  await look('quick-add');
  await button(page, 'Undo adding Bean pot').click();
  await expect(button(page, /^Bean pot, .* Open to edit/)).toBeHidden();
  await expect(tab(page, 'Today')).toBeVisible();
});

test('the heart keeps a meal, and takes it away again', async ({ page }) => {
  await page.goto('');
  await describeMeal(page, '2 eggs and toast');
  await button(page, /Open to edit/).first().click();
  await button(page, 'Keep in My foods').click();
  await expect(button(page, 'Remove from My foods')).toBeVisible();
  await page.goto('my-foods');
  await expect(page.getByText(/^Saved meal · 2 foods/)).toBeVisible();
  await button(page, /^Edit /).click();
  page.once('dialog', (d) => d.accept());
  await button(page, 'Delete').click();
  await expect(page.getByText(/press the heart on any meal/)).toBeVisible();
});

test('a barcode with no serving on file starts from a sensible amount', async ({ page, look }) => {
  await page.route('https://world.openfoodfacts.org/**', (r) =>
    r.fulfill({
      json: {
        status: 1,
        product: {
          code: '3017620422003', product_name: 'Hazelnut spread', brands: 'Example', product_quantity: 1000,
          categories_tags: ['en:spreads', 'en:chocolate-spreads', 'en:hazelnut-spreads'],
          nutriments: { 'energy-kcal_100g': 539, proteins_100g: 6.3, carbohydrates_100g: 57.5, fat_100g: 30.9 },
        },
      },
    })
  );
  await page.goto('barcode');
  await page.getByPlaceholder(/3017620422003/).fill('3017620422003');
  await button(page, 'Look up').click();
  await expect(page.getByText(/USDA’s usual serving of chocolate hazelnut spread/)).toBeVisible();
  await look('barcode');
  await button(page, /^Save/).click();
  await expect(button(page, /^Hazelnut spread \(Example\).*Open to edit/)).toBeVisible();
});
