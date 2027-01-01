/**
 * Pure nutrition maths: per-item macros, meal totals, and honest uncertainty ranges.
 */

export interface Macros {
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
}

/** Per 100 g. Missing means unknown, not zero. */
export interface MoreNutrients {
  fiber?: number;
  sugar?: number;
  sodiumMg?: number;
}

export type Confidence = 'high' | 'medium' | 'low';

export interface MealItem {
  name: string;
  grams: number;
  /** Nutrients per 100 g. */
  per100: Macros;
  /**
   * Where per100 came from: the USDA database, the AI's own estimate,
   * a scanned barcode (Open Food Facts), a photographed nutrition label, or the person's own food.
   */
  source: 'usda' | 'ai' | 'barcode' | 'label' | 'mine';
  /** Human-readable source detail for barcode/label items, e.g. "Nutella (Ferrero)". */
  sourceLabel?: string;
  /** Fibre, sugar and sodium per 100 g, where the source gives them. USDA foods are looked up instead. */
  more?: MoreNutrients;
  /** The item's own serving sizes, the usual one first. USDA foods use USDA's. */
  portions?: { label: string; grams: number }[];
  /** Only servings are known (a recipe, a menu item), so `grams` is a stand-in and isn't shown. */
  noWeight?: boolean;
  usdaId?: number;
  usdaName?: string;
  /** Text used to search USDA (kept so the user can re-match). */
  usdaSearch?: string;
  confidence: Confidence;
  /** e.g. "Assumed cooked in oil" */
  note?: string;
  /** Hidden cooking fat/sauce the AI added because it's commonly present. */
  isHiddenFat?: boolean;
  /** The AI's own per-100 g estimate, kept so the user can switch back from a USDA match (not stored). */
  aiPer100?: Macros;
  /** Set while reviewing a photo: this item came from the chosen guess, so another guess replaces it (not stored). */
  guess?: boolean;
  /** The dish this is part of, e.g. "Avocado toast" for its bread and avocado. */
  dish?: string;
  /**
   * The photo may show more than was counted, and nobody has said yet: the names of the foods it seemed to show.
   * Kept on a meal's first food, so the meal still says so later.
   */
  maybeAlso?: string[];
}

/** The note on anything whose protein, carbs and fat aren't known. Their zeros are never shown as amounts. */
export const CALORIES_ONLY = 'Only the calories are known, not the protein, carbs or fat.';

export const ZERO: Macros = { kcal: 0, protein: 0, carbs: 0, fat: 0 };

/**
 * How far the truth can be below and above what's counted, as a fraction of the item's calories.
 * From 80 weighed plates with every food named, as what held for four plates in five: with "low", a usual serving
 * nobody has checked, the real calories were 37–189% of what was counted, and with the exact weights 73–147%. "medium", a count
 * or a chosen size, hasn't been measured and is given the same as a weight. "high" here is for numbers from a pack.
 */
export const UNCERTAINTY: Record<Confidence, { below: number; above: number }> = {
  high: { below: 0.15, above: 0.15 },
  medium: { below: 0.3, above: 0.45 },
  low: { below: 0.65, above: 0.9 },
};

export function itemMacros(item: Pick<MealItem, 'grams' | 'per100'>): Macros {
  const f = Math.max(0, item.grams) / 100;
  return {
    kcal: item.per100.kcal * f,
    protein: item.per100.protein * f,
    carbs: item.per100.carbs * f,
    fat: item.per100.fat * f,
  };
}

/** How many of these calories come from foods whose protein, carbs and fat aren't known. */
export const caloriesOnly = (items: Pick<MealItem, 'grams' | 'per100' | 'note'>[]): number =>
  Math.round(items.reduce((sum, i) => sum + (i.note === CALORIES_ONLY ? itemMacros(i).kcal : 0), 0));

