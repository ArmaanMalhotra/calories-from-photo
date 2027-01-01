/**
 * On-device database (SQLite). Everything the user logs stays on their phone.
 */
import type { SQLiteDatabase } from 'expo-sqlite';

import type { Profile, Targets } from './goals';
import { dayKey } from './dates';
import { withDefaults, type Extras } from './extras';
import { unchecked, type LastAmounts, type PastMeal } from './my-foods';
import { CALORIES_ONLY, kcalRange, MAX_KCAL, mealProblem, roundMacros, totalMacros, type Confidence, type Macros, type MealItem } from './nutrition';

export const DB_NAME = 'calai.db';
const DB_VERSION = 3;

export async function migrateDb(db: SQLiteDatabase) {
  const row = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  let version = row?.user_version ?? 0;
  if (version >= DB_VERSION) return;

  if (version === 0) {
    await db.execAsync(`
      PRAGMA journal_mode = WAL;
      PRAGMA foreign_keys = ON;
      CREATE TABLE IF NOT EXISTS profile (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        sex TEXT NOT NULL,
        age INTEGER NOT NULL,
        height_cm REAL NOT NULL,
        weight_kg REAL NOT NULL,
        activity TEXT NOT NULL,
        goal TEXT NOT NULL,
        units TEXT NOT NULL DEFAULT 'metric',
        kcal_target REAL NOT NULL,
        protein_target REAL NOT NULL,
        carbs_target REAL NOT NULL,
        fat_target REAL NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS meals (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        day TEXT NOT NULL,
        eaten_at TEXT NOT NULL,
        name TEXT NOT NULL,
        photo_uri TEXT,
        kcal REAL NOT NULL,
        protein REAL NOT NULL,
        carbs REAL NOT NULL,
        fat REAL NOT NULL,
        kcal_low REAL NOT NULL,
        kcal_high REAL NOT NULL,
        provider TEXT,
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS meals_day ON meals(day);
      CREATE TABLE IF NOT EXISTS meal_items (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        meal_id INTEGER NOT NULL REFERENCES meals(id) ON DELETE CASCADE,
        name TEXT NOT NULL,
        grams REAL NOT NULL,
        kcal_per100 REAL NOT NULL,
        protein_per100 REAL NOT NULL,
        carbs_per100 REAL NOT NULL,
        fat_per100 REAL NOT NULL,
        source TEXT NOT NULL,
        usda_id INTEGER,
        usda_name TEXT,
        usda_search TEXT,
        confidence TEXT NOT NULL,
        note TEXT,
        is_hidden_fat INTEGER NOT NULL DEFAULT 0
      );
    `);
    version = 1;
  }
  if (version === 1) {
    await db.execAsync(`
      CREATE TABLE IF NOT EXISTS weights (
        day TEXT PRIMARY KEY,
        kg REAL NOT NULL,
        logged_at TEXT NOT NULL
      );
    `);
    version = 2;
  }
  if (version === 2) {
    await db.execAsync('CREATE TABLE IF NOT EXISTS extras (id INTEGER PRIMARY KEY CHECK (id = 1), json TEXT NOT NULL);');
    await db.execAsync('ALTER TABLE meal_items ADD COLUMN extra TEXT;');
    version = 3;
  }
  await db.execAsync(`PRAGMA user_version = ${version}`);
}

// ---------- Dates (shared with the web version) ----------

export { addDays, computeStreak, dayKey, eatenAtFor } from './dates';

// ---------- Profile ----------

export interface StoredProfile extends Profile {
  units: 'metric' | 'imperial';
  targets: Targets;
}

export async function getProfile(db: SQLiteDatabase): Promise<StoredProfile | null> {
  const r = await db.getFirstAsync<any>('SELECT * FROM profile WHERE id = 1');
  if (!r) return null;
  return {
    sex: r.sex,
    age: r.age,
    heightCm: r.height_cm,
    weightKg: r.weight_kg,
    activity: r.activity,
    goal: r.goal,
    units: r.units,
    targets: { kcal: r.kcal_target, protein: r.protein_target, carbs: r.carbs_target, fat: r.fat_target },
  };
}

