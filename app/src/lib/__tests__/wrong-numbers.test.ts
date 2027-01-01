/** Typed amounts that used to give absurd or misleading totals. */
import { readItem } from '../backup';
import { describeMeal } from '../describe';
import { findFoods } from '../foods';
import { itemAmount } from '../my-foods';
import { emptyState, getMealsForDay, saveMeal, WebDb } from '../db.web';
import { itemMacros, mealProblem, totalMacros, type MealItem } from '../nutrition';

const read = (text: string) => {
  const d = describeMeal(text);
  return { ...d, kcal: Math.round(totalMacros(d.items).kcal), grams: d.items[0]?.grams, names: d.items.map((i) => i.name), from: d.items.map((i) => i.usdaName ?? '').join(' + ') };
};

describe('a number in an unexpected place', () => {
  it.each([
    ['chicken breast 200', 200],
    ['200 chicken breast', 200],
    ['rice 150', 150],
    ['two hundred grams rice', 200],
    ['two hundred and fifty grams of rice', 250],
    ['a hundred grams of pasta', 100],
    ['1,500 g rice', 1500],
    ['1.5 kg rice', 1500],
  ])('%s is %i g', (text, grams) => {
    const r = read(text);
    expect(r.items).toHaveLength(1);
    expect(r.grams).toBe(grams);
  });

  it('takes an amount written after its food, one or several', () => {
    expect(read('eggs 3').grams).toBe(read('3 eggs').grams);
    expect(read('tacos 3').grams).toBe(read('3 tacos').grams);
    const grams = (text: string) => describeMeal(text).items.map((i) => i.grams);
    expect(grams('chicken 200g rice 150g broccoli 100')).toEqual([200, 150, 100]);
    expect(grams('oats 50g milk 200ml banana').slice(0, 2)).toEqual([50, 200]);
    expect(grams('rice 1 cup beans half cup')).toEqual([...grams('1 cup rice'), ...grams('half a cup of beans')]);
    expect(read('50g oats').kcal).toBeGreaterThan(170); // dry, not as porridge
    expect(read('overnight oats 300g').kcal).toBeLessThan(500);
    expect(grams('nuggets 20')).toEqual(grams('20 nuggets'));
    expect(grams('strawberries 150')).toEqual([150]);
    expect(grams('broccoli 100')).toEqual([100]);
    expect(grams('chicken 200g, rice 150g')).toEqual([200, 150]);
    expect(grams('200g chicken 150g rice')).toEqual([200, 150]);
    expect(grams('chicken with 150g rice')[1]).toBe(150);
  });

  it('still counts small things', () => {
    expect(read('20 grapes').grams).toBeLessThan(200);
    expect(read('almonds 20').grams).toBeLessThan(40);
    expect(read('twenty almonds').grams).toBe(read('20 almonds').grams);
    expect(read('25 eggs').grams).toBe(1250);
    expect(read('eggs 2').grams).toBe(100);
  });

  it.each([
    ['500 calories', 500],
    ['500 cal', 500],
    ['five hundred calories', 500],
    ['300 kcal sandwich', 300],
    ['sandwich 300 calories', 300],
    ['a sandwich (300 cal)', 300],
    ['1,200 kJ sandwich', 287],
    ['300 calorie coffee', 300],
    ['350 kcal blorptastic', 350],
  ])('%s is %i kcal', (text, kcal) => {
    const r = read(text);
    expect(r.items).toHaveLength(1);
    expect(Math.abs(r.kcal - kcal)).toBeLessThanOrEqual(3);
    expect(r.unknown).toEqual([]);
  });

  it('keeps the other foods apart from typed calories', () => {
    const r = read('2 eggs and a 300 kcal sandwich');
    expect(r.names).toEqual(['Egg', 'Sandwich']);
    expect(Math.abs(r.kcal - 476)).toBeLessThan(5);
  });

  it('says so when a total can’t be right', () => {
    expect(mealProblem(read('9999999 eggs').items)?.stop).toBe(true);
    expect(mealProblem(read('50000 calories').items)?.stop).toBe(true);
    expect(read('-3 eggs').problem).toMatch(/less than zero/);
    expect(read('7-3 eggs').problem).toBeUndefined();
    expect(mealProblem(read('2 eggs and toast').items)).toBeNull();
  });
});

