/**
 * Words that pick another version of a food: weighed before cooking, or with less fat. They change the calories
 * a lot, so each one either finds USDA's entry for that version or is said not to have been used.
 */
import { foodById, type CommonFood } from './foods';

export type Version = 'uncooked' | 'dried' | 'nonfat' | 'lowfat';

/** USDA's entry before cooking, by everyday name. */
const UNCOOKED: Record<string, number> = {
  'Plain pasta': 169736, 'Pasta with tomato sauce': 169736, 'White rice': 168877, 'Brown rice': 169703, Quinoa: 168874, Couscous: 169699, Lentils: 172420, Oatmeal: 2708489, 'Dry oats': 2708489,
  Chickpeas: 173756, 'Black beans': 173734, 'Kidney beans': 175193, Ramen: 171177, Udon: 169731,
  'Grilled chicken breast': 171077, 'Chicken thigh': 173627, 'Chicken drumstick': 172373, 'Chicken wings': 172390, 'Roast chicken': 171447, 'Roast turkey': 174515, 'Ground turkey': 171505,
  'Ground beef': 2705853, 'Hamburger patty': 174036, Steak: 168728, 'Roast beef': 168728, 'Pork chop': 168286, 'Roast pork': 168312, Bacon: 168277, Sausage: 171631,
  'Grilled salmon': 2706284, 'Baked white fish': 171955, 'Tuna steak': 175159, Tuna: 175159, Shrimp: 175179,
  'Baked potato': 170026, 'Boiled potatoes': 170026, 'Roast potatoes': 170026, 'Mashed potatoes': 170026, 'Sweet potato': 168482,
  Egg: 2707152, 'Egg whites': 2707168, Spinach: 2709614, Broccoli: 2709643, 'Green beans': 2709769, Peas: 2709797, Mushrooms: 2709793, 'Cooked carrots': 2709660, Carrots: 2709660,
};

/** Dried fruit, which has several times the calories of fresh. */
const DRIED: Record<string, number> = {
  Apple: 2709196, Banana: 2709200, Blueberries: 2709198, Cherries: 2709199, Fig: 2709204, Mango: 2709205, Papaya: 2709206, Peach: 2709207, Pear: 2709208, Pineapple: 2709210, Plum: 2709211, Tomatoes: 2709727,
  Shrimp: 2706366,
};

/** [fat free, low fat]; the same entry twice where USDA has only one. */
const LESS_FAT: Record<string, [number, number]> = {
  Yogurt: [2705420, 2705419], 'Greek yogurt': [2705424, 2705423], 'Flavored yogurt': [2705436, 2705435],
  Latte: [2710387, 2710387], 'Iced latte': [2710432, 2710432], 'Vanilla latte': [2710390, 2710390], Cappuccino: [2710473, 2710473], Mocha: [2710411, 2710411], 'Hot chocolate': [2705474, 2705474],
  Milk: [2705388, 2705387], 'Whole milk': [2705388, 2705387],
  Cheese: [2705711, 2705710], Mozzarella: [2705725, 2705725], Parmesan: [2705731, 2705729], 'Cream cheese': [2705769, 2705762], 'Cottage cheese': [2705756, 2705756], 'Sour cream': [2705616, 2705615],
  Mayonnaise: [2710235, 2710220], 'Ranch dressing': [2710236, 2710225], Vinaigrette: [2710234, 2710224],
};

export const VERSION_WORD: Record<Version, string> = { uncooked: 'uncooked', dried: 'dried', nonfat: 'fat-free', lowfat: 'low-fat' };
/** Eaten raw as it is, so "raw" says nothing new. */
const RAW_ANYWAY = /\braw\b|nut|almond|cashew|pistachio|seed|milk|honey|sushi|sashimi|oyster|salad|coconut|dried|raisin|date/i;

