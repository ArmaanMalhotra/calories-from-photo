/**
 * Reading a photographed nutrition label (Nutrition Facts panel / EU nutrition table).
 * Labels are printed facts, so this is far more accurate than estimating a plate of food.
 */
import type { MealItem } from '../nutrition';
import { LABEL_PROMPT, LABEL_SCHEMA } from './label-schema';
import { AiError, callProvider, type ProviderId, type TaskSpec } from './providers';

export { LABEL_PROMPT, LABEL_SCHEMA };

export interface LabelReading {
  isLabel: boolean;
  productName: string;
  /** Grams (or ml) per serving as printed; 0 if the label doesn't say. */
  servingGrams: number;
  servingDescription: string;
  /** Values per serving as printed. */
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
  /** True if the label only gives values per 100 g / 100 ml (common in the EU). */
  per100Only: boolean;
}

export const LABEL_TASK: TaskSpec = { name: 'nutrition_label', system: LABEL_PROMPT, schema: LABEL_SCHEMA };

const clamp = (v: unknown, max: number) => {
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? Math.min(max, Math.max(0, n)) : 0;
};

export function parseLabel(text: string): LabelReading {
  let raw: any;
  try {
    raw = JSON.parse(text);
  } catch {
    const m = text.match(/\{[\s\S]*\}/);
    if (!m) throw new AiError('The AI’s answer couldn’t be read. Please try again.', 'bad_output');
    raw = JSON.parse(m[0]);
  }
  return {
    isLabel: raw?.isLabel !== false,
    productName: typeof raw?.productName === 'string' && raw.productName.trim() ? raw.productName.trim() : 'Packaged food',
    servingGrams: clamp(raw?.servingGrams, 2000),
    servingDescription: typeof raw?.servingDescription === 'string' ? raw.servingDescription : '',
    kcal: clamp(raw?.kcal, 5000),
    protein: clamp(raw?.protein, 500),
    carbs: clamp(raw?.carbs, 500),
    fat: clamp(raw?.fat, 500),
    per100Only: raw?.per100Only === true,
  };
}

/**
 * Converts a label reading into a MealItem for `servings` servings.
 * If the serving weight is unknown, 1 serving is modelled as "100 g" so the maths still works.
 */
export function labelToItem(r: LabelReading, servings: number): MealItem {
  const servingGrams = r.per100Only ? 100 : r.servingGrams > 0 ? r.servingGrams : 100;
  const factor = 100 / servingGrams;
  return {
    name: r.productName,
    grams: Math.round(servingGrams * servings),
    per100: { kcal: r.kcal * factor, protein: r.protein * factor, carbs: r.carbs * factor, fat: r.fat * factor },
    source: 'label',
    sourceLabel: r.servingDescription ? `serving: ${r.servingDescription}` : undefined,
    confidence: 'high',
  };
}

export async function readLabel(opts: {
  provider: ProviderId;
  model: string;
  apiKey: string;
  imageBase64: string;
}): Promise<LabelReading> {
  const text = await callProvider(
    opts.provider,
    opts.model,
    opts.apiKey,
    { imageBase64: opts.imageBase64, userText: 'Read this nutrition label.' },
    LABEL_TASK
  );
  const r = parseLabel(text);
  if (!r.isLabel || (r.kcal === 0 && r.protein === 0 && r.carbs === 0 && r.fat === 0)) {
    throw new AiError('Couldn’t find a nutrition label in this photo. Get the whole panel in frame, in good light.', 'bad_output');
  }
  return r;
}