export async function saveProfile(db: SQLiteDatabase, p: StoredProfile) {
  await db.runAsync(
    `INSERT INTO profile (id, sex, age, height_cm, weight_kg, activity, goal, units,
       kcal_target, protein_target, carbs_target, fat_target, updated_at)
     VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       sex = excluded.sex, age = excluded.age, height_cm = excluded.height_cm,
       weight_kg = excluded.weight_kg, activity = excluded.activity, goal = excluded.goal,
       units = excluded.units, kcal_target = excluded.kcal_target,
       protein_target = excluded.protein_target, carbs_target = excluded.carbs_target,
       fat_target = excluded.fat_target, updated_at = excluded.updated_at`,
    p.sex, p.age, p.heightCm, p.weightKg, p.activity, p.goal, p.units,
    p.targets.kcal, p.targets.protein, p.targets.carbs, p.targets.fat,
    new Date().toISOString()
  );
}

// ---------- Meals ----------

export interface MealSummary extends Macros {
  id: number;
  day: string;
  eatenAt: string;
  name: string;
  photoUri: string | null;
  kcalLow: number;
  kcalHigh: number;
  /** How many of the calories are from foods whose protein, carbs and fat aren't known. */
  kcalOnly: number;
  /** The photo may show more than was counted. */
  partly: boolean;
}

export interface Meal extends MealSummary {
  items: MealItem[];
}

const KCAL_ONLY = `(SELECT COALESCE(SUM(i.grams * i.kcal_per100 / 100), 0) FROM meal_items i WHERE i.meal_id = m.id AND i.note = '${CALORIES_ONLY}')`;
const SUMMARY = `m.*, ${KCAL_ONLY} AS kcal_only,
  EXISTS (SELECT 1 FROM meal_items i WHERE i.meal_id = m.id AND i.extra LIKE '%"maybeAlso":[%') AS partly`;

function toSummary(r: any): MealSummary {
  return {
    id: r.id,
    day: r.day,
    eatenAt: r.eaten_at,
    name: r.name,
    photoUri: r.photo_uri,
    kcal: r.kcal,
    protein: r.protein,
    carbs: r.carbs,
    fat: r.fat,
    kcalLow: r.kcal_low,
    kcalHigh: r.kcal_high,
    kcalOnly: Math.round(r.kcal_only),
    partly: !!r.partly,
  };
}

export async function getMealsForDay(db: SQLiteDatabase, day: string): Promise<MealSummary[]> {
  const rows = await db.getAllAsync<any>(`SELECT ${SUMMARY} FROM meals m WHERE m.day = ? ORDER BY m.eaten_at ASC`, day);
  return rows.map(toSummary);
}

export async function getMeal(db: SQLiteDatabase, id: number): Promise<Meal | null> {
  const r = await db.getFirstAsync<any>(`SELECT ${SUMMARY} FROM meals m WHERE m.id = ?`, id);
  if (!r) return null;
  const items = await db.getAllAsync<any>('SELECT * FROM meal_items WHERE meal_id = ? ORDER BY id', id);
  return {
    ...toSummary(r),
    items: items.map((i) => ({
      name: i.name,
      grams: i.grams,
      per100: { kcal: i.kcal_per100, protein: i.protein_per100, carbs: i.carbs_per100, fat: i.fat_per100 },
      source: i.source,
      usdaId: i.usda_id ?? undefined,
      usdaName: i.source === 'usda' ? (i.usda_name ?? undefined) : undefined,
      sourceLabel: i.source === 'barcode' || i.source === 'label' || i.source === 'mine' ? (i.usda_name ?? undefined) : undefined,
      usdaSearch: i.usda_search ?? undefined,
      confidence: i.confidence,
      note: i.note ?? undefined,
      isHiddenFat: i.is_hidden_fat === 1,
      ...(i.extra ? JSON.parse(i.extra) : null),
    })),
  };
}

