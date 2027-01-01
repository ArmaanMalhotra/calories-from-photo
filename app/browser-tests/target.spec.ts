import { button, expect, tab, test } from './app';

const key = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** Four weeks of someone eating 2,300 kcal a day and slowly losing 2 kg, as a backup file. */
function log(age: number) {
  const meals = [];
  const weights = [];
  for (let back = 28; back >= 1; back--) {
    const d = new Date();
    d.setDate(d.getDate() - back);
    d.setHours(12, 0, 0, 0);
    const item = { name: 'Lasagna', grams: 1000, per100: { kcal: 230, protein: 12, carbs: 24, fat: 9 }, source: 'usda', confidence: 'high' };
    meals.push({ day: key(d), eatenAt: d.toISOString(), createdAt: d.toISOString(), name: 'Lasagna', photoUri: null, items: [item] });
    if (back % 2 === 0) weights.push({ day: key(d), kg: 80 - (2 * (28 - back)) / 28 });
  }
  const targets = { kcal: 2400, protein: 130, carbs: 300, fat: 75 };
  const profile = { sex: 'male', age, heightCm: 178, weightKg: 80, activity: 'light', goal: 'maintain', units: 'metric', targets };
  return Buffer.from(JSON.stringify({ app: 'calories-from-photo', format: 1, exportedAt: new Date().toISOString(), profile, weights, extras: {}, meals, photos: {} }));
}

for (const age of [30, 16])
  test(`the target is checked against results: ${age === 30 ? 'and can be changed' : 'not under 18'}`, async ({ page, look }) => {
    await page.goto('settings');
    const chooser = page.waitForEvent('filechooser');
    await button(page, 'Load a copy').click();
    page.once('dialog', (d) => d.accept());
    await (await chooser).setFiles({ name: 'copy.json', mimeType: 'application/json', buffer: log(age) });
    await expect(page.getByText(/^Last copy|28 meals/).or(button(page, 'Save a copy')).first()).toBeEnabled();
    await tab(page, 'Progress').click();
    await expect(page.getByText(/Average 2,300 kcal/)).toBeVisible();
    if (age < 18) return expect(page.getByText('Does your target fit?')).toBeHidden();

    await expect(page.getByText(/You use about 2,8\d\d kcal a day, give or take \d+/)).toBeVisible();
    await expect(page.getByText(/your weight went down by about 0\.5 kg a week/)).toBeVisible();
    await button(page, 'Use 2,700').scrollIntoViewIfNeeded(); // never more than 300 at a time
    await look('target-check');
    await button(page, 'Use 2,700').click();
    await expect(page.getByText('Daily target (2,700 kcal)')).toBeVisible();
    await expect(page.getByText(/Your target of 2,700 fits/)).toBeVisible();
  });