describe('no, without, free, diet, zero', () => {
  const sugar = (text: string) => describeMeal(text).items.filter((i) => i.name === 'Sugar');

  it.each(['no sugar coke', 'zero sugar sprite', 'diet sprite', 'sprite zero', 'sugar free red bull', 'diet ginger ale', 'sugar-free lemonade', 'coke, no sugar', 'coke with no sugar', 'zero calorie soda', 'pepsi max'])('%s has next to no calories', (text) => {
    const r = read(text);
    expect(r.items).toHaveLength(1);
    expect(r.kcal).toBeLessThan(25);
  });

  it.each(['sugar free jelly', 'sugar free jello', 'sugar free gum', 'sugar free syrup', 'sugar free chocolate', 'sugar free cookies', 'no sugar added applesauce', 'sugarless jam', 'unsweetened almond milk', 'unsweetened soy milk'])(
    '%s uses the sugar-free food',
    (text) => {
      const r = read(text);
      expect(sugar(text)).toEqual([]);
      expect(r.items).toHaveLength(1);
      expect(r.from).toMatch(/sugar.free|unsweetened|no sugar|diet|low calorie/i);
      if (!/chocolate|applesauce/.test(text)) expect(r.notes ?? []).toEqual([]);
    }
  );

  it('never adds sugar, and says so when only the ordinary food is known', () => {
    for (const text of ['tea with no sugar', 'coffee no sugar', 'oatmeal, no added sugar']) {
      expect(sugar(text)).toEqual([]);
      expect(describeMeal(text).items).toHaveLength(1);
      expect(describeMeal(text).notes ?? []).toEqual([]);
    }
    const r = read('sugar free cheesecake');
    expect(r.items).toHaveLength(1);
    expect(r.notes?.join()).toMatch(/ordinary/);
    expect(r.names[0]).not.toMatch(/sugar free/i); // its numbers aren't
    for (const text of ['sugar free hot chocolate', 'vanilla latte no sugar', 'peanut butter cup no sugar', 'chocolate milk, no sugar']) {
      expect(read(text).kcal).toBeLessThan(500);
      if (!/hot/.test(text)) expect(read(text).notes?.join()).toMatch(/ordinary/);
    }
    // Juice and the like have plenty without any being added, so they're never called sugar-free.
    for (const text of ['apple juice no added sugar', 'no sugar added applesauce', 'sugar free chocolate']) {
      expect(read(text).notes?.join()).toMatch(/sugar of its own/);
      expect(read(text).names[0]).not.toMatch(/sugar.free/i);
    }
    expect(read('soda water').kcal).toBe(0);
    expect(read('sugar snap peas').names).not.toContain('Sugar');
  });

  it('counts a milky drink once, whatever the milk', () => {
    for (const [text, name] of [
      ['almond milk latte', 'Almond milk latte'],
      ['oat milk cappuccino', 'Oat milk cappuccino'],
      ['iced oat latte', 'Oat milk iced latte'],
      ['a latte with soy milk', 'Soy milk latte'],
    ]) {
      const r = read(text);
      expect(r.names).toEqual([name]);
      expect(r.from).toMatch(/non-dairy/);
    }
    expect(read('chai latte with oat milk').notes?.join()).toMatch(/ordinary milk/);
    expect(read('coffee with oat milk').names).toEqual(['Black coffee', 'Oat milk']);
  });

  it('knows pints, and finds food as it’s eaten before frozen or raw', () => {
    expect(describeMeal('pint of beer').items[0].grams).toBe(473);
    expect(findFoods('large fries')[0].name).toBe('French fries');
    for (const q of ['fries', 'chicken breast', 'hash browns', 'salmon']) expect(findFoods(q, 5).map((h) => h.name).join()).not.toMatch(/frozen|unprepared|raw/i);
    expect(findFoods('frozen fries')[0].name).toMatch(/frozen/i);
    expect(itemAmount(describeMeal('200g chicken breast').items[0])).toBe('200 g');
  });

  it('leaves out what someone didn’t have', () => {
    expect(read('toast without butter').names).toEqual(['Toast']);
    expect(read('2 eggs, no toast').names).toEqual(['Egg']);
    expect(read('coffee w/o milk').names).toEqual(['Black coffee']);
    expect(read('pancakes no syrup').notes ?? []).toEqual([]);
    expect(read('burrito without rice').notes?.join()).toMatch(/rice/);
    expect(read('cheese free pizza').notes?.join()).toMatch(/cheese included/);
    expect(read('burger without cheese').notes).toBeUndefined();
    expect(read('alcohol free beer').from).toMatch(/nonalcoholic/);
    expect(read('fat free milk').from).toMatch(/fat free/);
  });
});

