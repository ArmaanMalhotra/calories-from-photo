import { itemMacros, kcalRange, totalMacros, type MealItem } from '../nutrition';

const rice: MealItem = {
  name: 'Rice',
  grams: 200,
  per100: { kcal: 130, protein: 2.7, carbs: 28.2, fat: 0.3 },
  source: 'usda',
  confidence: 'high',
};
const oil: MealItem = {
  name: 'Olive oil',
  grams: 10,
  per100: { kcal: 884, protein: 0, carbs: 0, fat: 100 },
  source: 'usda',
  confidence: 'low',
};

describe('nutrition maths', () => {
  it('scales per-100g values by grams', () => {
    const m = itemMacros(rice);
    expect(m.kcal).toBe(260);
    expect(m.carbs).toBeCloseTo(56.4);
  });

  it('treats negative grams as zero', () => {
    expect(itemMacros({ ...rice, grams: -50 }).kcal).toBe(0);
  });

  it('totals a meal', () => {
    const t = totalMacros([rice, oil]);
    expect(t.kcal).toBeCloseTo(260 + 88.4);
    expect(t.fat).toBeCloseTo(0.6 + 10);
  });

  it('gives a wider range for low-confidence items', () => {
    const r = kcalRange([rice, oil]);
    // rice by weight −30% to +45% (182–377), oil −70% to +65% (26.5–145.9)
    expect(r.low).toBeCloseTo(182 + 26.52, 1);
    expect(r.high).toBeCloseTo(377 + 145.86, 1);
    // numbers from a pack ±15%
    expect(kcalRange([{ ...rice, source: 'barcode' }]).high).toBeCloseTo(299, 1);
  });
});
