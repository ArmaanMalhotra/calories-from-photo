/**
 * Reads a typed meal ("2 eggs and a slice of toast with butter") without any AI:
 * finds everyday food names, the amounts in front of them, and USDA's weight for each unit.
 */
import {
  commonFoods,
  commonItems,
  findFoods,
  foodById,
  isFoodWord,
  measurePortion,
  normalise,
  toItem,
  unitPortion,
  fraction,
  type CommonFood,
  type Portion,
} from './foods';
import type { MealItem } from './nutrition';
import { correct } from './spelling';
import { wholeOf } from './wholes';

export interface Described {
  items: MealItem[];
  /** Parts of the text we couldn't find a food for. */
  unknown: string[];
  /** Something the words leave open that changes the calories a lot, e.g. how big the pizza was. */
  question?: Question;
}

export interface Question {
  /** Which item it's about. */
  item: number;
  text: string;
  options: Portion[];
}

const NUMBERS: Record<string, number> = {
  a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, dozen: 12, couple: 2, cpl: 2, few: 3,
};
const PARTS: Record<string, number> = { half: 0.5, halve: 0.5, third: 1 / 3, quarter: 0.25, fourth: 0.25, eighth: 0.125 };
const WEIGHTS: Record<string, number> = {
  g: 1, gram: 1, gr: 1, kg: 1000, oz: 28.35, ounce: 28.35, lb: 453.6, pound: 453.6, ml: 1, millilitre: 1, milliliter: 1, litre: 1000, liter: 1000, l: 1000,
};
/** Household measures → [word to look for in USDA's portions, grams if USDA has none]. */
const MEASURES: Record<string, [string, number]> = {
  cup: ['cup', 240], mug: ['mug', 240], glass: ['glass', 240], bowl: ['bowl', 0], plate: ['', 0], serving: ['', 0], portion: ['', 0], helping: ['', 0],
  tbsp: ['tablespoon', 15], tablespoon: ['tablespoon', 15], tsp: ['teaspoon', 5], teaspoon: ['teaspoon', 5],
  slice: ['slice', 0], wedge: ['wedge', 0], piece: ['piece', 0], pc: ['piece', 0], pce: ['piece', 0], rasher: ['slice', 0], strip: ['slice', 0], scoop: ['scoop', 0], handful: ['', 30], can: ['can', 355],
  tin: ['can', 130], bottle: ['bottle', 500], pint: ['', 473], shot: ['', 44], fillet: ['fillet', 0], stick: ['stick', 0], pat: ['pat', 5], knob: ['', 10],
  bag: ['bag', 0], packet: ['bag', 0], pack: ['', 0], box: ['', 0], tub: ['', 280], pot: ['container', 0], carton: ['container', 0], container: ['container', 0], jar: ['', 0],
  loaf: ['loaf', 560], order: ['', 0], basket: ['', 0], head: ['head', 0], ear: ['ear', 0], bunch: ['', 0], cone: ['cone', 0], pouch: ['pouch', 0], stack: ['', 0], splash: ['', 15], drizzle: ['', 7], dollop: ['', 20], spoonful: ['tablespoon', 15], spoon: ['tablespoon', 15],
};
const SIZES: Record<string, 'small' | 'medium' | 'large'> = { small: 'small', little: 'small', medium: 'medium', regular: 'medium', large: 'large', big: 'large', huge: 'large', xl: 'large', venti: 'large', footlong: 'large', grande: 'medium', tall: 'small', jumbo: 'large', giant: 'large', lg: 'large', sm: 'small', personal: 'small', mini: 'small' };
const BREAKS = new Set(['and', 'with', 'plus', 'then', 'on', 'in', 'topped', '&', 'w', 'over', 'n', 'alongside', 'served']);
const FILLER = new Set(['of', 'the', 'some', 'my', 'i', 'had', 'ate', 'for', 'breakfast', 'lunch', 'dinner', 'snack', 'side', 'x', 'about', 'around', 'fresh', 'homemade', 'plain', 'very', 'today', 'drank', 'just', 'also', 'it', 'was', 'leftover', 'cooked', 'a', 'bit', 'whole', 'entire', 'full', 'extra', 'hot', 'got', 'subway', 'size', 'sized', 'inch', 'inche', 'in', 'um', 'like', 'maybe', 'another', 'made', 'we', 'me', 'split', 'shared', 'please', 'to', 'at', 'drink', 'steamed', 'sliced', 'good', 'nice', 'usual', 'morning', 'afternoon', 'evening', 'night', 'yesterday', 'lot', 'rest', 'lol', 'jus', 'brekkie', 'brekky', 'supper', 'order', 'ordered', 'grabbed', 'off', 'friend', 'wife', 'husband', 'im', 'ive', 'only', 'bite', 'all', 'think', 'probably', 'roughly', 'approx', 'ish', 'sharing', 'single', 'serve', 'meal', 'salted', 'unsalted', 'roasted', 'toasted', 'baked', 'creamy', 'style', 'this', 'that', 'so', 'then']);

