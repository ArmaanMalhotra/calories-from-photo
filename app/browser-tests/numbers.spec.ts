import { button, expect, tab, test, upload } from './app';

const BOX = /describe your meal/;

test('numbers in odd places give sensible totals', async ({ page, look }) => {
  await page.goto('food');
  const box = page.getByPlaceholder(BOX);
  await box.fill('chicken breast 200');
  await expect(button(page, /^Save · 3\d\d kcal/)).toBeVisible();
  await box.fill('500 calories');
  await expect(button(page, 'Save · 500 kcal')).toBeVisible();
  await box.fill('almond milk latte'); // one drink, not two, and not just the milk
  await expect(button(page, /^Save · [12]\d\d kcal/)).toBeVisible();
  await expect(page.getByText('Almond milk latte', { exact: true })).toBeVisible();
  await box.fill('50 lb of steak');
  await expect(page.getByText(/more than anyone eats in a day/)).toBeVisible();
  await expect(button(page, /save ·/i)).toBeHidden();
  await look('numbers-impossible');
});

test('wordings the last unseen test got wrong', async ({ page, look }) => {
  await page.goto('food');
  const box = page.getByPlaceholder(BOX);
  await box.fill('burger with salad instead of fries');
  await expect(page.getByText('Green salad', { exact: true })).toBeVisible();
  await expect(page.getByText(/fries/i)).toBeHidden();
  await box.fill('vodka soda');
  await expect(page.getByText('1 drink · 133 kcal')).toBeVisible();
  await box.fill('egg whites x5');
  await expect(button(page, /^Save · \d\d kcal/)).toBeVisible();
  await expect(page.getByText(/rice/i)).toBeHidden();
  await look('numbers-egg-whites');
});

test('"no sugar" and "without" are followed, or the page says they weren’t', async ({ page, look }) => {
  await page.goto('food');
  const box = page.getByPlaceholder(BOX);
  await box.fill('coke no sugar');
  await expect(button(page, /^Save · \d kcal/)).toBeVisible();
  await box.fill('toast without butter');
  await expect(button(page, /^Save ·/)).toBeVisible();
  await expect(page.getByText(/tahini/i)).toBeHidden();
  await box.fill('sugar free cheesecake');
  await expect(page.getByText(/There’s no sugar-free cheesecake in the list/)).toBeVisible();
  await look('numbers-no-sugar');
});

test('an amount that can’t be right isn’t saved', async ({ page, look }) => {
  await page.goto('food');
  await page.getByPlaceholder(BOX).fill('2 eggs');
  await button(page, 'Change amounts or foods').click();
  await button(page, /^Egg/).first().click();
  await page.getByLabel(/in grams$/).fill('90000');
  await expect(button(page, /^Save ·/)).toBeDisabled();
  await look('numbers-save-stopped');
  await page.getByLabel(/in grams$/).fill('100');
  await expect(button(page, /^Save ·/)).toBeEnabled();
});

test('a reload on "Check and save" keeps the meal, and leaving lets it go', async ({ page }) => {
  await page.goto('');
  await upload(page, 'thanksgiving');
  await expect(page.getByText('Is any of this there too?')).toBeVisible({ timeout: 120_000 });
  await button(page, 'Add Corn on the cob').click();
  await page.getByLabel('Meal name').fill('Dinner at home');
  const save = await button(page, /^Save ·/).innerText();
  await page.reload();
  await expect(page.getByLabel('Meal name')).toHaveValue('Dinner at home');
  await expect(button(page, /^Save ·/)).toHaveText(save);
  await expect(page.getByAltText('Your meal photo')).toBeVisible();
  await button(page, /^Save ·/).click();
  await expect(tab(page, 'Today')).toBeVisible();
  await expect(page.getByText('Dinner at home').first()).toBeVisible();
  await page.goto('scan');
  await expect(button(page, 'Choose a photo')).toBeVisible();
});

test('a partly counted plate says so, and gives no range until it’s complete', async ({ page, look }) => {
  await page.goto('');
  await upload(page, 'thanksgiving');
  await expect(page.getByText('Is any of this there too?')).toBeVisible({ timeout: 120_000 });
  await expect(page.getByText(/^Only .+ counted$/)).toBeVisible();
  await expect(page.getByText('Likely', { exact: true })).toBeHidden();
  await look('numbers-partly');
  await button(page, 'Nothing else').click();
  await expect(page.getByText('Likely', { exact: true })).toBeVisible();
  await expect(page.getByText(/How much was there\?/)).toBeVisible();
  await look('numbers-complete');
});

test('a meal saved before there were limits is pointed out, and can be corrected', async ({ page, look }) => {
  await page.goto('food');
  await page.getByPlaceholder(BOX).fill('2 eggs');
  await button(page, /^Save ·/).click();
  await expect(tab(page, 'Today')).toBeVisible();
  await page.waitForTimeout(500);
  await page.evaluate(
    () =>
      new Promise<void>((done, fail) => {
        const open = indexedDB.open('calories-from-photo');
        open.onerror = () => fail(open.error);
        open.onsuccess = () => {
          const db = open.result;
          const t = db.transaction(db.objectStoreNames, 'readwrite');
          for (const name of Array.from(db.objectStoreNames)) {
            const store = t.objectStore(name);
            store.openCursor().onsuccess = (e) => {
              const at = (e.target as IDBRequest<IDBCursorWithValue | null>).result;
              if (!at) return;
              const meal = at.value?.meals?.[0];
              if (meal) {
                meal.items[0].grams *= 400;
                meal.kcal *= 400;
                at.update(at.value);
              }
              at.continue();
            };
          }
          t.oncomplete = () => (db.close(), done());
          t.onerror = () => fail(t.error);
        };
      })
  );
  await page.reload();
  await expect(page.getByText(/calories, which can’t be right/)).toBeVisible();
  await look('numbers-old-meal');
  await button(page, 'Check it').click();
  await button(page, /^Egg.*Show details/).click();
  await page.getByLabel(/in grams$/).fill('100');
  await button(page, /^Save/).click();
  await expect(page.getByText(/which can’t be right/)).toBeHidden();
});
