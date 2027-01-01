/**
 * The backup file and the spreadsheet: pure functions, no storage or browser calls.
 *
 * A backup is one JSON file holding everything the app knows, photos included. A file someone
 * opens could come from anywhere, so reading one checks every field and drops what doesn't fit.
 */
import { emptyExtras, type Extras } from './extras';
import { ACTIVITY_FACTORS, calculateTargets, GOAL_LABELS, MIN_KCAL, noDeficitReason, validateProfile, type Profile } from './goals';
import { totalMore, type MyFood } from './my-foods';
import { CALORIES_ONLY, itemMacros, kcalRange, roundMacros, totalMacros, UNCERTAINTY, type MealItem, type MoreNutrients } from './nutrition';
import type { Meal, StoredProfile, WeightEntry } from './db';

export const BACKUP_FORMAT = 1;
const APP = 'calories-from-photo';

export interface BackupMeal extends Omit<Meal, 'id' | 'kcalOnly' | 'partly'> {
  provider: string | null;
  createdAt: string;
}

export interface Backup {
  profile: StoredProfile | null;
  meals: BackupMeal[];
  weights: WeightEntry[];
  extras: Extras;
  /** Data URLs by the name the meals use for them ("photo:…"). */
  photos: Record<string, string>;
}

/** The file in pieces, so hundreds of photos never have to fit in one string. */
export async function* writeBackup(b: Omit<Backup, 'photos'>, readPhoto: (ref: string) => Promise<string | null>, now = new Date()) {
  const { backup: _when, ...extras } = b.extras;
  const head = { app: APP, format: BACKUP_FORMAT, exportedAt: now.toISOString(), profile: b.profile, weights: b.weights, extras, meals: b.meals };
  yield JSON.stringify(head).slice(0, -1) + ',"photos":{';
  let first = true;
  for (const ref of new Set(b.meals.map((m) => m.photoUri))) {
    const data = ref?.startsWith('photo:') ? await readPhoto(ref) : null;
    if (!data) continue;
    yield `${first ? '' : ','}${JSON.stringify(ref)}:${JSON.stringify(data)}`;
    first = false;
  }
  yield '}}';
}

export class BackupError extends Error {}

// ---------- Reading ----------

type Raw = Record<string, unknown>;
const isObj = (v: unknown): v is Raw => typeof v === 'object' && v !== null && !Array.isArray(v);
const list = (v: unknown): Raw[] => (Array.isArray(v) ? v.filter(isObj) : []);
const text = (v: unknown, max = 200): string | undefined => (typeof v === 'string' && v.trim() ? v.slice(0, max) : undefined);
const num = (v: unknown, max: number): number | null => (typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= max ? v : null);
const moment = (v: unknown): string | null => {
  const t = typeof v === 'string' ? new Date(v).getTime() : NaN;
  return Number.isNaN(t) ? null : new Date(t).toISOString();
};
const isDay = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(new Date(`${v}T12:00:00`).getTime());
const PHOTO = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/;
/** Product pictures come from Open Food Facts; no other address is loaded because a file said so. */
const PRODUCT_PICTURE = /^https:\/\/images\.openfoodfacts\.(org|net)\/[\w\-./]+$/;

/**
 * Wide on purpose. A meal this app once saved must come back exactly, even one with an amount it would
 * refuse today: Today points those out (see mealProblem), and the person decides.
 */
const MOST = 1e12;

export function readItem(v: unknown): MealItem | null {
  if (!isObj(v) || !isObj(v.per100)) return null;
  const name = text(v.name);
  const grams = num(v.grams, MOST);
  const [kcal, protein, carbs, fat] = [num(v.per100.kcal, MOST), num(v.per100.protein, MOST), num(v.per100.carbs, MOST), num(v.per100.fat, MOST)];
  if (!name || grams === null || kcal === null) return null;
  const source = v.source as MealItem['source'];
  const confidence = v.confidence as MealItem['confidence'];
  const item: MealItem = {
    name,
    grams,
    per100: { kcal, protein: protein ?? 0, carbs: carbs ?? 0, fat: fat ?? 0 },
    source: ['usda', 'ai', 'barcode', 'label', 'mine'].includes(source) ? source : 'ai',
    confidence: typeof confidence === 'string' && Object.hasOwn(UNCERTAINTY, confidence) ? confidence : 'low',
  };
  for (const k of ['sourceLabel', 'usdaName', 'usdaSearch', 'note', 'dish'] as const) {
    const s = text(v[k]);
    if (s) item[k] = s;
  }
  if (typeof v.usdaId === 'number' && Number.isInteger(v.usdaId)) item.usdaId = v.usdaId;
  if (v.isHiddenFat === true) item.isHiddenFat = true;
  if (v.noWeight === true) item.noWeight = true;
  if (Array.isArray(v.maybeAlso)) item.maybeAlso = v.maybeAlso.flatMap((n) => text(n, 80) ?? []).slice(0, 12);
  const portions = list(v.portions).flatMap((p) => {
    const label = text(p.label, 60);
    const g = num(p.grams, MOST);
    return label && g ? [{ label, grams: g }] : [];
  });
  if (portions.length) item.portions = portions.slice(0, 8);
  if (isObj(v.more)) {
    const more: MoreNutrients = {};
    for (const [k, max] of [['fiber', MOST], ['sugar', MOST], ['sodiumMg', MOST]] as const) {
      const n = num(v.more[k], max);
      if (n !== null) more[k] = n;
    }
    item.more = more;
  }
  return item;
}