interface Entry {
  tokens: string[];
  food: CommonFood;
  /** The name as listed. */
  as?: string;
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
      list.push({ tokens, food, as: n });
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
    .replace(/\bx(\d)/g, 'x $1')
    .replace(/(\d)\s*["”″]/g, '$1 inch ')
    .replace(/[()]/g, ' ')
    .replace(/^[a-z ]+:\s*(?=[a-z])/, '') // "sushi: nigiri and a roll", "lunch: soup"
    .replace(/:/g, ' ')
    .replace(/\bn\b/g, 'and')
    .replace(/\bw\//g, ' with ')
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
  /** "a whole", "half of a": part of one entire thing, not of a serving. */
  whole: boolean;
  inches?: number;
}
const none = (): Amount => ({ count: null, weight: null, measure: null, extra: [], whole: false });

function gramsFor(food: CommonFood['parts'][number], a: Amount): number {
  const n = a.count ?? 1;
  if (a.weight) return n * a.weight;
  // Subs are sold by length; USDA's large one is a footlong.
  if (a.inches && a.inches >= 10 && !a.measure) a = { ...a, size: 'large' };
  if (a.measure) {
    const [word, fallback] = a.measure;
    const other = word === 'slice' ? 'piece' : word === 'piece' ? 'slice' : '';
    const p = word ? (measurePortion(food.food, word) ?? (other ? measurePortion(food.food, other) : null)) : null;
    if (p) return n * p.grams;
    if (word === 'tablespoon' || word === 'teaspoon') {
      const cup = measurePortion(food.food, 'cup');
      if (cup) return n * (cup.grams / (word === 'tablespoon' ? 16 : 48));
    }
    if (word === 'piece') {
      const unit = unitPortion(food.food);
      if (unit) return n * unit.grams;
    }
    if (fallback) return n * fallback;
    // A bowl of fruit or cereal is about a cup; dishes have their own bowl sizes below.
    const bowl = word === 'bowl' && !food.food.sizes ? measurePortion(food.food, 'cup') : null;
    if (bowl) return n * Math.max(bowl.grams, food.grams);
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

/** "half a pizza", "a whole cake", "a large pizza": the entire thing, when that's what the words mean. */
function wholeAmount(food: CommonFood, a: Amount): { items: MealItem[]; ask?: Omit<Question, 'item'> } | null {
  if (food.parts.length > 1 || a.weight || a.measure?.[0] === 'slice' || a.measure?.[0] === 'piece') return null;
  const isPizza = /pizza$/i.test(food.name);
  const all = a.whole || a.inches != null || (isPizza && (a.count != null || a.size != null)) || (a.count != null && a.count < 1) || a.measure?.[0] === 'loaf';
  if (!all) return null;
  const whole = wholeOf(food.name, food.parts[0].food);
  if (!whole) return null;
  const n = a.count ?? 1;
  const label = (s: string) => `${n === 1 ? 'Whole' : amountWord(n)} ${s}`;
  const item = (grams: number, portions?: Portion[]) => toItem(food.parts[0].food, grams, { name: food.name, confidence: 'medium', portions });
  if (whole.sizes.length === 1) return { items: [item(n * whole.sizes[0].grams)] };
  const options = whole.sizes.map((s) => ({ label: label(`${s.label.split(' ')[0]} ${whole.word}`), grams: Math.round(n * s.grams) }));
  if (a.inches && whole.twelveInch) return { items: [item(n * whole.twelveInch * (a.inches / 12) ** 2)] };
  const first = (word: string) => whole.sizes.findIndex((s) => s.label.startsWith(word));
  if (a.size) return { items: [item(n * whole.sizes[first(a.size)].grams, options)] };
  return {
    items: [item(n * whole.sizes[first('medium')].grams, options)],
    ask: { text: whole.question!, options: whole.sizes.map((s, i) => ({ label: s.label[0].toUpperCase() + s.label.slice(1), grams: options[i].grams })) },
  };
}

const amountWord = (n: number) => (Math.abs(n - 1 / 3) < 0.01 ? '⅓' : Math.abs(n - 2 / 3) < 0.01 ? '⅔' : fraction(Math.round(n * 4) / 4));

function build(food: CommonFood, a: Amount): MealItem[] {
  if (food.parts.length > 1) return commonItems(food, a.weight ? 1 : (a.count ?? 1), a.count ? 'medium' : 'low');
  let part = food.parts[0];
  // Only fast-food fries have small, medium and large weights.
  const sized = food.name === 'French fries' && a.size ? foodById(FAST_FOOD_FRIES) : null;
  if (sized) part = { food: sized, grams: part.grams };
  return [
    toItem(part.food, gramsFor(part, a), {
      name: food.name,
      confidence: a.weight ? 'high' : a.count || a.measure ? 'medium' : 'low',
      note: a.weight || a.count || a.measure || a.size ? undefined : 'Typical amount',
    }),
  ];
}

const FAST_FOOD_FRIES = 2709461;

/** Dishes that already include what's named before them: "prawn biryani" is one dish, not prawns and biryani. */
const DISH =
  /burger|sandwich|\bsub\b|wrap|taco|burrito|quesadilla|enchilada|fajita|nachos|pizza|calzone|soup|ramen|pho|udon|stew|chili|curry|gumbo|biryani|risotto|paella|fried rice|lo mein|pad thai|stir fry|casserole|\bpie|cake|\bbread|muffin|cookie|brownie|waffle|bagel|croissant|toastie|rolls?$|dumpling|samosa|empanada|smoothie|shake|yogurt|ice cream|pudding|omelette|quiche|kebab|gyro|shawarma|lasagna|ravioli|macaroni|carbonara|alfredo|dosa|tamale|doughnut|bar$|powder|jerky|latte|juice|hot dog|falafel|meatball|spring roll|sushi|sashimi|gravy|sauce|dressing|cereal|oatmeal|noodle|chips$|crackers|nuts|milk$|tea$|coffee|beer|pierogi/i;
/** Fillings joined to a sandwich by "and": "turkey and avocado sandwich". */
const FILLED = /sandwich|wrap|quesadilla|omelette|\bsub\b|\bpie$|taco|burrito|calzone|bagel$|roll$|toastie|pizza|croissant|dumpling|ravioli|soup|curry|stew|biscuit|muffin|salad|crisps|chips$/i;
const FILLING = /ham|turkey|chicken|beef|bacon|sausage|egg|cheese|cheddar|mozzarella|feta|tuna|salmon|shrimp|avocado|tomato|lettuce|mushroom|spinach|onion|pepper|bean|hummus|pesto|butter|jam|steak|pork|salami|pineapple|parmesan|lamb|chive|salt|garlic|ginger|leek|potato|vegetable|veg|veggie|apple|banana|berry|blueberry|strawberry|chocolate|vanilla|cinnamon|fish|prawn|seafood|cream|honey/i;
/** Poured into tea or coffee, not drunk by the glass. */
const SPLASH = /^(milk|whole milk|skim milk|oat milk|almond milk|soy milk|cream)$/i;

const known = { words: null as Set<string> | null };
/** Words that could be meant by a slip: everyday food names and measures. */
function knownWords(): Set<string> {
  known.words ??= new Set([
    ...[...getLexicon().values()].flat().flatMap((e) => e.tokens),
    ...Object.keys(MEASURES), ...Object.keys(WEIGHTS), ...Object.keys(SIZES), ...Object.keys(NUMBERS), ...Object.keys(PARTS), ...BREAKS, ...FILLER, 'without',
  ]);
  return known.words;
}

export function describeMeal(text: string): Described {
  const raw = split(text);
  const stems = raw.map((w) => normalise(w)[0] ?? w);
  const vocabulary = knownWords();
  raw.forEach((w, i) => {
    if (!/^[a-z]+$/.test(w) || vocabulary.has(w) || vocabulary.has(stems[i]) || isFoodWord(stems[i])) return;
    const fixed = correct(w, vocabulary) ?? correct(stems[i], vocabulary);
    if (fixed) {
      raw[i] = fixed;
      stems[i] = normalise(fixed)[0] ?? fixed;
    }
  });
  const items: MealItem[] = [];
  const unknown: string[] = [];
  let question: Question | undefined;
  let amount = none();
  let leaveOut = false;
  /** The last food, while an amount may still follow it ("sushi, 8 pieces"). */
  let last: { food: CommonFood; at: number; counted: boolean } | null = null;

  const nameAt = (i: number) => getLexicon().get(stems[i])?.find((e) => e.tokens.every((t, k) => stems[i + k] === t));
  const put = (at: number, food: CommonFood, a: Amount, extra?: Partial<MealItem>, typed?: string) => {
    const before = items[at - 1];
    const splash = before && SPLASH.test(food.name) && /coffee|tea$/i.test(before.name) && a.count == null && !a.measure && !a.weight;
    const whole = wholeAmount(food, a);
    if (whole?.ask && !question) question = { ...whole.ask, item: at };
    const made = splash ? [toItem(food.parts[0].food, 30, { name: food.name, confidence: 'low', note: 'A splash' })] : (whole?.items ?? build(food, a));
    items.splice(at, items.length, ...made.map((x) => ({ ...x, ...(made.length === 1 && typed ? { name: typed } : null), ...extra })));
  };

  /** Words with no everyday name: try the full USDA database before giving up. */
  const flush = () => {
    const alone = !amount.extra.length && (amount.count != null || amount.measure || amount.whole);
    if (last && alone && (!last.counted || amount.weight)) put(last.at, last.food, amount);
    // "pad thai, had half"
    else if (!last && alone && items.length && !amount.measure && !amount.weight && amount.count != null && amount.count < 1) items[items.length - 1].grams = Math.round(items[items.length - 1].grams * amount.count);
    last = null;
    const phrase = amount.extra.join(' ');
    if (phrase.length > 2 && !leaveOut) {
      const hit = exactFood(phrase);
      const item = hit?.items()[0];
      if (hit && item) {
        const food = foodById(item.usdaId);
        const grams = food && amount.measure ? gramsFor({ food, grams: item.grams }, amount) : item.grams * (amount.weight ? ((amount.count ?? 1) * amount.weight) / item.grams : (amount.count ?? 1));
        items.push({ ...item, name: hit.name, grams: Math.round(grams), confidence: 'low' });
      } else unknown.push(phrase);
    }
    if (phrase) leaveOut = false;
    amount = none();
  };

  for (let i = 0; i < raw.length; ) {
    const word = raw[i];
    let hit = nameAt(i);
    if (hit) {
      let end = i + hit.tokens.length;
      // "mushroom swiss burger", "turkey and avocado sandwich": one dish, named by its last word.
      const from = i;
      const first = hit;
      for (let k = end, seenAnd = false, odd = 0; k < raw.length && k - from < 9; ) {
        const next = nameAt(k);
        if (next) {
          const again = k === end && next.food.id === hit.food.id;
          const joins = again || (seenAnd ? FILLED.test(next.food.name) && FILLING.test(raw.slice(from, k).join(' ')) : DISH.test(next.food.name));
          if (joins && (again || !DISH.test(first.food.name))) {
            hit = { food: { ...next.food, name: sentence(raw.slice(from, k + next.tokens.length).join(' ')) }, tokens: next.tokens };
            end = k + next.tokens.length;
            k = end;
            continue;
          }
          k += next.tokens.length;
        } else if (raw[k] === 'and' && !seenAnd && FILLING.test(raw[k - 1])) {
          seenAnd = true;
          k++;
        } else if (!odd && /^[a-z]{3,}$/.test(raw[k]) && !FILLER.has(raw[k]) && !BREAKS.has(raw[k]) && !MEASURES[stems[k]] && !SIZES[stems[k]] && NUMBERS[raw[k]] == null && PARTS[stems[k]] == null && raw[k] !== 'no' && raw[k] !== 'without') {
          odd++;
          k++;
        } else break;
      }
      // "nachos with chicken" is the same dish as "chicken nachos".
      if (raw[end] === 'with') {
        const added = nameAt(end + 1);
        const tokens = added && [...added.tokens, ...hit.tokens];
        const same = tokens && getLexicon().get(tokens[0])?.find((e) => e.tokens.length === tokens.length && e.tokens.every((t, k) => t === tokens[k]));
        if (same) {
          hit = same;
          end += 1 + added.tokens.length;
        }
      }
      const reordered = end - from !== hit.tokens.length;
      const joined = !reordered && hit.food.name !== nameAt(from)!.food.name;
      if (leaveOut) {
        leaveOut = false;
        amount = none();
        i = end;
        continue;
      }
      // "half a chicken" is a bird, not a breast.
      if (stems[i] === 'chicken' && hit.tokens.length === 1 && !joined && (amount.whole || (amount.count ?? 1) < 1)) hit = { ...hit, food: commonFoods().find((c) => c.name === 'Roast chicken')! };
      // "tacos" are at least two when USDA's usual amount is one.
      if (amount.count == null && !amount.measure && !amount.weight && !amount.size && !amount.whole && isPlural(raw[end - 1], hit.food)) amount.count = 2;
      // "2 pizza slices"
      const after = MEASURES[stems[end]];
      if (after && !amount.measure && amount.count != null && !nameAt(end)) {
        amount.measure = after;
        end++;
      }
      // "venison burger": prefer a USDA food matching the whole phrase over ignoring the first word.
      const words = raw.slice(i, end).join(' ');
      const exact = amount.extra.length && !joined ? exactFood(`${amount.extra.join(' ')} ${words}`)?.items()[0] : undefined;
      const at = items.length;
      if (exact) {
        const own = build({ ...hit.food, parts: [{ food: foodById(exact.usdaId)!, grams: exact.grams }] }, amount);
        items.push({ ...own[0], name: exact.usdaName ?? own[0].name });
      } else if (amount.extra.length) put(at, DISH.test(hit.food.name) ? { ...hit.food, name: sentence(`${amount.extra.join(' ')} ${words}`) } : hit.food, amount, { note: `Counted as ${hit.food.name.toLowerCase()}`, confidence: 'low' });
      else put(at, hit.food, amount, joined ? { confidence: 'low' } : undefined, joined ? undefined : ownWords(hit));
      last = { food: hit.food, at, counted: amount.count != null || !!amount.measure || !!amount.weight || amount.whole };
      amount = none();
      i = end;
      continue;
    }
    i++;
    if (word === 'no' || word === 'without') {
      if (amount.extra.length || last) flush();
      leaveOut = true;
      continue;
    }
    if (word === '|' || BREAKS.has(word)) {
      // "half a cup" and "2 and a half" keep the amount; a new food starts otherwise.
      if (amount.extra.length || word === '|' || last) flush();
      if (word === '|') leaveOut = false;
      continue;
    }
    const s = stems[i - 1];
    if ((word === 'whole' && !/^(wheat|grain|meal|milk|fat|food)/.test(raw[i] ?? '')) || word === 'entire') amount.whole = true;
    if (PARTS[s] != null) {
      // "three quarters" multiplies; "2 and a half" adds.
      const straight = i > 1 && (NUMBERS[raw[i - 2]] ?? Number(raw[i - 2])) > 1;
      amount.count = amount.count == null ? PARTS[s] : straight ? amount.count * PARTS[s] : amount.count === 1 && /^(a|an|one|1)$/.test(raw[i - 2]) ? PARTS[s] : amount.count + PARTS[s];
      continue;
    }
    if (FILLER.has(word) && !(SIZES[s] || MEASURES[s])) continue;
    const n = /^\d*\.?\d+$/.test(word) ? Number(word) : NUMBERS[word];
    if (n != null && /^inche?$/.test(stems[i] ?? '')) {
      amount.inches = n;
      i++;
      continue;
    }
    if (n != null) {
      if (amount.count == null) amount.count = n;
      else if (word === 'a' || word === 'an') continue; // "half a banana"
      else if (n < 1) amount.count += n; // "1 1/2"
      else if (word === 'dozen') amount.count *= 12;
      else amount.count = n;
      continue;
    }
    if (WEIGHTS[s] && amount.count != null) amount.weight = WEIGHTS[s];
    else if (MEASURES[s]) amount.measure = MEASURES[s];
    else if (SIZES[s]) amount.size = SIZES[s];
    else amount.extra.push(word);
  }
  flush();
  return question ? { items, unknown, question } : { items, unknown };
}

/** "flat white" is counted as a latte, but should still say flat white. */
function ownWords(hit: Entry): string | undefined {
  const name = normalise(hit.food.name);
  return hit.tokens.some((t) => name.includes(t) || name.some((n) => n.includes(t) || t.includes(n))) ? undefined : hit.as && sentence(hit.as);
}

/** Whether the word is a plural of something USDA counts one of as the usual amount. */
function isPlural(word: string, food: CommonFood): boolean {
  if (!/[^s]s$/.test(word) || food.parts.length > 1 || food.parts[0].food.sizes || /nachos|oat|noodle|grits|hash/i.test(food.name)) return false;
  const unit = unitPortion(food.parts[0].food);
  return !!unit && Math.abs(unit.grams - food.parts[0].grams) < 1 && !/slice|serving|order/.test(unit.label);
}

/** First words USDA files foods under: "Fish, mackerel", "Cheese, Brie". */
const KIND = /^(fish|beef|pork|lamb|game|cheese|bread|soup|cookie|candy|cereal|nut|cake|pie|sausage|bean|squash|seed|snack|roll|tea|juice|beverage|liquor)$/;
const COOKED = /\b(grilled|baked|fried|roast|roasted|steamed|boiled|poached|smoked|raw|pan|seared|bbq|barbecued|sauteed)\b/g;

/** A USDA food that has every word as typed and is mainly that food: never a near miss like "lot" for "lotus root". */
function exactFood(phrase: string) {
  const find = (text: string) => {
    const want = normalise(text);
    return findFoods(text, 8).find((h) => {
      const have = normalise(h.name);
      return want.every((w) => have.includes(w)) && (want.includes(have[0]) || KIND.test(have[0]));
    });
  };
  const bare = phrase.replace(COOKED, '').trim();
  return find(phrase) ?? (bare && bare !== phrase ? find(bare) : undefined);
}

const sentence = (s: string) => s[0].toUpperCase() + s.slice(1);

/** Uses the answer to a question. */
export function answer(d: Described, choice: Portion): Described {
  if (!d.question) return d;
  const { item } = d.question;
  return { items: d.items.map((x, i) => (i === item ? { ...x, grams: choice.grams } : x)), unknown: d.unknown };
}
