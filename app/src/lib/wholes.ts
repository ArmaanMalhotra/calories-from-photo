/** Whole things people eat part of: "half a pizza" is half of all of it, not half a slice. */
import { measurePortion, unitPortion, type Food, type Portion } from './foods';

export interface Whole {
  /** e.g. "pizza" */
  word: string;
  /** Smallest first. One size when there's little doubt. */
  sizes: Portion[];
  /** Asked when more than one size is likely and none was given. */
  question?: string;
  /** Used for a diameter in inches: the grams of the 12-inch size. */
  twelveInch?: number;
}

const portion = (food: Food, re: RegExp) => food.portions.find((p) => re.test(p.label))?.grams;

/** USDA weighs a piece of each size of pizza; small ones are usually cut in 6, medium and large in 8. */
function pizza(food: Food): Whole | null {
  const small = portion(food, /piece, small/);
  const medium = portion(food, /piece, medium/);
  const large = portion(food, /piece, large/);
  if (!small || !medium || !large) return null;
  const sizes = [
    { label: 'small (10″)', grams: small * 6 },
    { label: 'medium (12″)', grams: medium * 8 },
    { label: 'large (14″)', grams: large * 8 },
  ];
  const personal = portion(food, /personal/);
  if (personal) sizes.unshift({ label: 'personal (6″)', grams: personal });
  return { word: 'pizza', sizes, question: 'How big was the pizza?', twelveInch: medium * 8 };
}

const one = (word: string, grams: number | undefined): Whole | null => (grams ? { word, sizes: [{ label: word, grams }] } : null);

export function wholeOf(name: string, food: Food): Whole | null {
  if (/pizza$/i.test(name)) return pizza(food);
  // A 9-inch round cake is usually cut in 12; cheesecake is heavier and cut in 8.
  if (/^cheesecake$/i.test(name)) return one('whole cheesecake', (unitPortion(food)?.grams ?? 0) * 8);
  if (/^(chocolate cake|cake|carrot cake)$/i.test(name)) return one('whole cake', (measurePortion(food, 'slice')?.grams ?? 0) * 12);
  if (/ pie$|^(fruit tart|quiche)$/i.test(name) && !/meat|pot|shepherd|beef/i.test(name)) return one('whole pie', portion(food, /^1 regular pie|^1 quiche \(9/) ?? (measurePortion(food, 'slice')?.grams ?? 0) * 8);
  if (/^(bread|whole wheat bread|sourdough bread|toast)$/i.test(name)) return one('loaf', (measurePortion(food, 'slice')?.grams ?? 28) * 20);
  if (/^baguette$/i.test(name)) return one('baguette', 250);
  if (/^garlic bread$/i.test(name)) return one('loaf', portion(food, /^1 baguette/));
  if (/^watermelon$/i.test(name)) return one('watermelon', 4518); // USDA: 15 inches long, rind removed
  if (/^roast chicken$/i.test(name)) return one('chicken', (portion(food, /^1\/2 chicken/) ?? 300) * 2);
  return null;
}
