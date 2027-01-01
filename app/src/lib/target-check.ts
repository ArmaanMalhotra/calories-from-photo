/**
 * Checks the daily target against what actually happened: what someone ate, as they log it, and how their
 * weight moved. If weight holds steady on 2,200 logged calories a day, they use about 2,200 as they count
 * them, so the same habits in logging (a portion always guessed low, say) cancel out.
 */
import { addDays } from './dates';
import { bmr, GOAL_ADJUSTMENT, MIN_KCAL, noDeficitReason, splitCalories, tdee, type Profile, type Targets } from './goals';

/** Energy in a kilogram of body weight gained or lost: the usual rule of thumb (3,500 kcal a pound). */
const KCAL_PER_KG = 7700;
const WINDOW = 28;
const MIN_SPAN = 20;
const MIN_WEIGHINS = 4;
/** Day-to-day swings in weight, mostly water, even if a few weigh-ins happen to line up neatly. */
const MIN_WOBBLE_KG = 0.5;
/** A target never moves further than this in one go. */
const MAX_STEP = 300;

export type TargetCheck =
  | { state: 'waiting'; /** Full days of food logged, and days needed, in the last four weeks. */ loggedDays: number; neededDays: number; weighIns: number; span: number }
  | { state: 'unclear' }
  | {
      state: 'ready';
      /** Calories a day this person seems to use, and how far off that could easily be. */
      uses: number;
      giveOrTake: number;
      eaten: number;
      kgPerWeek: number;
      /** A better target, or null if the one they have fits. */
      suggested: Targets | null;
    };

/** Null when this isn't for them: no target, under 18, or a low weight for their height. */
export function checkTarget({
  profile,
  days,
  weights,
  today,
  exercisePerDay = 0,
}: {
  profile: (Profile & { targets: Targets }) | null;
  days: { day: string; kcal: number }[];
  weights: { day: string; kg: number }[];
  today: string;
  /** Only when exercise is added to the calories left: then the target is for a day without it. */
  exercisePerDay?: number;
}): TargetCheck | null {
  if (!profile || profile.age < 18) return null;
  const from = addDays(today, -WINDOW);
  const recent = weights.filter((w) => w.day >= from && w.day <= today).sort((a, b) => a.day.localeCompare(b.day));
  const now = { ...profile, weightKg: recent.at(-1)?.kg ?? profile.weightKg };
  if (now.weightKg / (now.heightCm / 100) ** 2 < 18.5) return null;

  const at = (day: string) => Math.round((Date.parse(day) - Date.parse(from)) / 86400000);
  const span = recent.length > 1 ? at(recent.at(-1)!.day) - at(recent[0].day) : 0;
  // A day with very little logged is a day half-logged, and today isn't over.
  const start = recent[0]?.day ?? from;
  const full = days.filter((d) => d.day >= start && d.day < today && d.kcal >= 0.5 * bmr(now));
  const possible = Math.max(MIN_SPAN, at(today) - at(start));
  const needed = Math.ceil(possible * 0.75);
  if (span < MIN_SPAN || recent.length < MIN_WEIGHINS || full.length < needed)
    return { state: 'waiting', loggedDays: full.length, neededDays: needed, weighIns: recent.length, span };

  // A straight line through the weigh-ins, and how sure its slope is.
  const n = recent.length;
  const mx = recent.reduce((a, w) => a + at(w.day), 0) / n;
  const my = recent.reduce((a, w) => a + w.kg, 0) / n;
  const sxx = recent.reduce((a, w) => a + (at(w.day) - mx) ** 2, 0);
  const slope = recent.reduce((a, w) => a + (at(w.day) - mx) * (w.kg - my), 0) / sxx;
  const left = recent.reduce((a, w) => a + (w.kg - my - slope * (at(w.day) - mx)) ** 2, 0);
  const wobble = Math.max(MIN_WOBBLE_KG, Math.sqrt(left / (n - 2)));
  const giveOrTake = Math.round((1.3 * (wobble / Math.sqrt(sxx)) * KCAL_PER_KG) / 10) * 10; // four times in five

  const eaten = full.reduce((a, d) => a + d.kcal, 0) / full.length;
  const uses = eaten - slope * KCAL_PER_KG;
  const usual = tdee(now);
  // Too uncertain to be useful, or so far from anyone this size that the log or the scale must be off.
  if (giveOrTake > 400 || uses < usual * 0.6 || uses > usual * 1.6) return { state: 'unclear' };

  // The same step up or down for the goal as the plan uses, including none where a cut isn't advised.
  const step = noDeficitReason(now) ? 0 : GOAL_ADJUSTMENT[now.goal];
  const old = profile.targets.kcal;
  const ideal = uses - exercisePerDay + step;
  const next = Math.round(Math.max(MIN_KCAL[now.sex], Math.min(old + MAX_STEP, Math.max(old - MAX_STEP, ideal))) / 10) * 10;
  return {
    state: 'ready',
    uses: Math.round(uses / 10) * 10,
    giveOrTake,
    eaten: Math.round(eaten / 10) * 10,
    kgPerWeek: slope * 7,
    suggested: Math.abs(ideal - old) > Math.max(giveOrTake, 50) && next !== old ? splitCalories(next, now) : null,
  };
}