function readMyFood(v: Raw): MyFood | null {
  const id = text(v.id, 40);
  const name = text(v.name);
  const items = list(v.items).map(readItem).filter((i) => i !== null);
  const kind = (['food', 'recipe', 'meal'] as const).find((k) => k === v.kind);
  if (!id || !name || !kind || !items.length) return null;
  if (kind !== 'recipe') return { id, kind, name, items };
  const from = isObj(v.recipe) ? list(v.recipe.items).map(readItem).filter((i) => i !== null) : [];
  const servings = isObj(v.recipe) ? num(v.recipe.servings, 100) : null;
  return from.length && servings ? { id, kind, name, items, recipe: { items: from, servings } } : null;
}

function readExtras(v: unknown): Extras {
  const e = emptyExtras();
  if (!isObj(v)) return e;
  e.foods = list(v.foods).map(readMyFood).filter((f) => f !== null);
  if (isObj(v.track)) for (const k of ['water', 'exercise', 'more', 'eatBack'] as const) if (v.track[k] === true) e.track[k] = true;
  if (isObj(v.water)) for (const [day, ml] of Object.entries(v.water)) if (isDay(day) && num(ml, 20000)) e.water[day] = ml as number;
  for (const x of list(v.exercise)) {
    const [id, name, minutes, kcal] = [text(x.id, 40), text(x.name, 80), num(x.minutes, 1440), num(x.kcal, 10000)];
    if (id && name && isDay(x.day) && minutes !== null && kcal !== null) e.exercise.push({ id, day: x.day, name, minutes, kcal });
  }
  return e;
}

function readProfile(v: unknown): StoredProfile | null {
  if (!isObj(v)) return null;
  const p = { sex: v.sex, age: v.age, heightCm: v.heightCm, weightKg: v.weightKg, activity: v.activity, goal: v.goal } as Profile;
  const known =
    typeof p.sex === 'string' && Object.hasOwn(MIN_KCAL, p.sex) &&
    typeof p.activity === 'string' && Object.hasOwn(ACTIVITY_FACTORS, p.activity) &&
    typeof p.goal === 'string' && Object.hasOwn(GOAL_LABELS, p.goal);
  if (!known || [p.age, p.heightCm, p.weightKg].some((n) => typeof n !== 'number') || validateProfile(p)) return null;
  const ours = calculateTargets(p);
  const t = isObj(v.targets) ? v.targets : {};
  const [kcal, protein, carbs, fat] = [num(t.kcal, 10000), num(t.protein, 1000), num(t.carbs, 2000), num(t.fat, 1000)];
  // The same limits as setting a target in the app: a file can't bring in one that is too low.
  const least = noDeficitReason(p) ? ours.kcal : MIN_KCAL[p.sex];
  const safe = kcal !== null && protein !== null && carbs !== null && fat !== null && kcal >= least;
  return { ...p, units: v.units === 'imperial' ? 'imperial' : 'metric', targets: safe ? { kcal, protein, carbs, fat } : ours };
}

export interface ReadResult extends Backup {
  /** Entries that couldn't be read. */
  skipped: number;
}

