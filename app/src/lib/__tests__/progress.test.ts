import { niceTicks } from '../chart-scale';
import { addDays, computeStreak, dayKey, eatenAtFor } from '../db';

describe('dates', () => {
  it('addDays crosses month and year boundaries', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
    expect(addDays('2028-03-01', -1)).toBe('2028-02-29');
  });

  it('eatenAtFor uses noon on a past day, or now', () => {
    const d = eatenAtFor('2026-12-18');
    expect(dayKey(d)).toBe('2026-12-18');
    expect(d.getHours()).toBe(12);
    expect(Math.abs(eatenAtFor().getTime() - Date.now())).toBeLessThan(1000);
    expect(Math.abs(eatenAtFor('garbage').getTime() - Date.now())).toBeLessThan(1000);
  });
});

describe('computeStreak', () => {
  const today = '2026-12-20';
  it('counts consecutive days including today', () => {
    expect(computeStreak(['2026-12-20', '2026-12-19', '2026-12-18', '2026-12-15'], today)).toBe(3);
  });
  it('is not broken if today has not been logged yet', () => {
    expect(computeStreak(['2026-12-19', '2026-12-18'], today)).toBe(2);
  });
  it('is zero after a missed day', () => {
    expect(computeStreak(['2026-12-17'], today)).toBe(0);
    expect(computeStreak([], today)).toBe(0);
  });
});

describe('niceTicks', () => {
  it('gives evenly spaced round numbers that cover the data', () => {
    const t = niceTicks(71.8, 73.4);
    expect(t[0]).toBeLessThanOrEqual(71.8);
    expect(t[t.length - 1]).toBeGreaterThanOrEqual(73.4);
    const steps = t.slice(1).map((v, i) => +(v - t[i]).toFixed(2));
    expect(new Set(steps).size).toBe(1);
    expect([0.5, 1, 2, 5]).toContain(steps[0]);
  });
  it('handles a single value', () => {
    const t = niceTicks(70, 70);
    expect(t.length).toBeGreaterThanOrEqual(2);
    expect(t[0]).toBeLessThanOrEqual(70);
  });
  it('works for pounds', () => {
    const t = niceTicks(158, 166);
    expect(t[0]).toBeLessThanOrEqual(158);
    expect(t[t.length - 1]).toBeGreaterThanOrEqual(166);
  });
});
