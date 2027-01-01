/**
 * "My foods": what someone adds themselves. A food from a pack or a menu, a recipe, or a meal they
 * have often. All three are kept as ready-to-log items, so logging one works like any other food.
 */
import { describeAmount, fraction, foodById, typicalGrams, type FoodHit, type Portion } from './foods';
import { CALORIES_ONLY, caloriesOnly, itemMacros, macrosKnown, totalMacros, type MealItem, type MoreNutrients } from './nutrition';

export type MyFoodKind = 'food' | 'recipe' | 'meal';

export interface MyFood {
  id: string;
  kind: MyFoodKind;
  name: string;
  /** What gets logged: one item for a food or recipe, each food for a meal. */
  items: MealItem[];
  /** A recipe's ingredients, and how many servings they make. */
  recipe?: { items: MealItem[]; servings: number };
}

/** Stands in for the weight of "1 serving" when nobody knows it; never shown. */
const UNKNOWN_GRAMS = 500;

export interface FoodForm {
  name: string;
  /** Per serving. */
  kcal: number;
  /** All three null: not known. */
  protein: number | null;
  carbs: number | null;
  fat: number | null;
  grams: number | null;
  more?: MoreNutrients;
}

const per100 = (perServing: number, grams: number) => (perServing / grams) * 100;

function oneServing(name: string, grams: number | null, t: { kcal: number; protein: number | null; carbs: number | null; fat: number | null }, more: MoreNutrients | undefined, sourceLabel: string): MealItem {
  const g = grams ?? UNKNOWN_GRAMS;
  const scaled = more && (Object.fromEntries(Object.entries(more).map(([k, v]) => [k, per100(v, g)])) as MoreNutrients);
  return {
    name,
    grams: g,
    per100: { kcal: per100(t.kcal, g), protein: per100(t.protein ?? 0, g), carbs: per100(t.carbs ?? 0, g), fat: per100(t.fat ?? 0, g) },
    source: 'mine',
    sourceLabel,
    confidence: 'high',
    portions: [{ label: '1 serving', grams: g }],
    ...(t.kcal > 0 && t.protein === null && t.carbs === null && t.fat === null ? { note: CALORIES_ONLY } : null),
    ...(grams ? null : { noWeight: true }),
    ...(scaled && Object.keys(scaled).length ? { more: scaled } : null),
  };
}

/** Calories someone typed or a food we don't know, with nothing else known about it. */
export const justCalories = (name: string, kcal: number): MealItem =>
  oneServing(name, null, { kcal, protein: null, carbs: null, fat: null }, undefined, 'the calories you typed');

export function makeFood(id: string, f: FoodForm): MyFood {
  return { id, kind: 'food', name: f.name, items: [oneServing(f.name, f.grams, f, f.more, 'numbers you entered')] };
}

/** Back to what was typed, for editing. */
export function toForm(food: MyFood): FoodForm {
  const i = food.items[0];
  const m = itemMacros(i);
  const r = (n: number) => Math.round(n * 10) / 10;
  const more = i.more && (Object.fromEntries(Object.entries(i.more).map(([k, v]) => [k, r((v * i.grams) / 100)])) as MoreNutrients);
  const gram = (n: number) => (i.note === CALORIES_ONLY ? null : r(n));
  return { name: food.name, kcal: r(m.kcal), protein: gram(m.protein), carbs: gram(m.carbs), fat: gram(m.fat), grams: i.noWeight ? null : i.grams, more };
}

export function makeRecipe(id: string, name: string, items: MealItem[], servings: number): MyFood {
  const t = totalMacros(items);
  const n = Math.max(1, servings);
  const more = totalMore(items);
  const { none } = macrosKnown({ kcal: t.kcal, kcalOnly: caloriesOnly(items) });
  const each = { kcal: t.kcal / n, protein: none ? null : t.protein / n, carbs: none ? null : t.carbs / n, fat: none ? null : t.fat / n };
  const moreEach = Object.fromEntries(Object.entries(more).map(([k, v]) => [k, v / n])) as MoreNutrients;
  // Cooking changes the weight, so a serving is a share of the pot rather than a number of grams.
  const item = oneServing(name, null, each, moreEach, 'your recipe');
  return { id, kind: 'recipe', name, items: [{ ...item, confidence: 'medium' }], recipe: { items, servings: n } };
}

export function makeMeal(id: string, name: string, items: MealItem[]): MyFood {
  return { id, kind: 'meal', name, items: items.map(({ guess: _g, aiPer100: _a, maybeAlso: _m, ...i }) => i) };
}

export const newId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;

/** Fibre, sugar and sodium per 100 g, from the item or its USDA record. */
export function moreFor(item: MealItem): MoreNutrients {
  if (item.more) return item.more;
  const f = item.source === 'usda' ? foodById(item.usdaId) : null;
  return f && f.fiber !== undefined ? { fiber: f.fiber, sugar: f.sugar, sodiumMg: f.sodiumMg } : {};
}

/** Sums of whatever is known. */
export function totalMore(items: MealItem[]): MoreNutrients {
  const out: MoreNutrients = {};
  for (const i of items) {
    const m = moreFor(i);
    for (const k of ['fiber', 'sugar', 'sodiumMg'] as const) if (m[k] !== undefined) out[k] = (out[k] ?? 0) + (m[k] * i.grams) / 100;
  }
  return out;
}

// ---------- Amounts ----------

