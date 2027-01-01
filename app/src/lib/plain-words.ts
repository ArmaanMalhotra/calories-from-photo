/**
 * Tidies a typed meal before it is read: numbers in words, calories given outright, and the many ways of
 * saying something has no sugar. People with diabetes rely on that last one, so it is never just dropped.
 */
import { commonFoods, findFoods, foodById, normalise, type CommonFood } from './foods';
import { versionWords } from './versions';

const ONES = 'one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' ');
const TENS = 'twenty thirty forty fifty sixty seventy eighty ninety'.split(' ');
const NUMBER = [...ONES, ...TENS, 'hundred', 'thousand'].join('|');
const RUN = new RegExp(`\\b(?:an? (?=hundred|thousand))?(?:${NUMBER})(?:(?:[ -]| and )(?:${NUMBER}))*\\b`, 'g');

/** "two hundred and fifty" → 250. Small numbers on their own are left for the reader, which knows "a couple". */
function inDigits(text: string): string {
  return text.replace(RUN, (run) => {
    if (!/hundred|thousand|ty\b/.test(run)) return run;
    let total = 0;
    let part = 0;
    for (const w of run.split(/[ -]+/)) {
      const one = ONES.indexOf(w) + 1;
      const ten = TENS.indexOf(w);
      if (one) part += one;
      else if (ten >= 0) part += (ten + 2) * 10;
      else if (w === 'hundred') part = (part || 1) * 100;
      else if (w === 'thousand') {
        total += (part || 1) * 1000;
        part = 0;
      }
    }
    return String(total + part);
  });
}

const FIZZY = 'coke|cola|pepsi|sprite|fanta|soda|soft drink|pop|dr\\.? ?pepper|root beer|ginger ale|lemonade|tonic|irn bru|mountain dew';
const DIETABLE = `${FIZZY}|iced tea|ice tea|snapple|energy drink|red bull|monster|yogurt|yoghurt|jell-?o|jelly|juice|cranberry`;

const SUGARLESS: [RegExp, string][] = [
  [/\b(?:(?:with|and|has|but) )?(?:no added|zero added|without added|without any|no|zero|0|without|w\/o|minus) sugars?(?: added)?\b/g, ' nosugar '],
  [/\bsugar[ -]?(?:free|less)\b/g, ' nosugar '],
  [/\bunsweetened\b/g, ' nosugar '],
  [/\b(?:no|zero|0)[ -]?(?:calories?|cal)\b/g, ' nosugar '],
  [new RegExp(`\\bdiet (?=(?:[a-z]+ )?(?:${DIETABLE})\\b)`, 'g'), ' nosugar '],
  [new RegExp(`\\bzero (?=(?:${FIZZY})\\b)`, 'g'), ' nosugar '],
  [new RegExp(`\\b(${FIZZY})(?: can)? (?:zero|max|light|lite)\\b`, 'g'), ' nosugar $1 '],
];

const DRINK = 'lattes?|cappuccinos?|flat whites?|mochas?|hot chocolates?';
const KIND = '(?:vanilla|caramel|pumpkin spice|chai|matcha) ';
const MILKY = new RegExp(`\\b(iced )?(oat|almond|soya?|coconut|cashew)(?: ?milk)? (iced )?(${KIND})?(${DRINK})\\b`, 'g');
const MILKY_AFTER = new RegExp(`\\b((?:iced )?(?:${KIND})?(?:${DRINK})) (?:with|w/|made with) (oat|almond|soya?|coconut|cashew) ?milk\\b`, 'g');
/** USDA has one version of each for all plant milks. */
const PLANT_MILK: Record<string, number> = {
  Latte: 2710388, 'Iced latte': 2710433, 'Vanilla latte': 2710391, Cappuccino: 2710474, Mocha: 2710412, 'Hot chocolate': 2705475,
};

/** The same drink made with plant milk, or a note that it's counted with cow's milk. */
export function withPlantMilk(food: CommonFood, milk: string): { food: CommonFood; name: string; note?: string } {
  const same = foodById(PLANT_MILK[food.name]);
  const name = `${milk[0].toUpperCase()}${milk.slice(1)} milk ${food.name.toLowerCase()}`;
  if (same) return { food: { ...food, parts: [{ food: same, grams: food.parts[0].grams }] }, name };
  return { food, name: food.name, note: `Counted with ordinary milk: there’s no ${food.name.toLowerCase()} with ${milk} milk in the list.` };
}

