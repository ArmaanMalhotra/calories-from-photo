import { besideGrams, commonFoods, commonItems, sizesFor, typicalGrams } from '../foods';
import { PHOTO_NOTE } from '../my-foods';
import { settle, shared } from '../shared-plate';

const seen = (name: string) => commonItems(commonFoods().find((c) => c.name === name)!, 1, 'low', PHOTO_NOTE);
const food = (name: string) => commonFoods().find((c) => c.name === name)!.parts[0].food;

describe('starting amounts on a shared plate', () => {
  it('start lower beside other foods, and go back when a food is on its own again', () => {
    const fish = seen('Grilled salmon');
    const both = settle([...fish, ...seen('White rice')], fish);
    expect(both.map((i) => i.grams)).toEqual([besideGrams(food('Grilled salmon').fdcId), besideGrams(food('White rice').fdcId)]);
    expect(both[1].grams).toBeLessThan(typicalGrams(food('White rice')));
    expect(settle([both[1]], both)[0].grams).toBe(typicalGrams(food('White rice')));
  });

  it('leave alone what someone chose, and the amount they had last time', () => {
    const [fish] = seen('Grilled salmon');
    const chosen = { ...fish, grams: 222, confidence: 'medium' as const };
    const last = { ...fish, grams: 111, note: 'The amount you had last time.' };
    const all = settle([chosen, last, ...seen('White rice')], [chosen, last]);
    expect(all.slice(0, 2).map((i) => i.grams)).toEqual([222, 111]);
  });

  it('don’t count a drink or a sauce as sharing the plate', () => {
    expect(shared([...seen('Grilled salmon'), ...seen('Black coffee')])).toBe(false);
    expect(shared([...seen('Grilled salmon'), ...seen('White rice')])).toBe(true);
  });

  it('scale a dish made of parts once, however often the plate changes', () => {
    const salad = seen('Caesar salad');
    expect(shared(salad)).toBe(false);
    const a = settle([...salad, ...seen('White rice')], salad);
    const b = settle([...a, ...seen('Grilled salmon')], a);
    expect(b.slice(0, salad.length)).toEqual(a.slice(0, salad.length));
    expect(a[0].grams).toBeLessThan(salad[0].grams);
    const c = settle(b.slice(0, salad.length), b);
    c.forEach((i, k) => expect(Math.abs(i.grams - salad[k].grams)).toBeLessThanOrEqual(1));
  });

  it('offer "A little" below small, smallest first', () => {
    for (const name of ['White rice', 'Broccoli', 'Pad Thai', 'Egg'])
      for (const usual of [undefined, besideGrams(food(name).fdcId)]) {
        const sizes = sizesFor(food(name), usual);
        expect(sizes[0].label).toBe('A little');
        expect(sizes.map((s) => s.grams)).toEqual([...sizes.map((s) => s.grams)].sort((a, b) => a - b));
      }
  });
});
