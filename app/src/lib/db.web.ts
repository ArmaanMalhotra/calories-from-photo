/**
 * Web version of the on-device database (db.ts uses SQLite on iPhone).
 *
 * SQLite in the browser needs special server headers that free static hosts like
 * GitHub Pages can't send, so on web the data lives in one small JavaScript object
 * that is saved to the browser's IndexedDB after every change (see web-store.ts).
 * Photos are kept apart from it, so saving a meal never rewrites every photo.
 * Every function here mirrors the one with the same name in db.ts.
 */
import { dayKey } from './dates';
import type { BackupMeal, ReadResult } from './backup';
import type { DayTotal, Meal, MealSummary, StoredProfile, WeightEntry } from './db';
import { emptyExtras, withDefaults, type Extras } from './extras';
import { unchecked, type LastAmounts, type PastMeal } from './my-foods';
import { caloriesOnly, kcalRange, MAX_KCAL, maybeAlsoOf, mealProblem, roundMacros, totalMacros, type MealItem } from './nutrition';

export { addDays, computeStreak, dayKey, eatenAtFor } from './dates';

/** What's worked out from the foods isn't stored. */
export interface StoredMeal extends Omit<Meal, 'kcalOnly' | 'partly'> {
  provider: string | null;
  createdAt: string;
}

export interface WebState {
  version: 2;
  profile: StoredProfile | null;
  meals: StoredMeal[];
  weights: Record<string, { kg: number; loggedAt: string }>;
  nextId: number;
  extras: Extras;
}

export const emptyState = (): WebState => ({ version: 2, profile: null, meals: [], weights: {}, nextId: 1, extras: emptyExtras() });

/** A saved photo is referred to as "photo:<id>"; anything else (a product picture's address) is used as it is. */
export const isPhotoRef = (uri: string | null | undefined): uri is `photo:${string}` => typeof uri === 'string' && uri.startsWith('photo:');

export interface PhotoChanges {
  added: Record<string, string>;
  removed: string[];
}

export type StorageProblem = 'blocked' | 'failed' | null;

/** Where a WebDb keeps its data. */
export interface WebStorage {
  save(state: WebState, photos: PhotoChanges): void | Promise<void>;
  readPhoto(ref: string): Promise<string | null>;
}

const inMemory: WebStorage = { save: () => {}, readPhoto: async () => null };

/** The in-memory store. Everything is saved after every change. */
export class WebDb {
  /** Photos already read, as addresses an <img> can show. */
  private photos = new Map<string, string>();
  private changes: PhotoChanges = { added: {}, removed: [] };

  constructor(
    public state: WebState,
    private storage: WebStorage = inMemory,
    /** Set when the browser refuses to store anything ("blocked"), or the last change ("failed"). */
    public problem: StorageProblem = null
  ) {}

  async commit() {
    const changes = this.changes;
    this.changes = { added: {}, removed: [] };
    try {
      await this.storage.save(this.state, changes);
      if (this.problem === 'failed') this.problem = null;
    } catch {
      // The change is still on screen, so carry on and say so on Today. The next save tries everything again.
      this.changes = { added: { ...changes.added, ...this.changes.added }, removed: [...changes.removed, ...this.changes.removed] };
      this.problem = 'failed';
    }
  }

  /** The address to show a stored photo with. */
  async photo(uri: string | null): Promise<string | null> {
    if (!isPhotoRef(uri)) return uri;
    const known = this.photos.get(uri);
    if (known) return known;
    const read = await this.storage.readPhoto(uri);
    if (read) this.photos.set(uri, read);
    return read;
  }

