/**
 * The JSON shape every AI provider must return, plus the prompt that asks for it.
 *
 * Schema rules (so the same schema works on Gemini, Claude and OpenAI strict mode):
 * every object lists all its properties in `required` and sets
 * `additionalProperties: false`; no min/max/length constraints.
 *
 * No imports on purpose: the free AI server (../../../../worker) reuses this file.
 */

export interface AiItem {
  name: string;
  usdaSearch: string;
  grams: number;
  confidence: 'high' | 'medium' | 'low';
  isHiddenFat: boolean;
  kcalPer100g: number;
  proteinPer100g: number;
  carbsPer100g: number;
  fatPer100g: number;
  note: string;
}

export type AiEffect = 'none' | 'add_item' | 'scale_item' | 'scale_all' | 'remove_item';

export interface AiOption {
  label: string;
  effect: AiEffect;
  /** Item name to scale/remove (must match an item), or the name of the item to add. */
  itemName: string;
  /** Multiplier for scale effects (e.g. 0.5 = ate half). */
  factor: number;
  /** For add_item: */
  grams: number;
  usdaSearch: string;
  kcalPer100g: number;
  proteinPer100g: number;
  carbsPer100g: number;
  fatPer100g: number;
}

export interface AiFollowUp {
  question: string;
  options: AiOption[];
}

export interface AiMealAnalysis {
  isFood: boolean;
  mealName: string;
  items: AiItem[];
  followUps: AiFollowUp[];
}

const num = { type: 'number' } as const;
const str = { type: 'string' } as const;

const itemSchema = {
  type: 'object',
  properties: {
    name: { ...str, description: 'Short, friendly name, e.g. "Grilled chicken breast".' },
    usdaSearch: {
      ...str,
      description:
        'Search words in USDA FoodData Central style: main food first, then form and preparation, e.g. "Chicken breast roasted", "Rice white cooked", "Oil olive".',
    },
    grams: { ...num, description: 'Estimated weight in grams of the portion visible (as eaten, cooked weight).' },
    confidence: { type: 'string', enum: ['high', 'medium', 'low'] },
    isHiddenFat: { type: 'boolean', description: 'True for cooking oil, butter, dressing or sauce that is likely present but hard to see.' },
    kcalPer100g: num,
    proteinPer100g: num,
    carbsPer100g: num,
    fatPer100g: num,
    note: { ...str, description: 'One short assumption you made, or empty string.' },
  },
  required: [
    'name', 'usdaSearch', 'grams', 'confidence', 'isHiddenFat',
    'kcalPer100g', 'proteinPer100g', 'carbsPer100g', 'fatPer100g', 'note',
  ],
  additionalProperties: false,
} as const;

const optionSchema = {
  type: 'object',
  properties: {
    label: { ...str, description: 'Short answer text shown on a button, e.g. "Yes, about 1 tbsp".' },
    effect: { type: 'string', enum: ['none', 'add_item', 'scale_item', 'scale_all', 'remove_item'] },
    itemName: { ...str, description: 'For scale_item/remove_item: exact name of an item above. For add_item: name of the new item. Otherwise empty.' },
    factor: { ...num, description: 'For scale_item/scale_all: multiplier, e.g. 0.5 or 1.5. Otherwise 1.' },
    grams: { ...num, description: 'For add_item: grams to add. Otherwise 0.' },
    usdaSearch: { ...str, description: 'For add_item: USDA-style search words. Otherwise empty.' },
    kcalPer100g: num,
    proteinPer100g: num,
    carbsPer100g: num,
    fatPer100g: num,
  },
  required: [
    'label', 'effect', 'itemName', 'factor', 'grams', 'usdaSearch',
    'kcalPer100g', 'proteinPer100g', 'carbsPer100g', 'fatPer100g',
  ],
  additionalProperties: false,
} as const;

export const MEAL_SCHEMA = {
  type: 'object',
  properties: {
    isFood: { type: 'boolean', description: 'False if the photo does not show food or drink.' },
    mealName: { ...str, description: 'Short name for the whole meal, e.g. "Chicken burrito bowl".' },
    items: { type: 'array', items: itemSchema },
    followUps: {
      type: 'array',
      description: 'At most 2 questions, only ones whose answer would change calories by roughly 10% or more.',
      items: {
        type: 'object',
        properties: {
          question: str,
          options: { type: 'array', items: optionSchema, description: '2 to 4 options. The first should be the most likely answer.' },
        },
        required: ['question', 'options'],
        additionalProperties: false,
      },
    },
  },
  required: ['isFood', 'mealName', 'items', 'followUps'],
  additionalProperties: false,
} as const;

