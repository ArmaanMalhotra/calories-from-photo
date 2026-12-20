import { applyFollowUps, toMealItem } from '../ai/pipeline';
import { parseMealAnalysis, type AiFollowUp, type AiOption } from '../ai/schema';

const aiRice = {
  name: 'White rice',
  usdaSearch: 'Rice white cooked',
  grams: 180,
  confidence: 'medium' as const,
  isHiddenFat: false,
  kcalPer100g: 140,
  proteinPer100g: 3,
  carbsPer100g: 30,
  fatPer100g: 0.5,
  note: '',
};

describe('parseMealAnalysis', () => {
  it('parses valid output', () => {
    const r = parseMealAnalysis(JSON.stringify({ isFood: true, mealName: 'Rice bowl', items: [aiRice], followUps: [] }));
    expect(r.isFood).toBe(true);
    expect(r.items[0].grams).toBe(180);
  });

  it('recovers JSON wrapped in a code fence', () => {
    const text = '```json\n' + JSON.stringify({ isFood: true, mealName: 'x', items: [aiRice], followUps: [] }) + '\n```';
    expect(parseMealAnalysis(text).items).toHaveLength(1);
  });

  it('clamps absurd numbers and fixes bad enums', () => {
    const r = parseMealAnalysis(
      JSON.stringify({ isFood: true, mealName: '', items: [{ ...aiRice, grams: 99999, confidence: 'certain', kcalPer100g: -5 }], followUps: [] })
    );
    expect(r.items[0].grams).toBe(3000);
    expect(r.items[0].confidence).toBe('medium');
    expect(r.items[0].kcalPer100g).toBe(0);
    expect(r.mealName).toBe('White rice');
  });

  it('treats an empty item list as not food', () => {
    expect(parseMealAnalysis(JSON.stringify({ isFood: true, mealName: '', items: [], followUps: [] })).isFood).toBe(false);
  });

  it('throws on non-JSON', () => {
    expect(() => parseMealAnalysis('I cannot help with that')).toThrow();
  });
});

describe('toMealItem', () => {
  it('uses USDA nutrients when there is a confident match', () => {
    const item = toMealItem(aiRice);
    expect(item.source).toBe('usda');
    expect(item.usdaName).toMatch(/^Rice, white/);
    expect(item.aiPer100?.kcal).toBe(140);
  });

  it('keeps the AI estimate when there is no match', () => {
    const item = toMealItem({ ...aiRice, name: 'Grandma’s special stew', usdaSearch: 'zzzz special' });
    expect(item.source).toBe('ai');
    expect(item.per100.kcal).toBe(140);
  });

  it('keeps the AI estimate when USDA disagrees wildly (likely a wrong match)', () => {
    const item = toMealItem({ ...aiRice, kcalPer100g: 20 }); // rice is ~130; 20 is >2.5× off
    expect(item.source).toBe('ai');
  });
});

describe('applyFollowUps', () => {
  const items = [toMealItem(aiRice), toMealItem({ ...aiRice, name: 'Chicken', usdaSearch: 'Chicken breast roasted', grams: 120, kcalPer100g: 165 })];
  const opt = (o: Partial<AiOption>): AiOption => ({
    label: 'x', effect: 'none', itemName: '', factor: 1, grams: 0, usdaSearch: '',
    kcalPer100g: 0, proteinPer100g: 0, carbsPer100g: 0, fatPer100g: 0, ...o,
  });
  const followUps: AiFollowUp[] = [
    {
      question: 'Cooked in oil?',
      options: [
        opt({ label: 'No' }),
        opt({ label: 'Yes, 1 tbsp', effect: 'add_item', itemName: 'Olive oil', grams: 14, usdaSearch: 'Oil olive', kcalPer100g: 884, fatPer100g: 100 }),
      ],
    },
    {
      question: 'How much did you eat?',
      options: [opt({ label: 'All' }), opt({ label: 'Half', effect: 'scale_all', factor: 0.5 }), opt({ label: 'No rice', effect: 'remove_item', itemName: 'white rice' })],
    },
  ];

  it('does nothing for "none" answers', () => {
    expect(applyFollowUps(items, followUps, [0, 0])).toEqual(items);
  });

  it('adds an item, then scales everything', () => {
    const out = applyFollowUps(items, followUps, [1, 1]);
    expect(out).toHaveLength(3);
    expect(out[2].name).toBe('Olive oil');
    expect(out[2].source).toBe('usda');
    expect(out[2].grams).toBe(7); // 14 g halved
    expect(out[0].grams).toBe(90);
  });

  it('removes an item by name, case-insensitively', () => {
    const out = applyFollowUps(items, followUps, [0, 2]);
    expect(out.map((i) => i.name)).toEqual(['Chicken']);
  });

  it('does not mutate the input', () => {
    applyFollowUps(items, followUps, [1, 1]);
    expect(items[0].grams).toBe(180);
  });
});
