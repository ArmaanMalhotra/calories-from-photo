/**
 * How much of a packaged food people have, when Open Food Facts doesn't list a serving: the pack's
 * category is matched to a USDA food, and that food's household measures are offered.
 */
import { foodById, fraction, portionChoices, shortLabel, typicalGrams, type Food, type Portion } from './foods';

/** Open Food Facts category → USDA food. The most specific category wins. */
const LIKE: Record<string, number> = {
  'hazelnut-spreads': 2710289, 'chocolate-spreads': 2710289, 'peanut-butters': 2707537, 'nut-butters': 2707537,
  jams: 2710301, honeys: 2710281, butters: 2710154, margarines: 2710154, mayonnaises: 2710204, ketchup: 2709733, 'tomato-ketchup': 2709733,
  'cream-cheeses': 2705760, cheeses: 2705709, hummus: 2707402, salsas: 2709736, 'olive-oils': 2710186, 'vegetable-oils': 2710186,
  biscuits: 2707899, cookies: 2707899, 'biscuits-and-cakes': 2707899, crackers: 2708132, 'potato-crisps': 2709421, crisps: 2709421, 'tortilla-chips': 2708202, popcorn: 2708216,
  chocolates: 2710328, candies: 2710325, 'gummy-candies': 2710359, 'ice-creams': 2705629, muffins: 2707829, croissants: 2707678,
  'cereal-bars': 2708101, 'protein-bars': 2708101, 'breakfast-cereals': 2708445, mueslis: 2708461, granolas: 2708461,
  yogurts: 2705414, 'fermented-milk-products': 2705414, milks: 2705384, 'soy-milks': 2705404, 'oat-milks': 2705412, 'almond-milks': 2705410,
  breads: 2707598, 'wholemeal-breads': 2707709, nuts: 2707484, almonds: 2707485, peanuts: 2707512,
  colas: 2710541, sodas: 2710541, 'orange-juices': 2709186, 'fruit-juices': 2709186, 'energy-drinks': 2710756, beers: 2710616, wines: 2710688,
  'canned-tunas': 2706311, 'tomato-soups': 2709757, hams: 2706206,
};

export interface PackInfo {
  servingGrams: number | null;
  /** As printed, e.g. "2 cookies (28 g)". */
  servingLabel: string | null;
  packageGrams: number | null;
  /** Most general first, as Open Food Facts lists them. */
  categories: string[];
}

/** "2 tablespoons", when the usual serving is a neat number of one of USDA's measures. */
function inMeasures(food: Food, grams: number): string | null {
  for (const p of food.portions) {
    const word = shortLabel(p.label).replace(/^1 /, '');
    const n = grams / p.grams;
    if (!/^(tablespoon|teaspoon|cup|slice|bar|piece)$/.test(word) || ![0.5, 1, 1.5, 2, 3, 4].includes(n)) continue;
    return `${fraction(n)} ${word}${n > 1 ? 's' : ''}`;
  }
  return null;
}

/** The amounts to offer, the one to start from, and where that one comes from. */
export function packPortions(p: PackInfo): { portions: Portion[]; start: number; source: string } {
  const portions: Portion[] = [];
  const add = (label: string, grams: number) => {
    if (grams > 0 && !portions.some((x) => Math.abs(x.grams - grams) < 1 || x.label === label)) portions.push({ label, grams });
  };
  let source = '';

  if (p.servingGrams) {
    add('1 serving', p.servingGrams);
    const said = p.servingLabel?.replace(/\s*\(?\s*[\d.,]+\s*(g|gr|grams?|ml)\s*\)?\s*/gi, ' ').trim();
    source = `The serving on the pack${said && said.length < 40 && /[a-z]/i.test(said) && !/^\d*\s*serving/i.test(said) ? ` (${said})` : ''}.`;
  } else {
    const id = [...p.categories].reverse().map((c) => LIKE[c.replace(/^en:/, '')]).find((x) => x !== undefined);
    const food = foodById(id);
    if (food) {
      const usual = typicalGrams(food);
      const measures = portionChoices(food).filter((x) => x.grams <= (p.packageGrams ?? Infinity));
      add(inMeasures(food, usual) ?? '1 serving', usual);
      measures.slice(0, 2).forEach((m) => add(m.label, m.grams));
      source = `The pack’s serving isn’t listed, so this is USDA’s usual serving of ${food.name.split(',')[0].toLowerCase()}.`;
    }
  }
  if (p.packageGrams && p.packageGrams <= 1000) {
    if (p.packageGrams > 150) add('Half the pack', p.packageGrams / 2);
    add('Whole pack', p.packageGrams);
    if (!source && p.packageGrams <= 100) source = 'The whole pack.';
  }
  const start = source ? portions[0]?.grams : undefined;
  if (portions.length < 4) add('100 g', 100);
  return { portions, start: start ?? 100, source: source || 'No serving is listed for this product. Check the pack and set your amount.' };
}
