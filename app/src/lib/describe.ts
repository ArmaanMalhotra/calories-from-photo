/**
 * Reads a typed meal ("2 eggs and a slice of toast with butter") without any AI:
 * finds everyday food names, the amounts in front of them, and USDA's weight for each unit.
 */
import {
  commonFoods,
  commonItems,
  findFoods,
  foodById,
  measurePortion,
  normalise,
  toItem,
  unitPortion,
  type CommonFood,
} from './foods';
import type { MealItem } from './nutrition';

export interface Described {
  items: MealItem[];
  /** Parts of the text we couldn't find a food for. */
  unknown: string[];
}

const NUMBERS: Record<string, number> = {
  a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, dozen: 12, half: 0.5, quarter: 0.25, couple: 2, few: 3,
};
const WEIGHTS: Record<string, number> = {
  g: 1, gram: 1, gr: 1, kg: 1000, oz: 28.35, ounce: 28.35, lb: 453.6, pound: 453.6, ml: 1, millilitre: 1, milliliter: 1, litre: 1000, liter: 1000, l: 1000,
};
/** Household measures → [word to look for in USDA's portions, grams if USDA has none]. */
const MEASURES: Record<string, [string, number]> = {
  cup: ['cup', 240], mug: ['mug', 240], glass: ['glass', 240], bowl: ['', 0], plate: ['', 0], serving: ['', 0], portion: ['', 0], helping: ['', 0],
  tbsp: ['tablespoon', 15], tablespoon: ['tablespoon', 15], tsp: ['teaspoon', 5], teaspoon: ['teaspoon', 5],
  slice: ['slice', 0], piece: ['piece', 0], rasher: ['slice', 0], strip: ['slice', 0], scoop: ['scoop', 0], handful: ['', 30], can: ['can', 355],
  tin: ['can', 130], bottle: ['bottle', 500], pint: ['', 473], shot: ['', 44], fillet: ['fillet', 0], stick: ['stick', 0], pat: ['pat', 5], knob: ['', 10],
};
const SIZES: Record<string, 'small' | 'medium' | 'large'> = { small: 'small', little: 'small', medium: 'medium', regular: 'medium', large: 'large', big: 'large' };
const BREAKS = new Set(['and', 'with', 'plus', 'then', 'on', 'in', 'topped', '&']);
const FILLER = new Set(['of', 'the', 'some', 'my', 'i', 'had', 'ate', 'for', 'breakfast', 'lunch', 'dinner', 'snack', 'side', 'x', 'about', 'around', 'fresh', 'homemade', 'plain', 'very', 'today', 'drank', 'just', 'also', 'it', 'was', 'leftover', 'cooked', 'a', 'bit']);

interface Entry {
  tokens: string[];
  food: CommonFood;
}
let lexicon: Map<string, Entry[]> | null = null;

/** Every everyday name, grouped by first word, longest first. */
function getLexicon() {
  if (lexicon) return lexicon;
  lexicon = new Map();
  for (const food of commonFoods()) {
    for (const n of [food.name, ...food.otherNames]) {
      if (/^\w+ of /.test(n)) continue; // "glass of milk": the amount is read separately
      const tokens = normalise(n);
      const list = lexicon.get(tokens[0]) ?? [];
      list.push({ tokens, food });
      lexicon.set(tokens[0], list);
    }
  }
  for (const list of lexicon.values()) list.sort((a, b) => b.tokens.length - a.tokens.length);
  return lexicon;
}

const FRACTIONS: Record<string, string> = { '½': ' 0.5 ', '¼': ' 0.25 ', '¾': ' 0.75 ', '⅓': ' 0.33 ', '⅔': ' 0.67 ' };

function split(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[½¼¾⅓⅔]/g, (c) => FRACTIONS[c])
    .replace(/(\d+)\s*\/\s*(\d+)/g, (_, a, b) => String(Number(a) / Number(b || 1)))
    .replace(/(\d),(\d)/g, '$1.$2')
    .replace(/(\d)([a-z])/g, '$1 $2')
    .replace(/([a-z])-([a-z])/g, '$1 $2')
    .replace(/(\d+|two|three|four) eggs? (omelet)/g, (_, n, o) => `${(NUMBERS[n] ?? Number(n)) / 2} ${o}`)
    .replace(/pb\s*&\s*j/g, 'pbj')
    .replace(/&/g, ' and ')
    .replace(/[,;\n+]|\.(?!\d)/g, ' | ')
    .split(/\s+/)
    .filter(Boolean);
}

interface Amount {
  count: number | null;
  weight: number | null; // grams per count
  measure: [string, number] | null;
  size?: 'small' | 'medium' | 'large';
  extra: string[];
}
const none = (): Amount => ({ count: null, weight: null, measure: null, extra: [] });