/** Inserts a new meal (id undefined) or replaces an existing meal's contents. */
export async function saveMeal(
  db: SQLiteDatabase,
  meal: { id?: number; name: string; items: MealItem[]; photoUri?: string | null; eatenAt?: Date; provider?: string }
): Promise<number> {
  const problem = mealProblem(meal.items);
  if (problem?.stop) throw new Error(problem.text);
  const totals = roundMacros(totalMacros(meal.items));
  const range = kcalRange(meal.items);
  const eatenAt = meal.eatenAt ?? new Date();
  let id = meal.id;

  await db.withTransactionAsync(async () => {
    if (id == null) {
      const res = await db.runAsync(
        `INSERT INTO meals (day, eaten_at, name, photo_uri, kcal, protein, carbs, fat, kcal_low, kcal_high, provider, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        dayKey(eatenAt), eatenAt.toISOString(), meal.name, meal.photoUri ?? null,
        totals.kcal, totals.protein, totals.carbs, totals.fat,
        Math.round(range.low), Math.round(range.high), meal.provider ?? null, new Date().toISOString()
      );
      id = res.lastInsertRowId;
    } else {
      await db.runAsync(
        `UPDATE meals SET name = ?, kcal = ?, protein = ?, carbs = ?, fat = ?, kcal_low = ?, kcal_high = ? WHERE id = ?`,
        meal.name, totals.kcal, totals.protein, totals.carbs, totals.fat,
        Math.round(range.low), Math.round(range.high), id
      );
      await db.runAsync('DELETE FROM meal_items WHERE meal_id = ?', id);
    }
    for (const it of meal.items) {
      await db.runAsync(
        `INSERT INTO meal_items (meal_id, name, grams, kcal_per100, protein_per100, carbs_per100, fat_per100,
           source, usda_id, usda_name, usda_search, confidence, note, is_hidden_fat, extra)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        id!, it.name, it.grams, it.per100.kcal, it.per100.protein, it.per100.carbs, it.per100.fat,
        it.source, it.usdaId ?? null, it.usdaName ?? it.sourceLabel ?? null, it.usdaSearch ?? null, it.confidence,
        it.note ?? null, it.isHiddenFat ? 1 : 0,
        it.portions || it.more || it.noWeight || it.dish || it.maybeAlso
          ? JSON.stringify({ portions: it.portions, more: it.more, noWeight: it.noWeight, dish: it.dish, maybeAlso: it.maybeAlso })
          : null
      );
    }
  });
  return id!;
}

/**
 * Deletes a meal. Returns its photo URI only if no other meal still uses that photo
 * ("log again" copies share the original photo), so the caller can safely delete the file.
 */
export async function deleteMeal(db: SQLiteDatabase, id: number): Promise<string | null> {
  const r = await db.getFirstAsync<{ photo_uri: string | null }>('SELECT photo_uri FROM meals WHERE id = ?', id);
  await db.runAsync('DELETE FROM meal_items WHERE meal_id = ?', id);
  await db.runAsync('DELETE FROM meals WHERE id = ?', id);
  const uri = r?.photo_uri ?? null;
  if (!uri) return null;
  const other = await db.getFirstAsync<{ n: number }>('SELECT COUNT(*) AS n FROM meals WHERE photo_uri = ?', uri);
  return (other?.n ?? 0) > 0 ? null : uri;
}

/** Most recent distinct meals (by name), for one-tap "log again". */
export async function getRecentMeals(db: SQLiteDatabase, limit = 12): Promise<MealSummary[]> {
  const rows = await db.getAllAsync<any>(
    `SELECT ${SUMMARY} FROM meals m
     JOIN (SELECT name, MAX(eaten_at) AS last FROM meals GROUP BY name) r
       ON m.name = r.name AND m.eaten_at = r.last
     GROUP BY m.name
     ORDER BY m.eaten_at DESC
     LIMIT ?`,
    limit
  );
  return rows.map(toSummary);
}

/** Copies an existing meal (same foods and portions) to a new time. Returns the new meal id. */
export async function relogMeal(db: SQLiteDatabase, id: number, eatenAt: Date): Promise<number | null> {
  const m = await getMeal(db, id);
  if (!m) return null;
  return saveMeal(db, { name: m.name, items: m.items, photoUri: m.photoUri, eatenAt, provider: 'relog' });
}

// ---------- History & progress ----------

export interface DayTotal {
  day: string;
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
  meals: number;
  /** How many of the calories are from foods whose protein, carbs and fat aren't known. */
  kcalOnly: number;
  /** How many meals may show more than was counted. */
  partly: number;
}

/** Per-day calorie totals between two YYYY-MM-DD days (inclusive). Days with no meals are omitted. */
export async function getDailyTotals(db: SQLiteDatabase, from: string, to: string): Promise<DayTotal[]> {
  return db.getAllAsync<DayTotal>(
    `SELECT day, SUM(kcal) AS kcal, SUM(protein) AS protein, SUM(carbs) AS carbs, SUM(fat) AS fat, COUNT(*) AS meals, SUM(kcal_only) AS kcalOnly, SUM(partly) AS partly
     FROM (SELECT ${SUMMARY} FROM meals m) WHERE day BETWEEN ? AND ? GROUP BY day ORDER BY day`,
    from,
    to
  );
}