export function readBackup(json: string): ReadResult {
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    throw new BackupError('That file isn’t a backup from this app. Look for one named “calorie-log-backup”.');
  }
  if (!isObj(raw) || raw.app !== APP || typeof raw.format !== 'number' || !Array.isArray(raw.meals))
    throw new BackupError('That file isn’t a backup from this app. Look for one named “calorie-log-backup”.');
  if (raw.format > BACKUP_FORMAT) throw new BackupError('That backup was made by a newer version of the app. Reload this page and try again.');

  const photos: Record<string, string> = {};
  if (isObj(raw.photos))
    for (const [ref, data] of Object.entries(raw.photos)) if (ref.startsWith('photo:') && typeof data === 'string' && PHOTO.test(data)) photos[ref] = data;

  const meals: BackupMeal[] = [];
  for (const m of list(raw.meals)) {
    const eatenAt = moment(m.eatenAt);
    const createdAt = moment(m.createdAt) ?? eatenAt;
    const items = list(m.items).map(readItem).filter((i) => i !== null);
    const name = text(m.name);
    if (!eatenAt || !createdAt || !isDay(m.day) || !name || !items.length) continue;
    const range = kcalRange(items);
    const photo = typeof m.photoUri === 'string' ? m.photoUri : '';
    meals.push({
      day: m.day,
      eatenAt,
      createdAt,
      name,
      items,
      photoUri: Object.hasOwn(photos, photo) || PRODUCT_PICTURE.test(photo) ? photo : null,
      provider: text(m.provider, 40) ?? null,
      ...roundMacros(totalMacros(items)),
      kcalLow: Math.round(range.low),
      kcalHigh: Math.round(range.high),
    });
  }
  const weights: WeightEntry[] = [];
  for (const w of list(raw.weights)) if (isDay(w.day) && typeof w.kg === 'number' && w.kg >= 20 && w.kg <= 400) weights.push({ day: w.day, kg: w.kg });

  return {
    profile: readProfile(raw.profile),
    meals,
    weights,
    extras: readExtras(raw.extras),
    photos,
    skipped: raw.meals.length - meals.length,
  };
}

// ---------- Spreadsheets ----------

/** Text cells that start like a formula would be run by a spreadsheet, so they get a leading apostrophe. */
function cell(v: string | number): string {
  if (typeof v === 'number') return String(v);
  const s = /^[=+\-@\t\r]/.test(v) ? `'${v}` : v;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
/** The first character tells Excel the file is UTF-8, so "crème brûlée" survives. */
const csv = (rows: (string | number)[][]) => '\uFEFF' + rows.map((r) => r.map(cell).join(',')).join('\r\n') + '\r\n';
const round1 = (n: number) => Math.round(n * 10) / 10;
/** Unknown stays empty; a zero would be a claim. */
const some = (n: number | undefined) => (n === undefined ? '' : round1(n));
const SOURCE: Record<MealItem['source'], string> = { usda: 'USDA', ai: 'AI estimate', barcode: 'Barcode', label: 'Nutrition label', mine: 'My foods' };

/** One row per food, oldest first. */
export function mealsCsv(meals: Pick<BackupMeal, 'day' | 'eatenAt' | 'name' | 'items'>[]): string {
  const time = (iso: string) => {
    const d = new Date(iso);
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  };
  return csv([
    ['Date', 'Time', 'Meal', 'Food', 'Grams', 'Calories (kcal)', 'Protein (g)', 'Carbs (g)', 'Fat (g)', 'Fibre (g)', 'Sugar (g)', 'Sodium (mg)', 'Numbers from'],
    ...[...meals]
      .sort((a, b) => a.eatenAt.localeCompare(b.eatenAt))
      .flatMap((m) =>
        m.items.map((i) => {
          const x = itemMacros(i);
          const more = totalMore([i]);
          const gram = (n: number) => (i.note === CALORIES_ONLY ? '' : round1(n));
          return [m.day, time(m.eatenAt), m.name, i.name, i.noWeight ? '' : Math.round(i.grams), Math.round(x.kcal), gram(x.protein), gram(x.carbs), gram(x.fat), some(more.fiber), some(more.sugar), more.sodiumMg === undefined ? '' : Math.round(more.sodiumMg), SOURCE[i.source]];
        })
      ),
  ]);
}

export const weightsCsv = (weights: WeightEntry[]) => csv([['Date', 'Weight (kg)', 'Weight (lb)'], ...weights.map((w) => [w.day, round1(w.kg), round1(w.kg / 0.45359237)])]);

/** Water and exercise by day, one thing per row. */
export const otherCsv = (e: Pick<Extras, 'water' | 'exercise'>) =>
  csv([
    ['Date', 'What', 'Amount', 'Unit', 'Calories used (kcal)'],
    ...[
      ...Object.entries(e.water).filter(([, ml]) => ml > 0).map(([day, ml]) => [day, 'Water', ml, 'ml', '']),
      ...e.exercise.map((x) => [x.day, x.name, x.minutes, 'minutes', x.kcal]),
    ].sort((a, b) => String(a[0]).localeCompare(String(b[0]))),
  ]);
