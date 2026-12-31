import { describeMeal } from '../describe';
import { commonFoods, commonItems, describeAmount, findFoods, foodById, portionChoices, sizesFor, sizeSource } from '../foods';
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

describe('plates and bowls', () => {
  const dish = (name: string) => commonFoods().find((c) => c.name === name)!;
  const food = (name: string) => dish(name).parts[0].food;

  it('starts a photographed dish at a plate, not USDA’s single cup', () => {
    const padThai = commonItems(dish('Pad Thai'))[0];
    expect(padThai.grams).toBe(297);
    expect(describeAmount(food('Pad Thai'), 297)).toBe('1 plate');
    expect(describeAmount(food('Pad Thai'), 393)).toBe('Big plate');
    expect(sizesFor(food('Pad Thai')).map((s) => `${s.label} ${s.grams}`)).toEqual(['Small 210', 'Plate 297', 'Big 393', 'Restaurant 604']);
    expect(portionChoices(food('Pad Thai'))[0]).toEqual({ label: '1 cup', grams: 200 });
  });
  it('says where each size comes from', () => {
    expect(sizeSource(food('Pad Thai'), 297)).toMatch(/national survey/);
    expect(sizeSource(food('Pad Thai'), 604)).toMatch(/37 restaurant servings of a similar dish/);
    expect(sizeSource(food('Lasagna'), 457)).toMatch(/24 restaurant servings weighed/);
    expect(sizeSource(food('Banana'), 126)).toMatch(/USDA/);
    expect(sizeSource(food('Pad Thai'), 333)).toBe('');
  });
  it('keeps sizes in order for every food', () => {
    for (const c of commonFoods()) {
      const s = c.parts[0].food.sizes;
      if (s) expect([c.name, s.small < s.typical && s.typical < s.large]).toEqual([c.name, true]);
    }
  });
  it('leaves sides and foods counted in pieces alone', () => {
    expect(food('Pasta salad').sizes).toBeUndefined();
    expect(food('Meatballs').sizes).toBeUndefined();
    expect(food('White rice').sizes?.word).toBe('serving');
  });
  it.each([
    ['a cup of pad thai', 200],
    ['a plate of pad thai', 297],
    ['2 plates of pad thai', 594],
    ['large pad thai', 393],
    ['a small bowl of ramen', 322],
    ['pad thai 250g', 250],
  ])('“%s” → %i g', (text, grams) => expect(describeMeal(text).items.map((i) => i.grams)).toEqual([grams]));
});
