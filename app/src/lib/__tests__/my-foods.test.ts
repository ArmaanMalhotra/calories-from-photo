import { mealsCsv, readBackup, writeBackup } from '../backup';
import * as web from '../db.web';
import { commonFoods, commonHit, commonItems, typicalGrams } from '../foods';
import { findMine, itemAmount, LAST_TIME, makeFood, makeMeal, makeRecipe, moreFor, myFoodHit, PHOTO_NOTE, quickMeals, toForm, totalMore, withLastAmount, withUsualAmount, type PastMeal } from '../my-foods';
import { kcalUsed } from '../activity';
import { emptyExtras } from '../extras';
import { totalMacros, type MealItem } from '../nutrition';
import { parseOffProduct } from '../openfoodfacts';
import { packPortions } from '../pack-servings';

const common = (name: string) => commonFoods().find((c) => c.name === name)!;
const granola = { name: 'Granola', kcal: 220, protein: 5, carbs: 30, fat: 9, grams: 50, more: { fiber: 4, sodiumMg: 90 } };

describe('my foods', () => {
  it('logs a food by the serving and opens again as it was typed', () => {
    const f = makeFood('a', granola);
    expect(totalMacros(f.items).kcal).toBeCloseTo(220);
    expect(itemAmount(f.items[0])).toBe('1 serving');
    expect(itemAmount({ ...f.items[0], grams: 75 })).toBe('1½ servings');
    expect(itemAmount({ ...f.items[0], grams: 57 })).toBe('57 g');
    expect(toForm(f)).toEqual(granola);
    expect(moreFor(f.items[0])).toEqual({ fiber: 8, sodiumMg: 180 });
  });

  it('never shows a weight nobody gave', () => {
    const f = makeFood('a', { ...granola, grams: null });
    expect(totalMacros(f.items).kcal).toBeCloseTo(220);
    expect(toForm(f).grams).toBeNull();
    expect(itemAmount({ ...f.items[0], grams: f.items[0].grams * 1.3 })).toBe('1.3 servings');
    const row = mealsCsv([{ day: '2026-12-01', eatenAt: new Date(2026, 11, 1, 8).toISOString(), name: 'B', items: f.items }]).split('\r\n')[1];
    expect(row).toBe('2026-12-01,08:00,B,Granola,,220,5,30,9,4,,90,My foods');
  });

  it('shares a recipe out between its servings', () => {
    const items = [...commonItems(common('White rice')), ...commonItems(common('Grilled chicken breast'))];
    const r = makeRecipe('r', 'Chicken rice', items, 4);
    expect(r.items).toHaveLength(1);
    expect(totalMacros(r.items).kcal).toBeCloseTo(totalMacros(items).kcal / 4);
    expect(totalMore(r.items).sodiumMg).toBeCloseTo(totalMore(items).sodiumMg! / 4);
    expect(r.recipe).toEqual({ items, servings: 4 });
  });

  it('is found by the start of any word, accents or not', () => {
    const mine = [makeFood('a', { ...granola, name: 'Mum’s crème granola' }), makeMeal('b', 'Usual breakfast', commonItems(common('Egg')))];
    expect(findMine(mine, 'gran').map((h) => h.name)).toEqual(['Mum’s crème granola']);
    expect(findMine(mine, 'creme')).toHaveLength(1);
    expect(findMine(mine, 'usual br')).toHaveLength(1);
    expect(findMine(mine, 'zebra')).toHaveLength(0);
    expect(myFoodHit(mine[0]).kcal).toBe(220);
  });

  it('comes back from a backup, and is not added twice', async () => {
    const db = new web.WebDb(web.emptyState());
    const mine = [makeFood('a', granola), makeRecipe('r', 'Soup', commonItems(common('Egg')), 2), makeMeal('m', 'Usual', commonItems(common('Egg')))];
    await web.updateExtras(db, (e) => ({ ...e, foods: mine }));
    let file = '';
    for await (const p of writeBackup(await web.getEverything(db), async () => null)) file += p;
    const to = new web.WebDb(web.emptyState());
    await web.addBackup(to, readBackup(file));
    expect((await web.getExtras(to)).foods).toEqual(JSON.parse(JSON.stringify(mine)));
    await web.addBackup(to, readBackup(file));
    expect((await web.getExtras(to)).foods).toHaveLength(3);
  });
});

describe('quick add', () => {
  const now = new Date(2026, 11, 20, 8);
  const at = (d: number, h: number, name: string, id: number): PastMeal => ({ id, name, day: `2026-12-${d}`, eatenAt: new Date(2026, 11, d, h).toISOString(), kcal: 300 });
  it('offers what is usual at this time, and saved meals, but nothing already had today', () => {
    const past = [at(18, 8, 'Oats', 1), at(19, 9, 'Oats', 2), at(18, 19, 'Curry', 3), at(19, 19, 'Curry', 4), at(19, 8, 'Eggs', 5), at(17, 7, 'Toast', 6), at(18, 7, 'Toast', 7), at(20, 7, 'Toast', 8)];
    const mine = [makeMeal('m', 'Shake', commonItems(common('Banana')))];
    expect(quickMeals(past, mine, '2026-12-20', now).map((q) => q.name)).toEqual(['Shake', 'Oats']);
    expect(quickMeals(past, [], '2026-12-20', new Date(2026, 11, 20, 20)).map((q) => q.name)).toEqual(['Curry']);
    expect(quickMeals(past, [], '2026-12-20', now)[0]).toMatchObject({ mealId: 2 });
  });
});