const SUB_FILLING = 'turkey|ham|tuna|meatball|chicken|steak|italian|blt|veggie|roast beef|club|cheesesteak|salami';
const SUB = new RegExp(`\\b(subway|foot ?long|(?:6|12|six|twelve)(?: |-)?(?:inch|in\\b|["”″])).*?\\b(?:${SUB_FILLING})s?\\b(?:(?: and)? (?:${SUB_FILLING}|breast|teriyaki|cheese)\\b)*`);
const NOT_SUB = /\b(?:subs?|sandwich(?:es)?|hoagie|melt|roll|wrap|salad|bowl|pizza|soup|pie|cake|cookies?|hot ?dog|quesadilla)\b/;
/** "Subway 6 inch turkey", "footlong tuna": a sub, though nobody says so. */
const asSub = (part: string) => (NOT_SUB.test(part) ? part : part.replace(SUB, (all) => `${all} sub`)).replace(/\b((?:ham|turkey|tuna|chicken|egg|roast beef|pastrami)(?: salad)?) on (?:wheat|white|rye)(?: bread| toast)?\b(?! (?:rolls?|rice))/, '$1 sandwich')
    .replace(/(\b(?:sub|sandwich|blt|and cheese)) on (?:wheat|white|rye)\b(?! (?:bread|toast|rolls?|rice))/, '$1');

