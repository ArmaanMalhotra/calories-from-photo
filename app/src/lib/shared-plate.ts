/** Starting amounts for foods seen in a photo, which depend on what else is on the plate. */
import beside from '../data/beside.json';
import { besideGrams, foodById, typicalGrams } from './foods';
import { unchecked } from './my-foods';
import type { MealItem } from './nutrition';

/** Whether two or more foods share the plate. Drinks and sauces don't count, and a dish's parts count as one. */
export function shared(items: MealItem[]): boolean {
  return new Set(items.flatMap((i) => i.dish ?? (besideGrams(i.usdaId) ? i.name : []))).size > 1;
}

/** Brings amounts nobody has touched into line with what's on the plate now. Anything chosen stays as it is. */
export function settle(items: MealItem[], before: MealItem[]): MealItem[] {
  const now = shared(items);
  const was = shared(before);
  return items.map((i) => {
    if (!unchecked(i)) return i;
    if (i.dish) {
      // A new food comes with its amount for eating alone; one already there has been through this.
      const scaled = before.includes(i) && was;
      return now === scaled ? i : { ...i, grams: Math.round(now ? i.grams * beside.dish : i.grams / beside.dish) };
    }
    const food = foodById(i.usdaId);
    const grams = food && (now ? besideGrams(i.usdaId) : typicalGrams(food));
    return grams && besideGrams(i.usdaId) ? { ...i, grams } : i;
  });
}
