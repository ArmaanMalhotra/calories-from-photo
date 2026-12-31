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
}

export const ZERO: Macros = { kcal: 0, protein: 0, carbs: 0, fat: 0 };

/**
 * Typical error for each confidence level, as a fraction of the item's calories.
 * Based on published error rates for AI photo estimates (25–40% typical).
 */
export const UNCERTAINTY: Record<Confidence, number> = { high: 0.15, medium: 0.3, low: 0.45 };

export function itemMacros(item: Pick<MealItem, 'grams' | 'per100'>): Macros {
  const f = Math.max(0, item.grams) / 100;
  return {
    kcal: item.per100.kcal * f,
    protein: item.per100.protein * f,
    carbs: item.per100.carbs * f,
    fat: item.per100.fat * f,
  };
}

export function addMacros(a: Macros, b: Macros): Macros {
  return { kcal: a.kcal + b.kcal, protein: a.protein + b.protein, carbs: a.carbs + b.carbs, fat: a.fat + b.fat };
}

export function totalMacros(items: Pick<MealItem, 'grams' | 'per100'>[]): Macros {
  return items.reduce((acc, it) => addMacros(acc, itemMacros(it)), ZERO);
}

/** Low/high calorie bounds for a meal. Errors tend to point the same way, so they add up. */
export function kcalRange(items: Pick<MealItem, 'grams' | 'per100' | 'confidence'>[]): { low: number; high: number } {
  let low = 0;
  let high = 0;
  for (const it of items) {
    const kcal = itemMacros(it).kcal;
    const u = UNCERTAINTY[it.confidence] ?? UNCERTAINTY.medium;
    low += kcal * (1 - u);
    high += kcal * (1 + u);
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

/** Sanity check: calories implied by macros (4/4/9 kcal per gram). */
export function kcalFromMacros(m: Omit<Macros, 'kcal'>): number {
  return m.protein * 4 + m.carbs * 4 + m.fat * 9;
}
