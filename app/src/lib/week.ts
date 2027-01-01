/** What a week of logging adds up to, for the Progress tab and for pictures to share. */
import { addDays } from './dates';
import type { DayTotal } from './db';
import type { PastMeal } from './my-foods';
import { macrosKnown } from './nutrition';

export interface WeekSummary {
  /** Every day of the week in order; days with nothing logged have 0 kcal and 0 meals. */
  days: { day: string; kcal: number; meals: number }[];
  logged: number;
  /** Averages over the days that count: logged days, leaving today out (it isn't over) unless it is all there is. */
  counted: number;
  leftOutToday: boolean;
  average: { kcal: number; macros: { protein: number; carbs: number; fat: number } | null } | null;
  /** Days the average protein, carbs and fat are from: those where they're known for everything eaten. */
  macroDays: number;
  /** Meals in the average whose photo may show more than was counted. */
  partly: number;
  /** Counted days within a tenth of the target, either side. */
  near: number | null;
}

const asDate = (day: string) => {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d, 12);
};

/** "Sat 19 Dec", in the reader's own order. */
export const prettyDay = (day: string, withWeekday = true) =>
  asDate(day).toLocaleDateString(undefined, { ...(withWeekday ? { weekday: 'short' as const } : {}), day: 'numeric', month: 'short' });

export const weekdayLetter = (day: string) => asDate(day).toLocaleDateString(undefined, { weekday: 'narrow' });

/** The seven days ending on `end`. */
export const weekEnding = (end: string) => Array.from({ length: 7 }, (_, i) => addDays(end, i - 6));

export function summariseWeek(totals: DayTotal[], end: string, today: string, target: number | null): WeekSummary {
  const byDay = new Map(totals.map((t) => [t.day, t]));
  const week = weekEnding(end);
  const logged = week.flatMap((d) => byDay.get(d) ?? []);
  const finished = logged.filter((t) => t.day !== today);
  const counted = finished.length ? finished : logged;
  const known = counted.filter((t) => macrosKnown(t).all);
  const mean = (k: 'kcal' | 'protein' | 'carbs' | 'fat', from = known) => Math.round(from.reduce((a, t) => a + t[k], 0) / from.length);
  return {
    days: week.map((day) => ({ day, kcal: byDay.get(day)?.kcal ?? 0, meals: byDay.get(day)?.meals ?? 0 })),
    logged: logged.length,
    counted: counted.length,
    leftOutToday: counted.length < logged.length,
    average: counted.length ? { kcal: mean('kcal', counted), macros: known.length ? { protein: mean('protein'), carbs: mean('carbs'), fat: mean('fat') } : null } : null,
    macroDays: known.length,
    partly: counted.reduce((a, t) => a + t.partly, 0),
    near: target && counted.length ? counted.filter((t) => Math.abs(t.kcal - target) <= target / 10).length : null,
  };
}

/** Anything to know about the averages: days left out of them, or plates that may not be counted in full. */
export function weekNotes(w: WeekSummary): string[] {
  if (!w.average) return [];
  return [
    w.average.macros && w.macroDays < w.counted ? `Protein, carbs and fat are from the ${w.macroDays} of ${w.counted} days where they’re known.` : null,
    w.partly ? `${w.partly === 1 ? 'One meal' : `${w.partly} meals`} may have more on the plate than was counted.` : null,
  ].filter((n) => n !== null);
}

/** Difference in average calories from the week before; null unless both weeks have at least three days to go on. */
export function changeFrom(before: WeekSummary, now: WeekSummary): number | null {
  if (!before.average || !now.average || before.counted < 3 || now.counted < 3) return null;
  return now.average.kcal - before.average.kcal;
}

/** Meals logged more than once in the week, most often first. */
export function oftenLogged(meals: Pick<PastMeal, 'name' | 'day'>[], end: string, limit = 3): { name: string; times: number }[] {
  const week = new Set(weekEnding(end));
  const times = new Map<string, { name: string; times: number }>();
  for (const m of meals) {
    if (!week.has(m.day)) continue;
    const key = m.name.trim().toLowerCase();
    const t = times.get(key) ?? { name: m.name.trim(), times: 0 };
    t.times++;
    times.set(key, t);
  }
  return [...times.values()].filter((t) => t.times > 1).sort((a, b) => b.times - a.times || a.name.localeCompare(b.name)).slice(0, limit);
}

/**
 * Pictures leave calories out, with no switch, for anyone under 18 or whose weight is low for their height:
 * a number to show friends is no help to them.
 */
export function mayShareCalories(p: { age: number; heightCm: number; weightKg: number } | null): boolean {
  return !p || (p.age >= 18 && p.weightKg / (p.heightCm / 100) ** 2 >= 18.5);
}