/** That version of the food, or the ordinary one and a note to say so. */
export function withVersion(food: CommonFood, version: Version, typed: string): { food: CommonFood; name?: string; note?: string } {
  const [first] = food.parts;
  const before = version === 'uncooked' || version === 'dried';
  const id = before ? (UNCOOKED[food.name] ?? (version === 'dried' ? DRIED[food.name] : undefined)) : LESS_FAT[food.name]?.[version === 'nonfat' ? 0 : 1];
  const other = foodById(id);
  typed = typed.replace(/, (uncooked|dried)$/, '');
  const bare = before ? typed.replace(/^(grilled|roast|baked|boiled|plain|cooked) /i, '') : typed;
  const name = food.name === 'Pasta with tomato sauce' ? 'Pasta' : bare[0].toUpperCase() + bare.slice(1);
  if (other) return { food: { ...food, parts: [{ food: other, grams: first.grams }] }, name: before ? `${name}, ${VERSION_WORD[version]}` : `${VERSION_WORD[version][0].toUpperCase()}${VERSION_WORD[version].slice(1)} ${name.toLowerCase()}` };
  const already = before ? RAW_ANYWAY.test(`${food.name} ${first.food.name}`) : first.food.per100.fat < 1;
  return { food, note: already ? undefined : `There’s no ${VERSION_WORD[version]} ${typed.toLowerCase()} in the list, so this is the ordinary one.` };
}

const DAIRY = 'milk';
const LIGHT = 'mayo|mayonnaise|cheese|cheddar|mozzarella|cream cheese|sour cream|yogh?urt|greek yogh?urt|ranch|caesar|dressing|vinaigrette|ice cream';
const WORDS: [RegExp, string][] = [
  // "A latte with skimmed milk" is one drink.
  [/\b((?:iced |vanilla )*(?:lattes?|cappuccinos?|mochas?|flat whites?|hot chocolates?)) (?:with|w\/|made with) (?:skim(?:med)?|non[ -]?fat|fat[ -]?free) milk\b/g, ' versionnonfat $1 '],
  [/\b((?:iced |vanilla )*(?:lattes?|cappuccinos?|mochas?|flat whites?|hot chocolates?)) (?:with|w\/|made with) (?:whole |full[ -]fat |semi[ -]skimmed |2% |dairy |normal |regular )?milk\b/g, ' $1 '],
  [new RegExp(`\\b(?:fat[ -]?free|non[ -]?fat|(?:no|zero) fat|skinny|skim(?:med)?)(?! (?:${DAIRY}|fries|french))\\b`, 'g'), ' versionnonfat '],
  [/(?<![\d.])0 ?%(?: fat)?(?![\w%])/g, ' versionnonfat '],
  [new RegExp(`\\b(?:low(?:er)?|reduced|half)[ -]?fat(?! ${DAIRY})\\b`, 'g'), ' versionlowfat '],
  [new RegExp(`(?<![\\d.])[12] ?%(?: fat)?(?= (?:${LIGHT}))`, 'g'), ' versionlowfat '],
  [new RegExp(`(?<=(?:yogh?urt|cheese) )[12] ?%(?: fat)?(?![\\w%])`, 'g'), ' versionlowfat '],
  [new RegExp(`\\b(?:light|lite)(?= (?:${LIGHT})\\b)`, 'g'), ' versionlowfat '],
  [/\(?\b(?:dry weight|uncooked weight|raw weight|before cooking|when (?:dry|raw|uncooked)|weighed (?:dry|raw|uncooked))\b\)?/g, ' uncooked '],
];

export function versionWords(text: string): string {
  return WORDS.reduce((t, [pattern, to]) => t.replace(pattern, to), text);
}

const MARK: Record<string, Version> = { versionnonfat: 'nonfat', versionlowfat: 'lowfat', uncooked: 'uncooked', raw: 'uncooked', dry: 'uncooked', dried: 'dried' };
export const versionOf = (word: string | undefined): Version | undefined => (word ? MARK[word] : undefined);
