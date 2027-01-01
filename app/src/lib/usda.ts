/**
 * Offline search over the bundled USDA FoodData Central (SR Legacy) database.
 * Data is public domain; see scripts/build-usda.py for how it's generated.
 */
import data from '@/data/usda-foods.json';

import type { Macros } from './nutrition';

export interface UsdaFood {
  fdcId: number;
  name: string;
  category: string;
  per100: Macros;
  fiber: number;
  sugar: number;
  sodiumMg: number;
  portionLabel: string;
  portionGrams: number;
}

export interface UsdaMatch {
  food: UsdaFood;
  /** 0–1: share of the query's words found in the food name (with small penalties). */
  score: number;
}

type Row = [number, string, number, number, number, number, number, number, number, number, string, number];

interface Indexed {
  food: UsdaFood;
  /** token → index of the comma-separated segment it first appears in (0 = main food). */
  tokens: Map<string, number>;
  /** The main food noun(s), e.g. "rice" in "Rice, white, cooked" or "fish, salmon" in "Fish, salmon, cooked". */
  headTokens: Set<string>;
}

let index: Indexed[] | null = null;

/** Words that carry no meaning for matching. */
const STOP_WORDS = new Set(['and', 'or', 'with', 'without', 'of', 'in', 'the', 'a', 'an', 'for', 'to', 'ns', 'as', 'nfs']);

/** USDA filler words: an entry having these when the query doesn't is no sign of a worse match. */
const GENERIC = new Set(
  [
    'commercially', 'prepared', 'enriched', 'unenriched', 'regular', 'all', 'commercial', 'variety', 'cooked',
    'meat', 'only', 'broiler', 'fryer', 'salt', 'drained', 'boiled', 'fresh', 'long', 'grain', 'short', 'medium',
    'salad', 'cooking', 'heat', 'type', 'ready', 'serve', 'separable', 'trimmed', 'usda', 'commodity', 'solid',
    'liquid', 'year', 'round', 'mature', 'seed', 'whole', 'plain', 'stick', 'fish', 'beverage', 'cereal', 'spice',
    'raw', 'added', 'vitamin', 'fortified', 'milkfat',
  ].map(stem)
);

/** Words that mark an unusual variant; prefer the everyday version unless the query asks for it. */
const DISFAVOR = new Set(
  [
    'glutinous', 'raab', 'chinese', 'florida', 'nugget', 'roll', 'pita', 'dehydrated', 'powder', 'baby', 'babyfood',
    'infant', 'formula', 'imitation', 'substitute', 'mix', 'light', 'reduced', 'low', 'free', 'whipped', 'drink',
    'canned', 'frozen', 'unheated', 'purchased', 'industrial', 'concentrate', 'toddler', 'junior', 'strained',
  ].map(stem)
);

/** When a USDA name starts with one of these, the real food is in the second segment ("Fish, salmon"). */
const CATEGORY_HEADS = new Set(['fish', 'beverage', 'cereal', 'spice', 'nut', 'seed', 'mollusk', 'crustacean', 'game']);

export function stem(word: string): string {
  if (word.length <= 3) return word;
  if (word.endsWith('ies')) return word.slice(0, -3) + 'y';
  if (word.endsWith('oes')) return word.slice(0, -2);
  // "Sandwiches", but not "quiches".
  if (/(wich|each|dish|unch|atch|ash|nish|lish|box)es$/.test(word)) return word.slice(0, -2);
  if (word.endsWith('ss')) return word;
  if (word.endsWith('s')) return word.slice(0, -1);
  return word;
}

export function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w && !STOP_WORDS.has(w))
    .map(stem);
}

