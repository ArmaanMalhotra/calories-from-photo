import type { MyFood } from './my-foods';

/** Everything someone keeps besides meals, weights and their target. Stored as one small record. */
export interface Extras {
  backup: {
    /** When a full copy was last saved. */
    last?: string;
    /** "Not now": don't ask again before this. */
    askAfter?: string;
  };
  /** Newest first. */
  foods: MyFood[];
  /** Optional cards on Today, all off to begin with. */
  track: { water?: boolean; exercise?: boolean; more?: boolean; /** Exercise raises the day's calories. */ eatBack?: boolean };
  /** Millilitres by day. */
  water: Record<string, number>;
  exercise: { id: string; day: string; name: string; minutes: number; kcal: number }[];
}

export const emptyExtras = (): Extras => ({ backup: {}, foods: [], track: {}, water: {}, exercise: [] });

/** Fills in parts added since the record was saved. */
export const withDefaults = (saved: Partial<Extras> | null | undefined): Extras => ({ ...emptyExtras(), ...saved });

const DAY = 86400000;

/**
 * Whether to suggest saving a copy of the log: only once there is something to lose,
 * and at most every two weeks.
 */
export function shouldSuggestBackup(e: Extras, log: { meals: number; firstDay?: string }, now = new Date()): boolean {
  if (log.meals < 10 || !log.firstDay) return false;
  const since = e.backup.last ? new Date(e.backup.last).getTime() : new Date(`${log.firstDay}T12:00:00`).getTime();
  if (e.backup.askAfter && now.toISOString() < e.backup.askAfter) return false;
  return now.getTime() - since >= (e.backup.last ? 14 : 5) * DAY;
}

/** When to ask again after "Not now". */
export const askLater = (now = new Date()) => new Date(now.getTime() + 14 * DAY).toISOString();
