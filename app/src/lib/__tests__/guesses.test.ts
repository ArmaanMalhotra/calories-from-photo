import foodsData from '@/data/foods.json';

import vectors from '../../../public/recogniser/foods.json';
import { toGuesses } from '../guesses';
import { commonFoods, commonItems } from '../foods';
import { mealNameFor } from '../meal-name';

describe('photo guesses', () => {
  it('has a vector for exactly the foods marked recognisable', () => {
    const wanted = foodsData.common.filter((c) => c[3]).map((c) => c[0]);
    expect(vectors.labels.filter((l) => !l.startsWith('!'))).toEqual(wanted);
    expect(atob(vectors.vectors).length).toBe(vectors.labels.length * vectors.dims);
    expect(vectors.scale).toHaveLength(vectors.dims);
  });

  it('turns scores into foods, best first', () => {
    const r = toGuesses([
      { label: 'Croissant', score: 0.14 },
      { label: '!a room', score: 0.11 },
      { label: 'Bagel', score: 0.1 },
    ]);
    expect(r.guesses.map((g) => g.name)).toEqual(['Croissant', 'Bagel']);
    expect(r.sure).toBe(true);
  });

  it('is unsure when the first two are close', () => {
    expect(toGuesses([{ label: 'Croissant', score: 0.14 }, { label: 'Bagel', score: 0.135 }]).sure).toBe(false);
  });

  it('says so when the photo isn’t food', () => {
    expect(toGuesses([{ label: '!a pet dog', score: 0.2 }, { label: 'Hot dog', score: 0.1 }]).guesses).toEqual([]);
    expect(toGuesses([]).guesses).toEqual([]);
  });

  it('every guess can be logged', () => {
    expect(commonFoods().every((c) => c.parts.every((p) => p.food.per100.kcal >= 0))).toBe(true);
  });
});

describe('mealNameFor', () => {
  const n = (...names: string[]) => mealNameFor(names.map((name) => ({ name })));
  it.each([
    [n(), 'Meal'],
    [n('Egg'), 'Egg'],
    [n('Egg', 'Toast'), 'Egg & toast'],
    [n('Egg', 'Toast', 'Butter', 'Black coffee'), 'Egg, toast & 2 more'],
    [n('Egg', 'Egg'), 'Egg'],
    [mealNameFor(commonItems(commonFoods().find((c) => c.name === 'Greek salad')!)), 'Greek salad'],
  ])('%s', (got, want) => expect(got).toBe(want));
});