function getIndex(): Indexed[] {
  if (index) return index;
  const categories = data.categories as string[];
  index = (data.foods as Row[]).map((r) => {
    const food: UsdaFood = {
      fdcId: r[0],
      name: r[1],
      category: categories[r[2]] ?? '',
      per100: { kcal: r[3], protein: r[4], carbs: r[5], fat: r[6] },
      fiber: r[7],
      sugar: r[8],
      sodiumMg: r[9],
      portionLabel: r[10],
      portionGrams: r[11],
    };
    const segments = food.name.split(',').map(tokenize);
    const tokens = new Map<string, number>();
    segments.forEach((seg, i) => seg.forEach((t) => !tokens.has(t) && tokens.set(t, i)));
    const head = new Set(segments[0] ?? []);
    if ((segments[0] ?? []).some((t) => CATEGORY_HEADS.has(t))) (segments[1] ?? []).forEach((t) => head.add(t));
    return { food, tokens, headTokens: head };
  });
  return index;
}

const prefixMatch = (a: string, b: string) => a.length >= 4 && b.length >= 4 && (a.startsWith(b) || b.startsWith(a));

/** Scores one indexed food against query tokens (0–1). */
function scoreFood(entry: Indexed, queryTokens: string[]): number {
  if (queryTokens.length === 0) return 0;

  // 1. How many query words does the food name contain?
  let hits = 0;
  for (const q of queryTokens) {
    if (entry.tokens.has(q)) hits += 1;
    else if ([...entry.tokens.keys()].some((t) => prefixMatch(q, t))) hits += 0.6; // "chick" ~ "chicken"
  }
  let score = hits / queryTokens.length;

  // 2. The food's main noun should be in the query (avoid "Pepper, banana" for "banana").
  if (!queryTokens.some((q) => entry.headTokens.has(q))) score *= 0.75;

  // 3. Penalise extra words the query didn't ask for. USDA puts the most important
  //    qualifiers first, so early extras ("Bread, pita, …") count more than late ones.
  for (const [t, seg] of entry.tokens) {
    if (t.length < 2 || /^\d+$/.test(t) || GENERIC.has(t)) continue;
    if (queryTokens.some((q) => q === t || prefixMatch(q, t))) continue;
    // An extra word in the main food name ("Rose-apples") usually means a different food.
    score -= seg === 0 ? 0.08 : seg === 1 ? 0.05 : seg === 2 ? 0.03 : 0.01;
    if (DISFAVOR.has(t)) score -= 0.1;
  }
  return Math.max(0, Math.min(1, score));
}

/** Everyday words → the word USDA uses. */
const SYNONYMS: Record<string, string> = {
  ketchup: 'catsup',
  cilantro: 'coriander',
  scallion: 'onion spring',
  garbanzo: 'chickpea',
  fries: 'potato french fried',
  zucchini: 'squash zucchini',
  soda: 'carbonated beverage',
  hamburger: 'beef ground',
  oatmeal: 'oat',
  porridge: 'oat',
  prawn: 'shrimp',
};

function expandSynonyms(query: string): string {
  return query
    .toLowerCase()
    .split(/\s+/)
    .map((w) => SYNONYMS[w] ?? SYNONYMS[stem(w)] ?? w)
    .join(' ');
}

export function searchFoods(query: string, limit = 8): UsdaMatch[] {
  const q = tokenize(expandSynonyms(query));
  if (q.length === 0) return [];
  const results: UsdaMatch[] = [];
  for (const entry of getIndex()) {
    const score = scoreFood(entry, q);
    if (score > 0.3) results.push({ food: entry.food, score });
  }
  const rank = (s: number) => Math.round(s * 1000);
  results.sort((a, b) => rank(b.score) - rank(a.score) || a.food.name.length - b.food.name.length);
  return results.slice(0, limit);
}

/** A match is trusted enough to override the AI's own estimate at this score. */
export const CONFIDENT_MATCH = 0.7;

export function bestMatch(query: string): UsdaMatch | null {
  const [top] = searchFoods(query, 1);
  return top && top.score >= CONFIDENT_MATCH ? top : null;
}

export function getFoodById(fdcId: number): UsdaFood | null {
  return getIndex().find((e) => e.food.fdcId === fdcId)?.food ?? null;
}