function gramsFor(food: CommonFood['parts'][number], a: Amount): number {
  const n = a.count ?? 1;
  if (a.weight) return n * a.weight;
  if (a.measure) {
    const [word, fallback] = a.measure;
    const other = word === 'slice' ? 'piece' : word === 'piece' ? 'slice' : '';
    const p = word ? (measurePortion(food.food, word) ?? (other ? measurePortion(food.food, other) : null)) : null;
    if (p) return n * p.grams;
    if (word === 'tablespoon' || word === 'teaspoon') {
      const cup = measurePortion(food.food, 'cup');
      if (cup) return n * (cup.grams / (word === 'tablespoon' ? 16 : 48));
    }
    if (fallback) return n * fallback;
    const sizes = food.food.sizes;
    if (sizes && a.size) return n * (a.size === 'medium' ? sizes.typical : sizes[a.size]);
    return n * food.grams;
  }
  if (a.count == null && !a.size) return food.grams;
  if (food.food.sizes) return n * food.food.sizes[a.size === 'small' ? 'small' : a.size === 'large' ? 'large' : 'typical'];
  const unit = unitPortion(food.food, a.size);
  if (a.size && !(unit && new RegExp(a.size === 'medium' ? 'medium|regular' : a.size).test(unit.label))) {
    // "large fries": USDA has no "large" for it, so scale the typical amount.
    return n * food.grams * { small: 0.7, medium: 1, large: 1.4 }[a.size];
  }
  return unit ? n * unit.grams : n * food.grams;
}

function build(food: CommonFood, a: Amount): MealItem[] {
  if (food.parts.length > 1) return commonItems(food, a.weight ? 1 : (a.count ?? 1), a.count ? 'medium' : 'low');
  const part = food.parts[0];
  return [
    toItem(part.food, gramsFor(part, a), {
      name: food.name,
      confidence: a.weight ? 'high' : a.count || a.measure ? 'medium' : 'low',
      note: a.weight || a.count || a.measure || a.size ? undefined : 'Typical amount',
    }),
  ];
}

export function describeMeal(text: string): Described {
  const raw = split(text);
  const stems = raw.map((w) => normalise(w)[0] ?? w);
  const items: MealItem[] = [];
  const unknown: string[] = [];
  let amount = none();
  /** The last food, while an amount may still follow it ("sushi, 8 pieces"). */
  let last: { food: CommonFood; at: number } | null = null;

  /** Words with no everyday name: try the full USDA database before giving up. */
  const flush = () => {
    if (last && !amount.extra.length && (amount.count != null || amount.measure)) {
      items.splice(last.at, items.length, ...build(last.food, amount));
    }
    last = null;
    const phrase = amount.extra.join(' ');
    if (phrase.length > 2) {
      const hit = findFoods(phrase, 1)[0];
      const item = hit?.items()[0];
      if (item) {
        const times = amount.weight ? ((amount.count ?? 1) * amount.weight) / item.grams : (amount.count ?? 1);
        items.push({ ...item, name: hit.name, grams: Math.round(item.grams * times), confidence: 'low' });
      } else unknown.push(phrase);
    }
    amount = none();
  };

  for (let i = 0; i < raw.length; ) {
    const word = raw[i];
    const hit = getLexicon().get(stems[i])?.find((e) => e.tokens.every((t, k) => stems[i + k] === t));
    if (hit) {
      // "venison burger": prefer a USDA food matching the whole phrase over ignoring the first word.
      const words = raw.slice(i, i + hit.tokens.length).join(' ');
      const exact = amount.extra.length ? findFoods(`${amount.extra.join(' ')} ${words}`, 1)[0]?.items()[0] : undefined;
      const at = items.length;
      if (exact) {
        const own = build({ ...hit.food, parts: [{ food: foodById(exact.usdaId)!, grams: exact.grams }] }, amount);
        items.push({ ...own[0], name: exact.usdaName ?? own[0].name });
      } else {
        const note = amount.extra.length ? `Counted as ${hit.food.name.toLowerCase()}` : undefined;
        items.push(...build(hit.food, amount).map((x) => (note ? { ...x, note, confidence: 'low' as const } : x)));
      }
      last = amount.count == null && !amount.measure && !amount.size ? { food: hit.food, at } : null;
      amount = none();
      i += hit.tokens.length;
      continue;
    }
    i++;
    if (word === '|' || BREAKS.has(word)) {
      // "half a cup" and "2 and a half" keep the amount; a new food starts otherwise.
      if (amount.extra.length || word === '|' || last) flush();
      continue;
    }
    if (FILLER.has(word)) continue;
    const n = /^\d*\.?\d+$/.test(word) ? Number(word) : NUMBERS[word];
    if (n != null) {
      if (amount.count == null) amount.count = n;
      else if (word === 'a' || word === 'an') continue; // "half a banana"
      else if (n < 1) amount.count += n; // "1 1/2"
      else if (word === 'dozen') amount.count *= 12;
      else amount.count = n;
      continue;
    }
    const s = stems[i - 1];
    if (WEIGHTS[s] && amount.count != null) amount.weight = WEIGHTS[s];
    else if (MEASURES[s]) amount.measure = MEASURES[s];
    else if (SIZES[s]) amount.size = SIZES[s];
    else amount.extra.push(word);
  }
  flush();
  return { items, unknown };
}
