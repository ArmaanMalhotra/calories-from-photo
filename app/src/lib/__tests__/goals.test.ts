import { bmr, calculateTargets, cmToFtIn, defaultUnits, ftInToCm, lbToKg, noDeficitReason, splitCalories, validateProfile, type Profile } from '../goals';

const base: Profile = { sex: 'male', age: 30, heightCm: 180, weightKg: 80, activity: 'moderate', goal: 'maintain' };

describe('Mifflin-St Jeor', () => {
  it('matches the published formula for men and women', () => {
    // 10*80 + 6.25*180 - 5*30 + 5 = 1780
    expect(bmr(base)).toBe(1780);
    // 10*60 + 6.25*165 - 5*25 - 161 = 1345.25
    expect(bmr({ ...base, sex: 'female', weightKg: 60, heightCm: 165, age: 25 })).toBeCloseTo(1345.25);
  });

  it('applies activity and goal adjustments', () => {
    const maintain = calculateTargets(base);
    expect(maintain.kcal).toBe(2760); // 1780 * 1.55 = 2759 → rounded to 10
    expect(calculateTargets({ ...base, goal: 'lose' }).kcal).toBe(2260);
    expect(calculateTargets({ ...base, goal: 'gain' }).kcal).toBe(3060);
  });

  it('never goes below the safety floor', () => {
    const tiny = calculateTargets({ sex: 'female', age: 70, heightCm: 145, weightKg: 40, activity: 'sedentary', goal: 'lose' });
    expect(tiny.kcal).toBe(1200);
  });

  it('macros add up to roughly the calorie target', () => {
    const t = calculateTargets(base);
    const fromMacros = t.protein * 4 + t.carbs * 4 + t.fat * 9;
    expect(Math.abs(fromMacros - t.kcal)).toBeLessThan(15);
    expect(t.protein).toBe(128); // 1.6 g/kg
  });
});

describe('validation and units', () => {
  it('rejects missing or implausible values', () => {
    expect(validateProfile(base)).toBeNull();
    expect(validateProfile({ ...base, age: 8 })).toMatch(/Age/);
    expect(validateProfile({ ...base, heightCm: 0 })).toMatch(/Height/);
    expect(validateProfile({ ...base, activity: undefined })).toMatch(/activity/);
  });

  it('converts units', () => {
    expect(ftInToCm(5, 10)).toBeCloseTo(177.8);
    expect(cmToFtIn(177.8)).toEqual({ ft: 5, inches: 10 });
    expect(lbToKg(220)).toBeCloseTo(99.79, 1);
  });
});

describe('who gets a calorie cut', () => {
  const lose: Profile = { ...base, goal: 'lose' };
  it('keeps under-18s and people already underweight at maintenance, and says why', () => {
    expect(calculateTargets({ ...lose, age: 16 }).kcal).toBe(calculateTargets({ ...base, age: 16 }).kcal);
    expect(noDeficitReason({ ...lose, age: 16 })).toMatch(/doctor/);
    expect(calculateTargets({ ...lose, weightKg: 55 }).kcal).toBe(calculateTargets({ ...base, weightKg: 55 }).kcal);
    expect(noDeficitReason({ ...lose, weightKg: 55 })).toMatch(/already low/);
  });
  it('leaves everyone else alone', () => {
    expect(noDeficitReason(lose)).toBeNull();
    expect(noDeficitReason({ ...base, age: 16 })).toBeNull();
  });
});

describe('a hand-picked calorie target', () => {
  it('keeps protein and shares the rest so the macros add up', () => {
    const t = splitCalories(2000, base);
    expect(t.protein).toBe(calculateTargets(base).protein);
    expect(Math.abs(t.protein * 4 + t.carbs * 4 + t.fat * 9 - 2000)).toBeLessThan(5);
  });
});

it('starts in the units people in that place use', () => {
  expect(defaultUnits('en-US')).toBe('imperial');
  expect(defaultUnits('en-GB')).toBe('metric');
  expect(defaultUnits('de')).toBe('metric');
});
