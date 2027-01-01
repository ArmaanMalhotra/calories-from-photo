/**
 * Daily calorie and macro targets.
 *
 * Uses the Mifflin-St Jeor equation for resting energy (BMR), multiplied by an
 * activity factor to get total daily energy expenditure (TDEE), then adjusted
 * for the user's goal. These are population estimates, not medical advice.
 */

export type Sex = 'male' | 'female' | 'other';
export type Activity = 'sedentary' | 'light' | 'moderate' | 'active' | 'very_active';
export type Goal = 'lose' | 'maintain' | 'gain';

export interface Profile {
  sex: Sex;
  age: number;
  heightCm: number;
  weightKg: number;
  activity: Activity;
  goal: Goal;
}

export interface Targets {
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
}

export const ACTIVITY_FACTORS: Record<Activity, number> = {
  sedentary: 1.2,
  light: 1.375,
  moderate: 1.55,
  active: 1.725,
  very_active: 1.9,
};

export const ACTIVITY_LABELS: Record<Activity, string> = {
  sedentary: 'Mostly sitting',
  light: 'Light exercise 1–3 days/week',
  moderate: 'Moderate exercise 3–5 days/week',
  active: 'Hard exercise 6–7 days/week',
  very_active: 'Physical job or training twice a day',
};

export const GOAL_LABELS: Record<Goal, string> = {
  lose: 'Lose weight',
  maintain: 'Maintain weight',
  gain: 'Gain weight',
};

/** kcal adjustment applied to TDEE for each goal (~0.45 kg/week loss, lean gain). */
export const GOAL_ADJUSTMENT: Record<Goal, number> = { lose: -500, maintain: 0, gain: 300 };

/** Never recommend below these floors without professional supervision. */
export const MIN_KCAL: Record<Sex, number> = { male: 1500, female: 1200, other: 1200 };

export function bmr({ sex, age, heightCm, weightKg }: Profile): number {
  const base = 10 * weightKg + 6.25 * heightCm - 5 * age;
  if (sex === 'male') return base + 5;
  if (sex === 'female') return base - 161;
  return base - 78; // midpoint of the two constants
}

export function tdee(profile: Profile): number {
  return bmr(profile) * ACTIVITY_FACTORS[profile.activity];
}

export function calculateTargets(profile: Profile): Targets {
  const adjustment = noDeficitReason(profile) ? 0 : GOAL_ADJUSTMENT[profile.goal];
  const raw = tdee(profile) + adjustment;
  return splitCalories(roundTo(Math.max(raw, MIN_KCAL[profile.sex]), 10), profile);
}

/** Why this person's plan has no calorie cut even though they chose to lose weight, or null. */
export function noDeficitReason({ goal, age, heightCm, weightKg }: Pick<Profile, 'goal' | 'age' | 'heightCm' | 'weightKg'>): string | null {
  if (goal !== 'lose') return null;
  if (age < 18) return 'Growing bodies need the energy, so this target keeps your weight steady. A doctor can advise on losing weight safely under 18.';
  if (weightKg / (heightCm / 100) ** 2 < 18.5) return 'Your weight is already low for your height, so this target keeps it steady. Please talk to a doctor before losing weight.';
  return null;
}

/** Share a calorie target out between protein, fat and carbs. */
export function splitCalories(kcal: number, profile: Pick<Profile, 'goal' | 'weightKg'>): Targets {
  // Protein: 1.6 g/kg to maintain, 1.8 g/kg when losing or gaining (preserves muscle).
  const proteinPerKg = profile.goal === 'maintain' ? 1.6 : 1.8;
  const protein = Math.round(profile.weightKg * proteinPerKg);
  // Fat: ~28% of calories. Carbs: whatever is left.
  const fat = Math.round((kcal * 0.28) / 9);
  const carbs = Math.max(0, Math.round((kcal - protein * 4 - fat * 9) / 4));

  return { kcal, protein, carbs, fat };
}

export function validateProfile(p: Partial<Profile>): string | null {
  if (!p.sex) return 'Please choose an option for sex.';
  if (!p.age || p.age < 13 || p.age > 100) return 'Age must be between 13 and 100.';
  if (!p.heightCm || p.heightCm < 120 || p.heightCm > 230) return 'Height looks off — please check it.';
  if (!p.weightKg || p.weightKg < 30 || p.weightKg > 300) return 'Weight looks off — please check it.';
  if (!p.activity) return 'Please choose your activity level.';
  if (!p.goal) return 'Please choose a goal.';
  return null;
}

// Unit helpers
/** Pounds and feet where people use them, metric everywhere else. */
export function defaultUnits(locale = Intl.DateTimeFormat().resolvedOptions().locale): 'metric' | 'imperial' {
  return /-(US|LR|MM)\b/i.test(locale) ? 'imperial' : 'metric';
}
export const lbToKg = (lb: number) => lb * 0.45359237;
export const kgToLb = (kg: number) => kg / 0.45359237;
export const ftInToCm = (ft: number, inches: number) => (ft * 12 + inches) * 2.54;
export const cmToFtIn = (cm: number) => {
  const totalIn = cm / 2.54;
  const ft = Math.floor(totalIn / 12);
  return { ft, inches: Math.round(totalIn - ft * 12) };
};

function roundTo(n: number, step: number) {
  return Math.round(n / step) * step;
}