  /** Files a photo and returns what to keep in the meal. Copies of a meal share one photo. */
  keepPhoto(uri: string | null | undefined): string | null {
    if (!uri) return null;
    if (isPhotoRef(uri)) return uri;
    for (const [ref, address] of this.photos) if (address === uri) return ref;
    if (!uri.startsWith('data:')) return uri;
    const ref = `photo:${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
    this.photos.set(ref, uri);
    this.changes.added[ref] = uri;
    return ref;
  }

  /** Drops a photo unless another meal still shows it. */
  dropPhoto(ref: string | null) {
    if (!isPhotoRef(ref) || this.state.meals.some((m) => m.photoUri === ref)) return;
    this.photos.delete(ref);
    delete this.changes.added[ref];
    this.changes.removed.push(ref);
  }

  /** Takes over what another tab saved. */
  replace(state: WebState) {
    this.state = state;
  }
}

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v));

async function toSummary(db: WebDb, m: StoredMeal): Promise<MealSummary> {
  return {
    id: m.id,
    day: m.day,
    eatenAt: m.eatenAt,
    name: m.name,
    photoUri: await db.photo(m.photoUri),
    kcal: m.kcal,
    protein: m.protein,
    carbs: m.carbs,
    fat: m.fat,
    kcalLow: m.kcalLow,
    kcalHigh: m.kcalHigh,
    kcalOnly: caloriesOnly(m.items),
    partly: !!maybeAlsoOf(m.items),
  };
}

// ---------- Profile ----------

export async function getProfile(db: WebDb): Promise<StoredProfile | null> {
  return db.state.profile ? clone(db.state.profile) : null;
}

export async function saveProfile(db: WebDb, p: StoredProfile) {
  db.state.profile = clone(p);
  await db.commit();
}

// ---------- Meals ----------

export async function getMealsForDay(db: WebDb, day: string): Promise<MealSummary[]> {
  const meals = db.state.meals.filter((m) => m.day === day).sort((a, b) => a.eatenAt.localeCompare(b.eatenAt));
  return Promise.all(meals.map((m) => toSummary(db, m)));
}

export async function getMeal(db: WebDb, id: number): Promise<Meal | null> {
  const m = db.state.meals.find((x) => x.id === id);
  if (!m) return null;
  const { provider: _p, createdAt: _c, ...meal } = clone(m);
  return { ...meal, photoUri: await db.photo(meal.photoUri), kcalOnly: caloriesOnly(meal.items), partly: !!maybeAlsoOf(meal.items) };
}

export async function saveMeal(
  db: WebDb,
  meal: { id?: number; name: string; items: MealItem[]; photoUri?: string | null; eatenAt?: Date; provider?: string }
): Promise<number> {
  const problem = mealProblem(meal.items);
  if (problem?.stop) throw new Error(problem.text);
  const totals = roundMacros(totalMacros(meal.items));
  const range = kcalRange(meal.items);
  const items = clone(meal.items);

  if (meal.id != null) {
    const existing = db.state.meals.find((m) => m.id === meal.id);
    if (existing) {
      Object.assign(existing, {
        name: meal.name,
        items,
        ...totals,
        kcalLow: Math.round(range.low),
        kcalHigh: Math.round(range.high),
      });
      await db.commit();
      return existing.id;
    }
  }

  const eatenAt = meal.eatenAt ?? new Date();
  const id = db.state.nextId++;
  db.state.meals.push({
    id,
    day: dayKey(eatenAt),
    eatenAt: eatenAt.toISOString(),
    name: meal.name,
    photoUri: db.keepPhoto(meal.photoUri),
    ...totals,
    kcalLow: Math.round(range.low),
    kcalHigh: Math.round(range.high),
    items,
    provider: meal.provider ?? null,
    createdAt: new Date().toISOString(),
  });
  await db.commit();
  return id;
}

export async function deleteMeal(db: WebDb, id: number): Promise<string | null> {
  const m = db.state.meals.find((x) => x.id === id);
  db.state.meals = db.state.meals.filter((x) => x.id !== id);
  db.dropPhoto(m?.photoUri ?? null);
  await db.commit();
  return null; // the photo is already gone; only the iPhone version has a file left to delete
}

export async function getRecentMeals(db: WebDb, limit = 12): Promise<MealSummary[]> {
  const latest = new Map<string, StoredMeal>();
  for (const m of db.state.meals) {
    const prev = latest.get(m.name);
    if (!prev || m.eatenAt > prev.eatenAt) latest.set(m.name, m);
  }
  const meals = [...latest.values()].sort((a, b) => b.eatenAt.localeCompare(a.eatenAt)).slice(0, limit);
  return Promise.all(meals.map((m) => toSummary(db, m)));
}

export async function relogMeal(db: WebDb, id: number, eatenAt: Date): Promise<number | null> {
  const m = await getMeal(db, id);
  if (!m) return null;
  return saveMeal(db, { name: m.name, items: m.items, photoUri: m.photoUri, eatenAt, provider: 'relog' });
}

// ---------- History & progress ----------

export async function getDailyTotals(db: WebDb, from: string, to: string): Promise<DayTotal[]> {
  const byDay = new Map<string, DayTotal>();
  for (const m of db.state.meals) {
    if (m.day < from || m.day > to) continue;
    const t = byDay.get(m.day) ?? { day: m.day, kcal: 0, protein: 0, carbs: 0, fat: 0, meals: 0, kcalOnly: 0, partly: 0 };
    t.kcal += m.kcal;
    t.protein += m.protein;
    t.carbs += m.carbs;
    t.fat += m.fat;
    t.meals += 1;
    t.kcalOnly += caloriesOnly(m.items);
    t.partly += maybeAlsoOf(m.items) ? 1 : 0;
    byDay.set(m.day, t);
  }
  return [...byDay.values()].sort((a, b) => a.day.localeCompare(b.day));
}

export async function getLoggedDays(db: WebDb, limit = 400): Promise<string[]> {
  return [...new Set(db.state.meals.map((m) => m.day))].sort().reverse().slice(0, limit);
}

export async function logWeight(db: WebDb, kg: number, day = dayKey()) {
  db.state.weights[day] = { kg, loggedAt: new Date().toISOString() };
  await db.commit();
}

export async function getWeights(db: WebDb, limit = 365): Promise<WeightEntry[]> {
  return Object.entries(db.state.weights)
    .map(([day, w]) => ({ day, kg: w.kg }))
    .sort((a, b) => a.day.localeCompare(b.day))
    .slice(-limit);
}

export async function deleteWeight(db: WebDb, day: string) {
  delete db.state.weights[day];
  await db.commit();
}

export async function deleteAllData(db: WebDb) {
  const photos = db.state.meals.map((m) => m.photoUri);
  db.state = { ...emptyState(), nextId: db.state.nextId };
  photos.forEach((p) => db.dropPhoto(p));
  await db.commit();
}

// ---------- Everything else ----------

export async function getExtras(db: WebDb): Promise<Extras> {
  return withDefaults(clone(db.state.extras));
}

export async function updateExtras(db: WebDb, change: (e: Extras) => Extras): Promise<Extras> {
  db.state.extras = change(withDefaults(clone(db.state.extras)));
  await db.commit();
  return clone(db.state.extras);
}

/** How much there is to lose. */
export async function getLogSize(db: WebDb): Promise<{ meals: number; firstDay?: string }> {
  const days = db.state.meals.map((m) => m.day).sort();
  return { meals: days.length, firstDay: days[0] };
}

export const getStorageProblem = (db: WebDb): StorageProblem => db.problem;

/** A meal saved before there were limits whose calories can't be right, if there is one. */
export async function getImpossibleMeal(db: WebDb): Promise<{ id: number; name: string; kcal: number } | null> {
  const m = db.state.meals.find((x) => x.kcal > MAX_KCAL);
  return m ? { id: m.id, name: m.name, kcal: m.kcal } : null;
}

/** Every food eaten on a day. */
export async function getDayItems(db: WebDb, day: string): Promise<MealItem[]> {
  return clone(db.state.meals.filter((m) => m.day === day).flatMap((m) => m.items));
}

/** Names and times of meals since a day, for "log again" suggestions. */
export async function getPastMeals(db: WebDb, from: string): Promise<PastMeal[]> {
  return db.state.meals.filter((m) => m.day >= from).map(({ id, name, day, eatenAt, kcal }) => ({ id, name, day, eatenAt, kcal }));
}

/** The latest amount of each USDA food, over the last few months. The app's own guesses don't count. */
export async function getLastAmounts(db: WebDb, from: string): Promise<LastAmounts> {
  const out: LastAmounts = {};
  const meals = db.state.meals.filter((m) => m.day >= from).sort((a, b) => a.eatenAt.localeCompare(b.eatenAt));
  for (const m of meals) for (const i of m.items) if (i.usdaId !== undefined && !i.dish && i.grams > 0 && !unchecked(i)) out[i.usdaId] = i.grams;
  return out;
}

// ---------- Backup ----------

/** One meal is the same meal in two copies of a log if it was created at the same moment for the same time. */
export const mealKey = (m: { createdAt: string; eatenAt: string }) => `${m.createdAt}|${m.eatenAt}`;

/** Everything in the log, photos by reference. */
export async function getEverything(db: WebDb) {
  const meals: BackupMeal[] = clone(db.state.meals).map(({ id: _id, ...m }) => m);
  return { profile: await getProfile(db), meals, weights: await getWeights(db), extras: await getExtras(db) };
}

/** What adding a backup would change: nothing already here is replaced or removed. */
export function compareBackup(db: WebDb, b: ReadResult) {
  const have = new Set(db.state.meals.map(mealKey));
  const now = withDefaults(db.state.extras);
  return {
    meals: b.meals.filter((m) => !have.has(mealKey(m))),
    weights: b.weights.filter((w) => !db.state.weights[w.day]),
    profile: db.state.profile ? null : b.profile,
    foods: b.extras.foods.filter((f) => !now.foods.some((x) => x.id === f.id)),
    exercise: b.extras.exercise.filter((f) => !now.exercise.some((x) => x.id === f.id)),
    water: Object.entries(b.extras.water).filter(([day]) => now.water[day] === undefined),
  };
}

export async function addBackup(db: WebDb, b: ReadResult) {
  const add = compareBackup(db, b);
  const kept = new Map<string, string | null>();
  for (const m of add.meals) {
    let photoUri = m.photoUri;
    if (isPhotoRef(photoUri)) {
      if (!kept.has(photoUri)) kept.set(photoUri, db.keepPhoto(b.photos[photoUri]));
      photoUri = kept.get(photoUri) ?? null;
    }
    db.state.meals.push({ ...clone(m), photoUri, id: db.state.nextId++ });
  }
  for (const w of add.weights) db.state.weights[w.day] = { kg: w.kg, loggedAt: new Date().toISOString() };
  if (add.profile) db.state.profile = clone(add.profile);
  const now = withDefaults(db.state.extras);
  db.state.extras = {
    ...now,
    foods: [...now.foods, ...clone(add.foods)],
    exercise: [...now.exercise, ...clone(add.exercise)],
    water: { ...now.water, ...Object.fromEntries(add.water) },
    track: { ...b.extras.track, ...now.track },
  };
  await db.commit();
  return add;
}