/** An item's amount in words: its own servings when it has them, otherwise as USDA measures the food. */
export function itemAmount(item: MealItem): string {
  // Someone who typed grams gets grams back, not "1½ cups, diced".
  if (!item.portions?.length) return item.confidence === 'high' && item.source === 'usda' ? `${Math.round(item.grams)} g` : describeAmount(foodById(item.usdaId), item.grams);
  const same = item.portions.find((p) => Math.abs(p.grams - item.grams) < 0.5);
  if (same) return same.label;
  const unit = item.portions.find((p) => /^1 /.test(p.label));
  if (unit) {
    const n = item.grams / unit.grams;
    const quarter = Math.round(n * 4) / 4;
    const word = unit.label.slice(2);
    const many = (x: number) => (x > 1 && !/s$/.test(word) ? `${word}s` : word);
    if (quarter >= 0.25 && quarter <= 20 && Math.abs(quarter - n) < 0.02) return `${fraction(quarter)} ${many(quarter)}`;
    if (item.noWeight) return `${Math.round(n * 10) / 10} ${many(n)}`;
  }
  return `${Math.round(item.grams)} g`;
}

/** Sizes to offer for an item that brings its own. */
export const itemPortions = (item: MealItem): Portion[] => item.portions ?? [];

// ---------- Search and quick logging ----------

const plain = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

export function myFoodHit(f: MyFood): FoodHit {
  const kcal = Math.round(totalMacros(f.items).kcal);
  return {
    key: `m${f.id}`,
    name: f.name,
    serving: f.kind === 'meal' ? (f.items.length === 1 ? itemAmount(f.items[0]) : `${f.items.length} foods`) : itemAmount(f.items[0]),
    kcal,
    items: () => f.items.map((i) => ({ ...i, ...(f.kind === 'meal' && f.items.length > 1 ? { dish: f.name } : null) })),
  };
}

export function findMine(mine: MyFood[], query: string): FoodHit[] {
  const words = plain(query).split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  return mine
    .filter((f) => {
      const have = plain(f.name).split(/[^a-z0-9]+/);
      return words.every((w) => have.some((h) => h.startsWith(w)));
    })
    .map(myFoodHit);
}

export interface PastMeal {
  id: number;
  name: string;
  day: string;
  eatenAt: string;
  kcal: number;
}
export type Quick = { key: string; name: string; kcal: number } & ({ mealId: number } | { mine: MyFood });

/**
 * One-tap suggestions for now: meals had at least twice around this time in the last month, and saved
 * meals. Anything already logged today is left out.
 */
export function quickMeals(past: PastMeal[], mine: MyFood[], today: string, now = new Date(), limit = 6): Quick[] {
  const minutes = (d: Date) => d.getHours() * 60 + d.getMinutes();
  const at = minutes(now);
  const near = (iso: string) => {
    const gap = Math.abs(minutes(new Date(iso)) - at);
    return Math.min(gap, 1440 - gap) <= 150;
  };
  const since = now.getTime() - 30 * 86400000;
  const done = new Set(past.filter((m) => m.day === today).map((m) => m.name));
  const seen = new Map<string, { times: number; last: PastMeal }>();
  for (const m of past) {
    if (done.has(m.name) || new Date(m.eatenAt).getTime() < since || !near(m.eatenAt)) continue;
    const s = seen.get(m.name);
    seen.set(m.name, { times: (s?.times ?? 0) + 1, last: s && s.last.eatenAt > m.eatenAt ? s.last : m });
  }
  const saved = new Set(mine.map((f) => f.name));
  const usual: Quick[] = [...seen.values()]
    .filter((s) => s.times >= 2 && !saved.has(s.last.name))
    .sort((a, b) => b.times - a.times || b.last.eatenAt.localeCompare(a.last.eatenAt))
    .map(({ last }) => ({ key: `p${last.id}`, name: last.name, kcal: Math.round(last.kcal), mealId: last.id }));
  const favourites: Quick[] = mine
    .filter((f) => !done.has(f.name))
    .sort((a, b) => (seen.get(b.name)?.times ?? 0) - (seen.get(a.name)?.times ?? 0))
    .map((f) => ({ key: `m${f.id}`, name: f.name, kcal: Math.round(totalMacros(f.items).kcal), mine: f }));
  return [...favourites.slice(0, limit - Math.min(2, usual.length)), ...usual].slice(0, limit);
}

/** Someone who had 150 g of rice last time probably has about that again. Keyed by USDA id. */
export type LastAmounts = Record<number, number>;

/** Swaps a typical serving for the amount this person had last time, and says so. */
export function withLastAmount(items: MealItem[], last: LastAmounts): MealItem[] {
  if (items.length !== 1) return items;
  const [i] = items;
  const food = foodById(i.usdaId);
  const grams = i.usdaId === undefined ? undefined : last[i.usdaId];
  if (!food || !grams || grams === i.grams || Math.abs(i.grams - typicalGrams(food)) > 1) return items;
  return [{ ...i, grams, note: LAST_TIME }];
}
export const LAST_TIME = 'The amount you had last time.';
/** On a food read from a photo, until someone says how much there was. */
export const PHOTO_NOTE = 'A usual serving. The photo can’t show how much there was.';
/** Whether the amount is still the app's own guess at a food in a photo, which nobody has looked at. */
export const unchecked = (i: Pick<MealItem, 'note' | 'confidence'>) => i.note === PHOTO_NOTE && i.confidence === 'low';

/** A search result that starts from last time's amount. */
export function withUsualAmount(hit: FoodHit, last: LastAmounts): FoodHit {
  const usual = hit.items();
  const items = withLastAmount(usual, last);
  if (items === usual) return hit;
  return { ...hit, serving: `${itemAmount(items[0])}, like last time`, kcal: Math.round(totalMacros(items).kcal), items: () => items };
}
