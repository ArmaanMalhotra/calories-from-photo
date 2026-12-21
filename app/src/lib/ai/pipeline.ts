/**
 * Scan pipeline: AI identifies foods + grams → USDA database supplies nutrients
 * (falling back to the AI's own numbers) → follow-up answers adjust the result.
 */
import type { MealItem } from '../nutrition';
import { bestMatch } from '../usda';
import { callProvider, type ProviderId } from './providers';
import { AiError } from './providers';
import { buildUserText, parseMealAnalysis, type AiFollowUp, type AiItem, type AiOption } from './schema';

export interface AnalysisResult {
  mealName: string;
  items: MealItem[];
  followUps: AiFollowUp[];
}

export async function analyzeMeal(opts: {
  provider: ProviderId;
  model: string;
  apiKey: string;
  imageBase64?: string;
  note?: string;
}): Promise<AnalysisResult> {
  if (!opts.imageBase64 && !opts.note?.trim()) {
    throw new AiError('Add a photo or describe what you ate.', 'bad_output');
  }
  const text = await callProvider(opts.provider, opts.model, opts.apiKey, {
    imageBase64: opts.imageBase64,
    userText: buildUserText(opts.note),
    note: opts.note,
  });
  let parsed;
  try {
    parsed = parseMealAnalysis(text);
  } catch {
    throw new AiError('The AI’s answer couldn’t be read. Please try again.', 'bad_output');
  }
  if (!parsed.isFood) {
    throw new AiError('No food found in this photo. Try again with the meal in frame.', 'bad_output');
  }
  return {
    mealName: parsed.mealName,
    items: parsed.items.map(toMealItem),
    followUps: parsed.followUps,
  };
}

/** Converts an AI item to a MealItem, preferring USDA nutrients when there's a confident match. */
export function toMealItem(ai: Pick<AiItem, 'name' | 'usdaSearch' | 'grams' | 'kcalPer100g' | 'proteinPer100g' | 'carbsPer100g' | 'fatPer100g'> & Partial<Pick<AiItem, 'confidence' | 'isHiddenFat' | 'note'>>): MealItem {
  const aiPer100 = {
    kcal: ai.kcalPer100g,
    protein: ai.proteinPer100g,
    carbs: ai.carbsPer100g,
    fat: ai.fatPer100g,
  };
  const base: MealItem = {
    name: ai.name,
    grams: Math.round(ai.grams),
    per100: aiPer100,
    aiPer100,
    source: 'ai',
    usdaSearch: ai.usdaSearch,
    confidence: ai.confidence ?? 'medium',
    note: ai.note || undefined,
    isHiddenFat: ai.isHiddenFat ?? false,
  };
  const match = bestMatch(ai.usdaSearch || ai.name);
  if (!match) return base;
  // Guard against bad matches: if USDA and the AI disagree wildly on energy density, trust neither blindly —
  // keep the AI value (it saw the actual dish) unless the AI gave no numbers at all.
  const usdaKcal = match.food.per100.kcal;
  const aiKcal = aiPer100.kcal;
  const wildlyDifferent = aiKcal > 0 && (usdaKcal > aiKcal * 2.5 || usdaKcal < aiKcal / 2.5);
  if (wildlyDifferent) return base;
  return {
    ...base,
    per100: match.food.per100,
    source: 'usda',
    usdaId: match.food.fdcId,
    usdaName: match.food.name,
  };
}

const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** Applies the chosen option of each follow-up question, in order. */
export function applyFollowUps(items: MealItem[], followUps: AiFollowUp[], choices: (number | null)[]): MealItem[] {
  let out = items.map((i) => ({ ...i }));
  followUps.forEach((f, qi) => {
    const choice = choices[qi];
    if (choice == null) return;
    const opt: AiOption | undefined = f.options[choice];
    if (!opt) return;
    switch (opt.effect) {
      case 'add_item':
        if (opt.grams > 0) {
          out.push({
            ...toMealItem({
              name: opt.itemName || opt.label,
              usdaSearch: opt.usdaSearch || opt.itemName,
              grams: opt.grams,
              kcalPer100g: opt.kcalPer100g,
              proteinPer100g: opt.proteinPer100g,
              carbsPer100g: opt.carbsPer100g,
              fatPer100g: opt.fatPer100g,
            }),
            confidence: 'medium',
            note: `From your answer: “${opt.label}”`,
          });
        }
        break;
      case 'scale_item':
        out = out.map((i) => (sameName(i.name, opt.itemName) ? { ...i, grams: Math.round(i.grams * opt.factor) } : i));
        break;
      case 'scale_all':
        out = out.map((i) => ({ ...i, grams: Math.round(i.grams * opt.factor) }));
        break;
      case 'remove_item':
        out = out.filter((i) => !sameName(i.name, opt.itemName));
        break;
      case 'none':
        break;
    }
  });
  return out;
}
