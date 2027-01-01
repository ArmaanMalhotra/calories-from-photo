/** Scores typed meals against phrases with known foods and sensible calorie ranges. See docs/ACCURACY.md. */
import { itemMacros, type MealItem } from '../../src/lib/nutrition';

export interface Phrase {
  phrase: string;
  /** One list per food that should be there; any of its words in an item's name will do. */
  foods: string[][];
  kcal: [number, number];
  ambiguous?: boolean;
}

export type Verdict = 'right' | 'foods' | 'calories';

/** Right means every food is there, nothing else is, and the calories are in range. */
export function judge(p: Phrase, items: MealItem[]): { verdict: Verdict; kcal: number; names: string } {
  const text = (i: MealItem) => `${i.name} ${i.dish ?? ''} ${i.usdaName ?? ''}`.toLowerCase();
  const is = (i: MealItem, food: string[]) => food.some((w) => text(i).includes(w.toLowerCase()));
  const kcal = Math.round(items.reduce((s, i) => s + itemMacros(i).kcal, 0));
  const foods = p.foods.every((f) => items.some((i) => is(i, f))) && items.every((i) => p.foods.some((f) => is(i, f)));
  const verdict = !foods ? 'foods' : kcal < p.kcal[0] || kcal > p.kcal[1] ? 'calories' : 'right';
  return { verdict, kcal, names: items.map((i) => `${i.name} ${Math.round(i.grams)}g`).join(' + ') };
}