describe('last time’s amount', () => {
  const egg = common('Egg');
  const id = egg.parts[0].food.fdcId;
  it('replaces a typical serving, not an amount someone gave', () => {
    const [i] = withLastAmount(commonItems(egg), { [id]: 170 });
    expect(i).toMatchObject({ grams: 170, note: LAST_TIME });
    const three: MealItem[] = commonItems(egg, 3);
    expect(withLastAmount(three, { [id]: 170 })).toBe(three);
    expect(withUsualAmount(commonHit(egg), { [id]: typicalGrams(egg.parts[0].food) }).serving).not.toMatch(/last time/);
    expect(withUsualAmount(commonHit(egg), { [id]: 170 }).serving).toMatch(/like last time$/);
  });
  it('is the latest one logged', async () => {
    const db = new web.WebDb(web.emptyState());
    const save = (d: number, grams: number) => web.saveMeal(db, { name: 'Egg', items: [{ ...commonItems(egg)[0], grams }], eatenAt: new Date(2026, 11, d, 9) });
    await save(12, 100);
    await save(10, 50);
    expect(await web.getLastAmounts(db, '2026-12-01')).toEqual({ [id]: 100 });
    expect(await web.getLastAmounts(db, '2026-12-13')).toEqual({});
  });
  it('isn’t an amount the app guessed from a photo and nobody looked at', async () => {
    const db = new web.WebDb(web.emptyState());
    const save = (extra: Partial<MealItem>) => web.saveMeal(db, { name: 'Egg', items: [{ ...commonItems(egg, 1, 'low', PHOTO_NOTE)[0], grams: 40, ...extra }], eatenAt: new Date(2026, 11, 12, 9) });
    await save({});
    expect(await web.getLastAmounts(db, '2026-12-01')).toEqual({});
    await save({ confidence: 'medium' });
    expect(await web.getLastAmounts(db, '2026-12-01')).toEqual({ [id]: 40 });
  });
});

describe('amounts for packaged foods', () => {
  const none = { servingGrams: null, servingLabel: null, packageGrams: null, categories: [] };
  it('uses the serving on the pack first', () => {
    const p = packPortions({ ...none, servingGrams: 28, servingLabel: '2 cookies (28 g)', packageGrams: 300 });
    expect(p.portions.map((x) => x.label)).toEqual(['1 serving', 'Half the pack', 'Whole pack', '100 g']);
    expect(p.start).toBe(28);
    expect(p.source).toBe('The serving on the pack (2 cookies).');
  });
  it('falls back to USDA’s serving for that kind of food, not 100 g', () => {
    // As Open Food Facts lists a 1 kg jar of Nutella.
    const p = packPortions({ ...none, packageGrams: 1000, categories: ['en:breakfasts', 'en:spreads', 'en:sweet-spreads', 'en:chocolate-spreads', 'en:hazelnut-spreads'] });
    expect(p.portions[0].label).toBe('2 tablespoons');
    expect(p.start).toBeGreaterThanOrEqual(15);
    expect(p.start).toBeLessThanOrEqual(40);
    expect(p.source).toMatch(/USDA’s usual serving of chocolate hazelnut spread/);
  });
  it('says when nothing is known', () => {
    const p = packPortions({ ...none, packageGrams: 500, categories: ['en:unheard-of'] });
    expect(p.start).toBe(100);
    expect(p.source).toMatch(/No serving is listed/);
    expect(packPortions({ ...none, packageGrams: 45 })).toMatchObject({ start: 45 });
  });
  it('reads a serving written as text, and fibre, sugar and sodium', () => {
    const p = parseOffProduct({ status: 1, product: { code: '1', product_name: 'X', serving_size: '1 biscuit (12,5 g)', categories_tags: ['en:biscuits'], nutriments: { 'energy-kcal_100g': 500, fiber_100g: 3, sugars_100g: 20, sodium_100g: 0.4 } } }, '1')!;
    expect(p.servingGrams).toBe(12.5);
    expect(p.more).toEqual({ fiber: 3, sugar: 20, sodiumMg: 400 });
    expect(p.categories).toEqual(['en:biscuits']);
  });
});

describe('water and exercise', () => {
  it('counts only the energy beyond rest', () => {
    expect(kcalUsed(3.8, 60, 70)).toBe(196);
    expect(kcalUsed(1, 60, 70)).toBe(0);
  });
  it('is backed up, checked and merged without replacing', async () => {
    const db = new web.WebDb(web.emptyState());
    const run = { id: 'x', day: '2026-12-01', name: 'Running', minutes: 30, kcal: 290 };
    await web.updateExtras(db, (e) => ({ ...e, track: { water: true }, water: { '2026-12-01': 500 }, exercise: [run] }));
    let file = '';
    for await (const p of writeBackup(await web.getEverything(db), async () => null)) file += p;
    const to = new web.WebDb(web.emptyState());
    await web.updateExtras(to, (e) => ({ ...e, water: { '2026-12-01': 750 } }));
    await web.addBackup(to, readBackup(file));
    await web.addBackup(to, readBackup(file));
    expect(await web.getExtras(to)).toMatchObject({ track: { water: true }, water: { '2026-12-01': 750 }, exercise: [run] });
    const bad = JSON.stringify({ app: 'calories-from-photo', format: 1, meals: [], extras: { water: { '2026-12-01': -5, x: 3 }, exercise: [{ ...run, kcal: 1e9 }], track: { water: 'yes' } } });
    expect(readBackup(bad).extras).toEqual(emptyExtras());
  });
});
