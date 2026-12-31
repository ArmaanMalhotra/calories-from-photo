import { describeMeal } from '../describe';
import { commonFoods, describeAmount, findFoods, foodById, portionChoices } from '../foods';
import { totalMacros } from '../nutrition';

describe('everyday foods', () => {
  it('every food has a USDA record and a sensible serving', () => {
    for (const c of commonFoods()) {
      expect(c.parts.length).toBeGreaterThan(0);
      for (const p of c.parts) {
        expect(p.food).toBeTruthy();
        expect(p.grams).toBeGreaterThan(0);
        expect(p.grams).toBeLessThan(1000);
      }
    }
  });
  it('no two foods share a main name', () => {
    const names = commonFoods().map((c) => c.name.toLowerCase());
    expect(new Set(names).size).toBe(names.length);
  });
});

describe('findFoods', () => {
  it.each([
    ['egg', 'Egg'], ['ban', 'Banana'], ['chicken breast', 'Grilled chicken breast'], ['mac and cheese', 'Macaroni and cheese'],
    ['coke', 'Cola'], ['pizza', 'Cheese pizza'], ['rice', 'White rice'], ['creme brulee', 'Creme brulee'], ['fries', 'French fries'],
  ])('“%s” finds %s first', (q, name) => expect(findFoods(q)[0].name).toBe(name));

  it('falls through to the full databases', () => {
    expect(findFoods('venison')[0].name).toMatch(/venison/i);
    expect(findFoods('teff').length).toBeGreaterThan(0);
  });
  it('returns nothing for nonsense', () => expect(findFoods('zzqqxx')).toEqual([]));
  it('gives each result a serving and calories', () => {
    const [h] = findFoods('banana');
    expect(h.serving).toBe('1 banana');
    expect(h.kcal).toBeGreaterThan(90);
    expect(h.items()[0].grams).toBe(126);
  });
});

const summary = (t: string) => describeMeal(t).items.map((i) => `${i.name}:${i.grams}`);

describe('describeMeal', () => {
  it.each<[string, string[]]>([
    ['2 eggs and toast', ['Egg:100', 'Toast:25']],
    ['two scrambled eggs and a slice of toast', ['Scrambled eggs:110', 'Toast:25']],
    ['a banana', ['Banana:126']],
    ['half a banana', ['Banana:63']],
    ['150g chicken breast', ['Grilled chicken breast:150']],
    ['6 oz steak', ['Steak:170']],
    ['mac and cheese', ['Macaroni and cheese:230']],
    ['fish and chips', ['Fried fish:150', 'French fries:150']],
    ['1 1/2 cups of white rice', ['White rice:245']],
    ['2 slices of pepperoni pizza', ['Pepperoni pizza:248']],
    ['black coffee', ['Black coffee:360']],
    ['large apple', ['Apple:242']],
    ['1 tbsp peanut butter', ['Peanut butter:16']],
    ['peanut butter and jelly sandwich', ['Peanut butter and jelly sandwich:112']],
    ['sushi 8 pieces', ['Sushi:240']],
    ['3 slices of leftover pizza', ['Cheese pizza:357']],
    ['large fries', ['French fries:154']],
    ['3 egg omelette', ['Scrambled eggs:180', 'Cheese:42']],
    ['cheeseburger, fries and a coke', ['Cheeseburger:165', 'French fries:110', 'Cola:372']],
  ])('“%s”', (text, expected) => expect(summary(text)).toEqual(expected));

  it('reports words it can’t find instead of guessing', () => {
    const r = describeMeal('a banana and some florbnax');
    expect(r.items).toHaveLength(1);
    expect(r.unknown).toEqual(['florbnax']);
  });
  it('handles empty text', () => expect(describeMeal('   ')).toEqual({ items: [], unknown: [] }));
  it('gives believable totals', () => {
    const kcal = totalMacros(describeMeal('2 eggs and 2 slices of toast with a tbsp of butter').items).kcal;
    expect(kcal).toBeGreaterThan(300);
    expect(kcal).toBeLessThan(500);
  });
});

describe('portions', () => {
  it('offers natural portions', () => {
    const banana = commonFoods().find((c) => c.name === 'Banana')!.parts[0].food;
    expect(portionChoices(banana).map((p) => p.label)).toContain('1 banana');
    expect(describeAmount(banana, 252)).toBe('2 bananas');
    expect(describeAmount(banana, 100)).toBe('100 g');
  });
  it('still resolves foods saved from the older database', () => {
    expect(foodById(173944)?.name).toMatch(/^Bananas/);
  });
});
