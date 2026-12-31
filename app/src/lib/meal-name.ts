import type { MealItem } from './nutrition';

/** "Scrambled eggs, toast & 2 more" */
export function mealNameFor(items: Pick<MealItem, 'name' | 'isHiddenFat' | 'dish'>[]): string {
  const names = [...new Set(items.filter((i) => !i.isHiddenFat).map((i) => (i.dish ?? i.name).trim()).filter(Boolean))];
  if (!names.length) return 'Meal';
  const [first, ...rest] = names;
  if (!rest.length) return first;
  const second = rest[0][0].toLowerCase() + rest[0].slice(1);
  if (rest.length === 1) return `${first} & ${second}`;
  return `${first}, ${second} & ${rest.length - 1} more`;
}