/** All distinct days with at least one meal, newest first (for streaks). */
export async function getLoggedDays(db: SQLiteDatabase, limit = 400): Promise<string[]> {
  const rows = await db.getAllAsync<{ day: string }>(
    'SELECT DISTINCT day FROM meals ORDER BY day DESC LIMIT ?',
    limit
  );
  return rows.map((r) => r.day);
}

export interface WeightEntry {
  day: string;
  kg: number;
}

/** One weight per day; logging again on the same day replaces it. */
export async function logWeight(db: SQLiteDatabase, kg: number, day = dayKey()) {
  await db.runAsync(
    `INSERT INTO weights (day, kg, logged_at) VALUES (?, ?, ?)
     ON CONFLICT(day) DO UPDATE SET kg = excluded.kg, logged_at = excluded.logged_at`,
    day,
    kg,
    new Date().toISOString()
  );
}

export async function getWeights(db: SQLiteDatabase, limit = 365): Promise<WeightEntry[]> {
  const rows = await db.getAllAsync<WeightEntry>('SELECT day, kg FROM weights ORDER BY day DESC LIMIT ?', limit);
  return rows.reverse();
}

export async function deleteWeight(db: SQLiteDatabase, day: string) {
  await db.runAsync('DELETE FROM weights WHERE day = ?', day);
}

export async function deleteAllData(db: SQLiteDatabase) {
  await db.execAsync('DELETE FROM meal_items; DELETE FROM meals; DELETE FROM weights; DELETE FROM profile; DELETE FROM extras;');
}

// ---------- Everything else ----------

export async function getExtras(db: SQLiteDatabase): Promise<Extras> {
  const r = await db.getFirstAsync<{ json: string }>('SELECT json FROM extras WHERE id = 1');
  return withDefaults(r ? JSON.parse(r.json) : null);
}

export async function updateExtras(db: SQLiteDatabase, change: (e: Extras) => Extras): Promise<Extras> {
  const next = change(await getExtras(db));
  await db.runAsync('INSERT INTO extras (id, json) VALUES (1, ?) ON CONFLICT(id) DO UPDATE SET json = excluded.json', JSON.stringify(next));
  return next;
}

/** How much there is to lose. */
export async function getLogSize(db: SQLiteDatabase): Promise<{ meals: number; firstDay?: string }> {
  const r = await db.getFirstAsync<{ n: number; d: string | null }>('SELECT COUNT(*) AS n, MIN(day) AS d FROM meals');
  return { meals: r?.n ?? 0, firstDay: r?.d ?? undefined };
}

/** SQLite reports a failed save where it happens, so there is never one to announce later. */
export const getStorageProblem = (_db: SQLiteDatabase): 'blocked' | 'failed' | null => null;

/** A meal saved before there were limits whose calories can't be right, if there is one. */
export async function getImpossibleMeal(db: SQLiteDatabase): Promise<{ id: number; name: string; kcal: number } | null> {
  return (await db.getFirstAsync<{ id: number; name: string; kcal: number }>('SELECT id, name, kcal FROM meals WHERE kcal > ? LIMIT 1', MAX_KCAL)) ?? null;
}

/** Names and times of meals since a day, for "log again" suggestions. */
export async function getPastMeals(db: SQLiteDatabase, from: string): Promise<PastMeal[]> {
  return db.getAllAsync<PastMeal>('SELECT id, name, day, eaten_at AS eatenAt, kcal FROM meals WHERE day >= ?', from);
}

/** The latest amount of each USDA food, over the last few months. The app's own guesses don't count. */
export async function getLastAmounts(db: SQLiteDatabase, from: string): Promise<LastAmounts> {
  const rows = await db.getAllAsync<{ id: number; grams: number; extra: string | null; note: string | undefined; confidence: Confidence }>(
    `SELECT i.usda_id AS id, i.grams, i.extra, i.note, i.confidence FROM meal_items i JOIN meals m ON m.id = i.meal_id
     WHERE m.day >= ? AND i.usda_id IS NOT NULL AND i.grams > 0 ORDER BY m.eaten_at`,
    from
  );
  return Object.fromEntries(rows.filter((r) => !r.extra?.includes('"dish"') && !unchecked(r)).map((r) => [r.id, r.grams]));
}

/** Every food eaten on a day. */
export async function getDayItems(db: SQLiteDatabase, day: string): Promise<MealItem[]> {
  const ids = await db.getAllAsync<{ id: number }>('SELECT id FROM meals WHERE day = ?', day);
  return (await Promise.all(ids.map((m) => getMeal(db, m.id)))).flatMap((m) => m?.items ?? []);
}
