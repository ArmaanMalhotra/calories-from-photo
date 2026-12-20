/** Calendar-day helpers (local time). Pure functions, shared by the iPhone and web storage layers. */

/** Local calendar day as YYYY-MM-DD. */
export function dayKey(d = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/** If the user is viewing a past day (YYYY-MM-DD), log at noon on that day; otherwise now. */
export function eatenAtFor(day?: string): Date {
  if (!day || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return new Date();
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d, 12, 0, 0);
}

/** Shifts a YYYY-MM-DD day by n calendar days. */
export function addDays(day: string, n: number): string {
  const [y, m, d] = day.split('-').map(Number);
  return dayKey(new Date(y, m - 1, d + n, 12));
}

/**
 * Consecutive days logged, counting back from today. If nothing is logged today yet,
 * the streak still counts from yesterday (it isn't broken until the day is over).
 */
export function computeStreak(loggedDays: string[], today = dayKey()): number {
  const set = new Set(loggedDays);
  let cursor = set.has(today) ? today : addDays(today, -1);
  let streak = 0;
  while (set.has(cursor)) {
    streak++;
    cursor = addDays(cursor, -1);
  }
  return streak;
}
