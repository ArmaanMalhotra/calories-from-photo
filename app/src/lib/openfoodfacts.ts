/**
 * Barcode lookups via Open Food Facts (https://world.openfoodfacts.org), a free,
 * open database of packaged foods. Data licence: ODbL — credit is shown in the app.
 * Only the barcode number is sent; no personal data.
 */
import type { Macros, MoreNutrients } from './nutrition';

export interface PackagedFood {
  barcode: string;
  name: string;
  brand: string;
  per100: Macros;
  /** Grams (or ml) in one serving, if the product lists it. */
  servingGrams: number | null;
  servingLabel: string | null;
  /** It lists calories but no protein, carbs or fat. */
  caloriesOnly?: boolean;
  /** Total pack size in grams, if known. */
  packageGrams: number | null;
  imageUrl: string | null;
  more: MoreNutrients;
  categories: string[];
}

// Open Food Facts asks apps to identify themselves. No personal info here.
const USER_AGENT = 'calories-from-photo/0.1 (https://github.com/ArmaanMalhotra/calories-from-photo)';
const FIELDS = [
  'code', 'product_name', 'generic_name', 'brands', 'nutriments', 'serving_size', 'serving_quantity',
  'product_quantity', 'image_front_small_url', 'categories_tags',
].join(',');

const num = (v: unknown): number | null => {
  const n = typeof v === 'number' ? v : typeof v === 'string' ? parseFloat(v) : NaN;
  return Number.isFinite(n) ? n : null;
};

/** Pure parser, separated for testing. Returns null if the product lacks usable nutrition data. */
export function parseOffProduct(json: any, barcode: string): PackagedFood | null {
  if (!json || json.status !== 1 || !json.product) return null;
  const p = json.product;
  const n = p.nutriments ?? {};
  let kcal = num(n['energy-kcal_100g']);
  if (kcal == null) {
    const kj = num(n['energy-kj_100g']) ?? num(n['energy_100g']); // energy_100g is in kJ
    if (kj != null) kcal = kj / 4.184;
  }
  const protein = num(n['proteins_100g']);
  const carbs = num(n['carbohydrates_100g']);
  const fat = num(n['fat_100g']);
  if (kcal == null && protein == null && carbs == null && fat == null) return null;

  // Some products only have the serving as text: "2 cookies (28 g)".
  const written = /([\d.,]+)\s*(g|gr|grams?|ml)\b/i.exec(String(p.serving_size ?? ''));
  const servingGrams = num(p.serving_quantity) ?? (written ? num(written[1].replace(',', '.')) : null);
  const [fiber, sugar, sodium] = [num(n.fiber_100g), num(n.sugars_100g), num(n.sodium_100g)];
  return {
    barcode: String(p.code ?? barcode),
    name: String(p.product_name || p.generic_name || 'Packaged food').trim(),
    brand: String(p.brands ?? '').split(',')[0].trim(),
    per100: {
      kcal: kcal ?? (protein ?? 0) * 4 + (carbs ?? 0) * 4 + (fat ?? 0) * 9,
      protein: protein ?? 0,
      carbs: carbs ?? 0,
      fat: fat ?? 0,
    },
    ...(protein == null && carbs == null && fat == null ? { caloriesOnly: true } : null),
    servingGrams: servingGrams && servingGrams > 0 ? servingGrams : null,
    servingLabel: p.serving_size ? String(p.serving_size) : null,
    packageGrams: num(p.product_quantity),
    imageUrl: p.image_front_small_url ?? null,
    more: {
      ...(fiber == null ? null : { fiber }),
      ...(sugar == null ? null : { sugar }),
      ...(sodium == null ? null : { sodiumMg: sodium * 1000 }),
    },
    categories: Array.isArray(p.categories_tags) ? p.categories_tags.map(String) : [],
  };
}

export class BarcodeLookupError extends Error {}

export async function lookupBarcode(barcode: string): Promise<PackagedFood | null> {
  const code = barcode.replace(/\D/g, '');
  if (code.length < 8) return null;
  let res: Response;
  try {
    res = await fetch(`https://world.openfoodfacts.org/api/v2/product/${code}.json?fields=${FIELDS}`, {
      headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' },
    });
  } catch {
    throw new BarcodeLookupError('Couldn’t reach Open Food Facts. Check your internet connection.');
  }
  if (res.status === 404) return null;
  if (!res.ok) throw new BarcodeLookupError(`Open Food Facts returned an error (${res.status}). Try again shortly.`);
  return parseOffProduct(await res.json(), code);
}