/** What to say about protein, carbs and fat when some or all of them aren't known. */
export function macrosKnown(t: { kcal: number; kcalOnly: number }): { all: boolean; none: boolean; text: string } {
  const none = t.kcalOnly > 0 && t.kcalOnly >= Math.round(t.kcal) - 1;
  return { all: t.kcalOnly <= 0, none, text: none ? 'Protein, carbs and fat not known' : t.kcalOnly > 0 ? `Protein, carbs and fat leave out ${Math.round(t.kcalOnly).toLocaleString()} kcal where they aren’t known.` : '' };
}

/** Marks a meal as possibly showing more than was counted, or (with null) as complete. */
export const withMaybeAlso = (items: MealItem[], names: string[] | null): MealItem[] =>
  items.map(({ maybeAlso: _, ...i }, at) => (names && at === 0 ? { ...i, maybeAlso: names } : i));

/** The unanswered foods of a meal, or null when it's complete. */
export const maybeAlsoOf = (items: Pick<MealItem, 'maybeAlso'>[]): string[] | null => {
  const open = items.filter((i) => i.maybeAlso);
  return open.length ? open.flatMap((i) => i.maybeAlso!) : null;
};

export function addMacros(a: Macros, b: Macros): Macros {
  return { kcal: a.kcal + b.kcal, protein: a.protein + b.protein, carbs: a.carbs + b.carbs, fat: a.fat + b.fat };
}

export function totalMacros(items: Pick<MealItem, 'grams' | 'per100'>[]): Macros {
  return items.reduce((acc, it) => addMacros(acc, itemMacros(it)), ZERO);
}

/** Low/high calorie bounds for a meal. Errors tend to point the same way, so they add up. */
export function kcalRange(items: Pick<MealItem, 'grams' | 'per100' | 'confidence' | 'source'>[]): { low: number; high: number } {
  let low = 0;
  let high = 0;
  for (const it of items) {
    const kcal = itemMacros(it).kcal;
    // A typed weight is exact, but the food and how it was cooked still vary.
    const level = it.confidence === 'high' && (it.source === 'usda' || it.source === 'ai') ? 'medium' : it.confidence;
    const u = UNCERTAINTY[level] ?? UNCERTAINTY.medium;
    low += kcal * (1 - u.below);
    high += kcal * (1 + u.above);
  }
  return { low, high };
}

export function roundMacros(m: Macros): Macros {
  return {
    kcal: Math.round(m.kcal),
    protein: Math.round(m.protein),
    carbs: Math.round(m.carbs),
    fat: Math.round(m.fat),
  };
}

/** More than this in one meal is worth a second look; more than the second is a slip, and isn't saved. */
const ASK_KCAL = 4000;
export const MAX_KCAL = 10000;
const MAX_GRAMS = 10000;

/** What's wrong with a meal's amounts, if anything. `stop`: it can't be saved like this, wherever it came from. */
export function mealProblem(items: Pick<MealItem, 'name' | 'grams' | 'per100' | 'noWeight'>[]): { stop: boolean; text: string } | null {
  const { kcal } = totalMacros(items);
  const said = (n: number) => Math.round(n).toLocaleString();
  if (!Number.isFinite(kcal) || items.some((i) => !Number.isFinite(i.grams) || i.grams < 0)) return { stop: true, text: 'One of the amounts isn’t a number. Please check them.' };
  if (kcal > MAX_KCAL) return { stop: true, text: `That comes to ${said(kcal)} kcal, more than anyone eats in a day. Check the amounts.` };
  const heavy = items.find((i) => i.grams > MAX_GRAMS && !i.noWeight);
  if (heavy) return { stop: true, text: `${said(heavy.grams / 1000)} kg of ${heavy.name.toLowerCase()} is more than anyone eats in a day. Check the amount.` };
  if (kcal > ASK_KCAL) return { stop: false, text: `That comes to ${said(kcal)} kcal, about two days’ food. Is that right?` };
  return null;
}

/** Sanity check: calories implied by macros (4/4/9 kcal per gram). */
export function kcalFromMacros(m: Omit<Macros, 'kcal'>): number {
  return m.protein * 4 + m.carbs * 4 + m.fat * 9;
}
