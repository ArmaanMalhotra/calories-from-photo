/** Turns the recogniser's raw similarity scores into guesses to show. */
import { commonFoods, type CommonFood } from './foods';
import type { Recognised } from './recognise-types';

export interface RawScore {
  label: string;
  score: number;
}

/**
 * How far ahead (in similarity) the first guess must be to call it "sure". On the test photos the first
 * guess was right 94% of the time above this margin and 64% below it.
 */
export const SURE_MARGIN = 0.01;

/** The foods we have nutrition for, in the same order. */
export function toFoods(raw: RawScore[]): CommonFood[] {
  const byName = new Map(commonFoods().map((c) => [c.name, c]));
  return raw.flatMap((r) => byName.get(r.label) ?? []);
}

export function toGuesses(raw: RawScore[], limit = 8): Recognised {
  // Labels starting with "!" are things that aren't food (see scripts/recogniser/embed-foods.mjs).
  if (!raw.length || raw[0].label.startsWith('!')) return { guesses: [], nearest: toFoods(raw).slice(0, 5), sure: false };
  const known = new Set(commonFoods().map((c) => c.name));
  const foods = raw.filter((r) => known.has(r.label));
  return {
    guesses: toFoods(foods.slice(0, limit)),
    sure: foods.length > 1 && foods[0].score - foods[1].score >= SURE_MARGIN,
  };
}
