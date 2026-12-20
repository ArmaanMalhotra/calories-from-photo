/**
 * Web version of the on-device database (db.ts uses SQLite on iPhone).
 *
 * SQLite in the browser needs special server headers that free static hosts like
 * GitHub Pages can't send, so on web the data lives in one small JavaScript object
 * that is saved to the browser's IndexedDB after every change (see db-provider.web.tsx).
 * Every function here mirrors the one with the same name in db.ts.
 */
import { dayKey } from './dates';
import type { DayTotal, Meal, MealSummary, StoredProfile, WeightEntry } from './db';
import { kcalRange, roundMacros, totalMacros, type MealItem } from './nutrition';

export { addDays, computeStreak, dayKey, eatenAtFor } from './dates';

interface StoredMeal extends Meal {
  provider: string | null;
  createdAt: string;
}

export interface WebState {
  version: 1;
  profile: StoredProfile | null;
  meals: StoredMeal[];
  weights: Record<string, { kg: number; loggedAt: string }>;
  nextId: number;
}

export const emptyState = (): WebState => ({ version: 1, profile: null, meals: [], weights: {}, nextId: 1 });

/** The in-memory store. `persist` is called after every change. */
export class WebDb {
  constructor(
    public state: WebState,
    private persist: (state: WebState) => void | Promise<void> = () => {}
  ) {}

  async commit() {
    await this.persist(this.state);
  }
}

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v));

function toSummary(m: StoredMeal): MealSummary {
  return {
    id: m.id,
    day: m.day,
    eatenAt: m.eatenAt,
    name: m.name,
    photoUri: m.photoUri,
    kcal: m.kcal,
    protein: m.protein,
    carbs: m.carbs,
    fat: m.fat,
    kcalLow: m.kcalLow,
    kcalHigh: m.kcalHigh,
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
  return db.state.meals
    .filter((m) => m.day === day)
    .sort((a, b) => a.eatenAt.localeCompare(b.eatenAt))
    .map(toSummary);
}

export async function getMeal(db: WebDb, id: number): Promise<Meal | null> {
  const m = db.state.meals.find((x) => x.id === id);
  if (!m) return null;
  const { provider: _p, createdAt: _c, ...meal } = clone(m);
  return meal;
}

export async function saveMeal(
  db: WebDb,
  meal: { id?: number; name: string; items: MealItem[]; photoUri?: string | null; eatenAt?: Date; provider?: string }
): Promise<number> {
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
    photoUri: meal.photoUri ?? null,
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
  await db.commit();
  const uri = m?.photoUri ?? null;
  if (!uri) return null;
  return db.state.meals.some((x) => x.photoUri === uri) ? null : uri;
}

export async function getRecentMeals(db: WebDb, limit = 12): Promise<MealSummary[]> {
  const latest = new Map<string, StoredMeal>();
  for (const m of db.state.meals) {
    const prev = latest.get(m.name);
    if (!prev || m.eatenAt > prev.eatenAt) latest.set(m.name, m);
  }
  return [...latest.values()]
    .sort((a, b) => b.eatenAt.localeCompare(a.eatenAt))
    .slice(0, limit)
    .map(toSummary);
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
    const t = byDay.get(m.day) ?? { day: m.day, kcal: 0, protein: 0, meals: 0 };
    t.kcal += m.kcal;
    t.protein += m.protein;
    t.meals += 1;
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
  db.state = { ...emptyState(), nextId: db.state.nextId };
  await db.commit();
}
