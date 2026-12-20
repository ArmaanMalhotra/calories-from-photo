import { bestMatch, searchFoods, stem, tokenize } from '../usda';

describe('tokenizing', () => {
  it('stems simple plurals', () => {
    expect(stem('bananas')).toBe('banana');
    expect(stem('tomatoes')).toBe('tomato');
    expect(stem('berries')).toBe('berry');
    expect(stem('apples')).toBe('apple');
    expect(stem('glass')).toBe('glass');
  });

  it('drops punctuation and filler words', () => {
    expect(tokenize('Rice, white, cooked (with salt)')).toEqual(['rice', 'white', 'cooked', 'salt']);
  });
});

describe('USDA search', () => {
  // The kind of search words the AI is asked to produce.
  const cases: [string, RegExp, number, number][] = [
    // query, expected name pattern, kcal/100g min, max
    ['Rice white cooked', /^Rice, white/i, 110, 150],
    ['Banana raw', /^Bananas, raw/i, 85, 95],
    ['Chicken breast roasted', /^Chicken.*breast/i, 140, 200],
    ['Egg whole fried', /^Egg, whole, cooked, fried/i, 180, 210],
    ['Oil olive', /^Oil, olive/i, 880, 890],
    ['Broccoli cooked', /^Broccoli/i, 20, 45],
    ['Avocado raw', /^Avocados, raw/i, 150, 170],
    ['Butter salted', /^Butter/i, 700, 750],
    ['Salmon cooked', /salmon/i, 120, 250],
    ['Bread whole wheat', /^Bread, whole-wheat/i, 220, 280],
    ['Milk', /^Milk, whole/i, 55, 65],
    ['Apple raw', /^Apples, raw/i, 45, 60],
    ['Orange juice', /^Orange juice/i, 40, 55],
    ['Ketchup', /^Catsup/i, 90, 120],
    ['Spinach raw', /^Spinach, raw/i, 20, 25],
    ['Egg scrambled', /^Egg, whole, cooked, scrambled/i, 140, 160],
  ];

  it.each(cases)('“%s” finds a sensible food', (query, pattern, min, max) => {
    const match = bestMatch(query);
    expect(match).not.toBeNull();
    expect(match!.food.name).toMatch(pattern);
    expect(match!.food.per100.kcal).toBeGreaterThanOrEqual(min);
    expect(match!.food.per100.kcal).toBeLessThanOrEqual(max);
  });

  it('returns nothing for gibberish', () => {
    expect(bestMatch('qwerty zxcv')).toBeNull();
    expect(searchFoods('')).toEqual([]);
  });
});