describe('saving, and reading a backup, follow the same limits', () => {
  const item = (grams: number, kcal: number): MealItem => ({ name: 'Egg', grams, per100: { kcal, protein: 10, carbs: 1, fat: 9 }, source: 'usda', confidence: 'medium' });

  it('an impossible meal is never saved, whatever it came from', async () => {
    const db = new WebDb(emptyState(), { save: () => {}, readPhoto: async () => null });
    await expect(saveMeal(db, { name: 'Eggs', items: [item(5e8, 176)], eatenAt: new Date(2026, 11, 20, 9) })).rejects.toThrow(/more than/);
    await expect(saveMeal(db, { name: 'Eggs', items: [item(NaN, 176)] })).rejects.toThrow();
    expect(await getMealsForDay(db, '2026-12-20')).toEqual([]);
    await saveMeal(db, { name: 'Eggs', items: [item(100, 176)], eatenAt: new Date(2026, 11, 20, 9) });
    expect(await getMealsForDay(db, '2026-12-20')).toHaveLength(1);
  });

  it('a backup keeps every meal this app ever saved, and every number in it', () => {
    for (const i of [item(120000, 5), item(34500, 287), item(499999950, 176), { ...item(5, 6000), per100: { kcal: 6000, protein: 400, carbs: 800, fat: 120 } }]) {
      expect(readItem(JSON.parse(JSON.stringify(i)))).toMatchObject({ grams: i.grams, per100: i.per100 });
      expect(itemMacros(readItem(i)!)).toEqual(itemMacros(i));
    }
    expect(readItem({ ...item(1, 1), grams: -5 })).toBeNull();
  });
});

describe('what 130 unseen phrases got wrong', () => {
  const read = (text: string) => describeMeal(text).items.map((i) => i.name);
  const kcal = (text: string) => describeMeal(text).items.reduce((n, i) => n + itemMacros(i).kcal, 0);

  it('never turns a word that only describes into a food', () => {
    for (const text of ['egg whites x5', '5 egg whites', 'egg white']) expect(read(text)).toEqual(['Egg whites']);
    expect(kcal('egg whites x5')).toBeLessThan(103);
    for (const word of ['white', 'whites', 'brown', 'green', 'dark']) expect(describeMeal(word)).toMatchObject({ items: [], unknown: [word] });
  });

  it('leaves out what something was had instead of', () => {
    expect(read('burger with salad instead of fries').join()).not.toMatch(/fries/i);
    expect(read('burger with salad instead of fries, and a coke')).toContain('Coke');
  });

  it('knows a mixed drink from its parts', () => {
    expect(read('vodka soda')).toEqual(['Vodka soda']);
    expect(kcal('vodka soda')).toBeLessThan(140);
    expect(read('tonic water')).toEqual(['Tonic water']);
  });

  it('reads short forms', () => {
    expect(read('avo toast')).toEqual(read('avocado toast'));
    expect(read('chx tendies w ranch')).toEqual(['Chicken tenders', 'Ranch dressing']);
    expect(read('bec on a roll')).toEqual(['Bacon, egg and cheese sandwich']);
  });

  it('takes a flavour as part of the pastry or bar, not as another food', () => {
    expect(read('2 frosted strawberry pop tarts')).toHaveLength(1);
    expect(read('nature valley oats and honey bar')).toHaveLength(1);
  });

  it('doesn’t count a taco because the shop is called Taco Bell', () => {
    expect(describeMeal('taco bell crunchwrap supreme')).toMatchObject({ items: [], unknown: ['crunchwrap supreme'] });
    expect(read('taco bell bean burrito').join()).toMatch(/bean burrito/i);
  });

  it('knows a sub by its length or its shop', () => {
    expect(kcal('subway 6 inch turkey')).toBeGreaterThan(240);
    expect(kcal('footlong tuna')).toBeGreaterThan(kcal('6 inch tuna'));
    expect(read('6 inch turkey and cheese on wheat')).toHaveLength(1);
    expect(read('subway ham and cheese on white with mayo')).toHaveLength(2);
    expect(read('turkey on rye')).toEqual(['Turkey sandwich']);
    expect(read('chicken on white rice')).toContain('White rice');
    expect(read('12 inch pepperoni pizza').join()).toMatch(/pizza/i);
    expect(read('subway cookie').join()).not.toMatch(/sub\b/i);
  });

  it('counts measured pasta without a sauce', () => {
    expect(describeMeal('pasta 1 cup').items[0].name).toBe('Plain pasta');
    expect(describeMeal('200g pasta').items[0].name).toBe('Plain pasta');
    expect(describeMeal('pasta').items[0].name).toBe('Pasta with tomato sauce');
  });

  it('puts a sprinkle of granola on yogurt, not a bowl', () => {
    const [, granola] = describeMeal('greek yogurt with granola').items;
    expect(granola.grams).toBeLessThan(40);
    expect(describeMeal('greek yogurt with 80g granola').items[1].grams).toBe(80);
    expect(describeMeal('granola').items[0].grams).toBeGreaterThan(50);
  });
});
