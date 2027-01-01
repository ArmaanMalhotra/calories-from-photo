import { addDays } from '../dates';
import { calculateTargets, type Profile } from '../goals';
import { checkTarget } from '../target-check';

const TODAY = '2026-12-29';
const person = (p: Partial<Profile> = {}, kcal?: number) => {
  const profile: Profile = { sex: 'male', age: 30, heightCm: 178, weightKg: 80, activity: 'light', goal: 'maintain', ...p };
  const targets = calculateTargets(profile);
  return { ...profile, targets: { ...targets, kcal: kcal ?? targets.kcal } };
};
/** Repeatable noise, roughly bell-shaped with a spread of 1. */
const noise = (seed: number) => {
  let s = seed;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  return () => (r() + r() + r() + r() - 2) * 1.73;
};
/** Four weeks of someone who uses `uses` kcal a day, eats `eats`, and weighs in every `every` days. */
const weeks = (uses: number, eats: number, every = 2, seed = 7, wobble = 0.5) => {
  const n = noise(seed);
  const days = Array.from({ length: 28 }, (_, i) => ({ day: addDays(TODAY, i - 28), kcal: eats + 200 * n() }));
  let kg = 80;
  const weights: { day: string; kg: number }[] = [];
  days.forEach((d, i) => {
    if (i % every === 0) weights.push({ day: d.day, kg: kg + wobble * n() });
    kg += (d.kcal - uses) / 7700;
  });
  return { days, weights };
};

describe('checking the target against results', () => {
  it('finds what someone uses, and a target for their goal', () => {
    const r = checkTarget({ profile: person({ goal: 'lose' }, 2400), ...weeks(2500, 2400, 1, 7, 0.1), today: TODAY });
    if (r?.state !== 'ready') throw new Error(r?.state);
    expect(Math.abs(r.uses - 2500)).toBeLessThan(80);
    expect(r.suggested!.kcal).toBe(2100); // about 2,000, but never more than 300 in one go
  });

  it('leaves a target alone when it fits within what can be known', () => {
    const r = checkTarget({ profile: person({}, 2450), ...weeks(2400, 2400), today: TODAY });
    expect(r).toMatchObject({ state: 'ready', suggested: null });
  });

  it('gives an honest margin: the truth is inside it about four times in five', () => {
    let inside = 0;
    let ready = 0;
    for (let seed = 1; seed <= 400; seed++) {
      const r = checkTarget({ profile: person(), ...weeks(2400, 2200, 2, seed * 7919, 0.6), today: TODAY });
      if (r?.state !== 'ready') continue;
      ready++;
      if (Math.abs(r.uses - 2400) <= r.giveOrTake) inside++;
    }
    expect(ready).toBeGreaterThan(350);
    expect(inside / ready).toBeGreaterThan(0.72);
    expect(inside / ready).toBeLessThan(0.95);
  });

  it('waits for enough weigh-ins and full days, and ignores half-logged ones', () => {
    const w = weeks(2400, 2400);
    expect(checkTarget({ profile: person(), ...w, weights: w.weights.slice(-3), today: TODAY })).toMatchObject({ state: 'waiting' });
    expect(checkTarget({ profile: person(), ...w, days: w.days.slice(0, 15), today: TODAY })).toMatchObject({ state: 'waiting', loggedDays: 15 });
    const half = w.days.map((d, i) => (i % 2 ? { ...d, kcal: 350 } : d));
    expect(checkTarget({ profile: person(), ...w, days: half, today: TODAY })).toMatchObject({ state: 'waiting', loggedDays: 14 });
  });

  it('says when the log and the scale can’t both be right', () => {
    expect(checkTarget({ profile: person(), ...weeks(5200, 2000, 1), today: TODAY })).toEqual({ state: 'unclear' });
  });

  it('is not for under-18s or a low weight for height, and never goes below the floor', () => {
    const w = weeks(2400, 2000);
    expect(checkTarget({ profile: person({ age: 17 }), ...w, today: TODAY })).toBeNull();
    expect(checkTarget({ profile: person({ heightCm: 210 }), ...w, today: TODAY })).toBeNull();
    expect(checkTarget({ profile: null, ...w, today: TODAY })).toBeNull();
    const low = checkTarget({ profile: person({ goal: 'lose', activity: 'sedentary' }, 1600), ...weeks(1750, 1500, 1, 7, 0.1), today: TODAY });
    expect(low).toMatchObject({ state: 'ready', suggested: { kcal: 1500 } });
  });

  it('takes out exercise that is already added to the day', () => {
    const w = weeks(2600, 2600, 1, 7, 0.1);
    const plain = checkTarget({ profile: person({}, 2300), ...w, today: TODAY });
    const added = checkTarget({ profile: person({}, 2300), ...w, today: TODAY, exercisePerDay: 300 });
    expect(plain).toMatchObject({ state: 'ready', suggested: { kcal: expect.any(Number) } });
    expect(added).toMatchObject({ state: 'ready', suggested: null });
  });
});