/** In lower case. Calories become one word, "kcal300"; anything meaning sugar-free becomes "nosugar". */
export function plainWords(text: string): string {
  let t = versionWords(inDigits(text))
    .replace(/(\d),(?=\d{3}(?!\d))/g, '$1')
    .replace(/\bw\/o\b/g, 'without')
    .replace(/\b(?:hold the|minus|sans)\b/g, 'without')
    .replace(/\b(?:alcohol[ -]?free|non[ -]?alcoholic|no alcohol|zero alcohol|0(?:\.0)?% (?=beer|lager|wine))/g, 'nonalcoholic ')
    .replace(/\b(?:soda|sparkling|fizzy|carbonated) water\b|\bclub soda\b|\bseltzer\b/g, 'water')
    .replace(/\b7[ -]?up\b/g, 'soda')
    .replace(/\bavo\b/g, 'avocado')
    .replace(/\bchx\b/g, 'chicken')
    .replace(/\btendies\b/g, 'tenders')
    // "Salad instead of fries": the fries weren't eaten.
    .replace(/\b(?:instead|in place) of (?:an? |the |my |any )?[a-z]+(?: (?:milk|fries|chips|bread|rice|potatoes|sauce|cheese))?/g, ' ')
    // A shop's name isn't a food.
    .replace(/\btaco bell(?:['’]?s)?(?= [a-z\d])/g, '')
    .replace(/\btaco bell\b/g, 'tacobell')
    .replace(/\bdry (?=white|red|ros[eé]|wine|martini|cider|sherry|roast|rub|cured|aged)/g, '')
    // "Omelette with 3 eggs" says how big it is, not that three more were eaten.
    .replace(/\b(\d+|one|two|three|four|five|six)[ -]egg ((?:(?!and an? |with |plus )[a-z]+ ){0,4}(?:omelett?e?s?|frittatas?))\b/g, 'eggs$1 $2')
    .replace(/\bscrambled eggs? (?:with|made with|from|of|using) (\d+|one|two|three|four|five|six) eggs?\b/g, '$1 scrambled eggs')
    .replace(/((?:(?!and |with |plus |an? )\b[a-z]+ ){0,3}(?:omelett?e?s?|frittatas?)) (?:with|made with|made from|from|of|using) (\d+|one|two|three|four|five|six) eggs?\b/g, 'eggs$2 $1')
    // Street tacos are made on the small tortillas.
    .replace(/\b((?:[a-z]+ ){0,2})street (tacos?)\b/g, 'small $1$2')
    .split(/([,;+|\n])/)
    .map(asSub)
    .join('')
    .replace(/\bsugar snap peas?\b/g, 'peas')
    // "cheese-free pizza" is a pizza without cheese, and as hard to count.
    .replace(/\b(bun|bread|cheese|rice|meat|mayo|egg|bacon)[ -]free ([a-z]+)/g, '$2 without $1');
  // "Oat milk latte" is one drink, not a glass of oat milk and a latte.
  t = t.replace(MILKY, (all, iced, milk, iced2, kind, drink) => ` nondairy${milk} ${iced ?? iced2 ?? ''}${kind ?? ''}${drink} `).replace(MILKY_AFTER, ' nondairy$2 $1 ');
  for (const [pattern, to] of SUGARLESS) t = t.replace(pattern, to);
  // "coke, no sugar" is still about the coke.
  t = t.replace(/[,;]\s*nosugar\s*(?=$|[,;]|and\b|with\b)/g, ' nosugar ');
  return t
    .replace(/(\d+(?:\.\d+)?)\s*-?\s*(?:k ?cals?|cals?|calories?|kilocalories|calory)\b\.?/g, (_, n) => ` kcal${Number(n)} `)
    .replace(/(\d+(?:\.\d+)?)\s*-?\s*(?:kjs?|kilojoules?)\b/g, (_, n) => ` kcal${Math.round(Number(n) / 4.184)} `)
    .replace(/\bcalories? (?:of|from|in)\b/g, ' ');
}

/** Whether "no sugar" changes nothing: the everyday version has none added. Milk has about 5 g per 100 g of its own. */
export const notSweet = (name: string, sugar: number) => sugar < 6 || /^(greek yogurt|oatmeal|porridge|[\w ]*juice|applesauce|unsweetened)\b/i.test(name) || FREE.test(name);

const FREE = /sugar.free|no sugar added|unsweetened|\bdiet\b(?! frozen)/i;

export const isSugarFree = (name: string) => FREE.test(name);

/** USDA's sugar-free version of an everyday food. */
const SUGAR_FREE: [RegExp, number][] = [
  [/energy drink/i, 2710768],
  [/lemonade/i, 2710514],
  [/^jam/i, 2710304],
  [/jello/i, 2710313],
  [/pudding/i, 2705693],
  [/^candy/i, 2710370],
  [/^(milk |dark )?chocolate$/i, 2710349],
  [/almond milk/i, 2705409],
  [/soy milk/i, 2705405],
  [/iced tea/i, 2710517],
  [/cookie|oreo/i, 2707988],
  [/popsicle/i, 2710321],
  [/^yogurt$/i, 2705417], // plain: only the milk's own sugar
];
const SOFT_DRINK = 2710542;

const ownSugar = (typed: string) => `Even with none added, ${typed.toLowerCase()} has sugar of its own, and it’s counted here.`;
const lower = (s: string) => s.toLowerCase();

/** The sugar-free version of a food; or the ordinary one, with a note to say so unless it makes no difference. */
export function noSugar(food: CommonFood, typed: string): { food: CommonFood; name?: string; note?: string } {
  // A dish with sugar as one of its parts: "coffee with cream and sugar", no sugar.
  const parts = food.parts.filter((p) => !/^Sugar\b/.test(p.food.name));
  if (parts.length && parts.length < food.parts.length) return { food: { ...food, parts } };
  const plain = food.parts[0].food;
  const id = food.name === 'Cola' || food.name === 'Diet soda' ? SOFT_DRINK : SUGAR_FREE.find(([p]) => p.test(food.name))?.[1];
  const same = foodById(id ?? findSugarFree(food.name));
  // Never more calories than the ordinary one: "hot chocolate" isn't a mug of the dry powder.
  const found = same && same.per100.kcal <= plain.per100.kcal * 1.1 ? same : null;
  const named = id === 2705417 ? 'Plain yogurt' : `Sugar-free ${lower(typed)}`;
  // "Sugar-free apple juice" would be untrue: nothing is added, but there's plenty in it.
  if (found && found.sugar >= 8) return { food: { ...food, parts: [{ food: found, grams: food.parts[0].grams }] }, note: ownSugar(typed) };
  if (found) return { food: { ...food, parts: [{ food: found, grams: food.parts[0].grams }] }, name: named };
  if (notSweet(food.name, plain.sugar)) return plain.sugar >= 8 ? { food, note: ownSugar(typed) } : { food };
  return {
    food,
    note: `There’s no sugar-free ${lower(typed)} in the list, so this is ordinary ${lower(typed)}. Use the numbers on the pack if you have it.`,
  };
}

export function findSugarFree(name: string): number | undefined {
  if (commonFoods().some((c) => c.name === name && c.parts.length > 1)) return undefined;
  const want = [...normalise(name), 'chewing'];
  for (const q of [name, `${name} sugar free`, `${name.split(' ').at(-1)} sugar free`]) {
    const hit = findFoods(q, 200).find((h) => FREE.test(h.name) && want.includes(normalise(h.name)[0]) && !/dry|powder|mix\b/i.test(h.name));
    if (hit) return hit.items()[0].usdaId;
  }
}