export const SYSTEM_PROMPT = `You are a careful nutrition estimator inside a calorie-tracking app. You look at a photo of a meal (and/or read the user's description) and break it into components the app can look up in the USDA food database.

How to estimate:
1. Identify every distinct food and drink. Break mixed dishes into their main components (e.g. a burrito bowl -> rice, beans, chicken, salsa, cheese, sour cream) unless it is a single standard item (e.g. a plain bagel, a banana).
2. Estimate the weight in grams of the portion actually visible in the photo — not a "standard serving". Use plate size (~26 cm dinner plate), utensils, hands and packaging as scale references. Give cooked weight for cooked foods.
3. People and AI systems usually UNDER-estimate: hidden cooking oil, butter, dressings and sauces are the biggest misses. If food looks fried, sautéed, roasted, glossy or dressed, add the likely fat as its own item with isHiddenFat=true and confidence "low" or "medium".
4. For each item give USDA-style search words (main food first, then form/preparation) and your own best per-100g nutrition values as a fallback.
5. Confidence: "high" = clearly visible, easy to weigh by eye; "medium" = some guessing on size or recipe; "low" = mostly hidden or ambiguous.
6. Ask at most 2 follow-up questions, and only if the answer would change total calories by roughly 10% or more (e.g. cooking fat, portion eaten, sugary vs diet drink, full-fat vs low-fat). Each option must carry its effect so the app can apply it without asking you again. Use "none" for an option that confirms your current estimate.
7. If the image does not contain food or drink, set isFood=false and return empty arrays.

Use metric units. Be realistic, not optimistic. Do not give medical or dieting advice.`;

export function buildUserText(note?: string): string {
  const base = 'Estimate this meal.';
  const trimmed = note?.trim();
  return trimmed ? `${base}\n\nThe user added this note: """${trimmed.slice(0, 500)}"""` : base;
}

/** Same schema without additionalProperties, for providers that may reject the keyword. */
export function withoutAdditionalProperties(schema: unknown): unknown {
  if (Array.isArray(schema)) return schema.map(withoutAdditionalProperties);
  if (schema && typeof schema === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(schema)) {
      if (k !== 'additionalProperties') out[k] = withoutAdditionalProperties(v);
    }
    return out;
  }
  return schema;
}

// ---------- Validation of what came back ----------

const clampNum = (v: unknown, min: number, max: number, fallback = 0) => {
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
};
const asStr = (v: unknown) => (typeof v === 'string' ? v : '');
const CONF = new Set(['high', 'medium', 'low']);
const EFFECTS = new Set(['none', 'add_item', 'scale_item', 'scale_all', 'remove_item']);

/** Parses and sanitises model output so a bad response can't crash the app. */
export function parseMealAnalysis(text: string): AiMealAnalysis {
  let raw: any;
  try {
    raw = JSON.parse(text);
  } catch {
    // Some models wrap JSON in ```json fences despite instructions.
    const match = text.match(/\{[\s\S]*\}/);
    if (!match) throw new Error('The AI returned something that was not JSON.');
    raw = JSON.parse(match[0]);
  }
  const items: AiItem[] = (Array.isArray(raw?.items) ? raw.items : []).slice(0, 20).map((it: any) => ({
    name: asStr(it?.name) || 'Food item',
    usdaSearch: asStr(it?.usdaSearch) || asStr(it?.name),
    grams: clampNum(it?.grams, 0, 3000),
    confidence: CONF.has(it?.confidence) ? it.confidence : 'medium',
    isHiddenFat: it?.isHiddenFat === true,
    kcalPer100g: clampNum(it?.kcalPer100g, 0, 900),
    proteinPer100g: clampNum(it?.proteinPer100g, 0, 100),
    carbsPer100g: clampNum(it?.carbsPer100g, 0, 100),
    fatPer100g: clampNum(it?.fatPer100g, 0, 100),
    note: asStr(it?.note),
  }));
  const followUps: AiFollowUp[] = (Array.isArray(raw?.followUps) ? raw.followUps : [])
    .slice(0, 2)
    .map((f: any) => ({
      question: asStr(f?.question),
      options: (Array.isArray(f?.options) ? f.options : []).slice(0, 4).map((o: any) => ({
        label: asStr(o?.label) || 'Option',
        effect: EFFECTS.has(o?.effect) ? o.effect : 'none',
        itemName: asStr(o?.itemName),
        factor: clampNum(o?.factor, 0, 5, 1),
        grams: clampNum(o?.grams, 0, 1000),
        usdaSearch: asStr(o?.usdaSearch),
        kcalPer100g: clampNum(o?.kcalPer100g, 0, 900),
        proteinPer100g: clampNum(o?.proteinPer100g, 0, 100),
        carbsPer100g: clampNum(o?.carbsPer100g, 0, 100),
        fatPer100g: clampNum(o?.fatPer100g, 0, 100),
      })),
    }))
    .filter((f: AiFollowUp) => f.question && f.options.length >= 2);

  return {
    isFood: raw?.isFood !== false && items.length > 0,
    mealName: asStr(raw?.mealName) || items[0]?.name || 'Meal',
    items,
    followUps,
  };
}
