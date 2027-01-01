import type { DayTotal, MealSummary } from '../db';
import { choosePhotos, dayPicture, weekPicture } from '../share-content';
import { changeFrom, mayShareCalories, oftenLogged, summariseWeek } from '../week';

const total = (day: string, kcal: number): DayTotal => ({ day, kcal, protein: kcal / 20, carbs: kcal / 8, fat: kcal / 30, meals: 2, kcalOnly: 0, partly: 0 });
const meal = (day: string, name: string, kcal = 500, photoUri: string | null = null): MealSummary => ({
  id: 1, day, name, kcal, photoUri, protein: 20, carbs: 60, fat: 15, eatenAt: `${day}T12:00:00.000Z`, kcalLow: kcal, kcalHigh: kcal, kcalOnly: 0, partly: false,
});
const TODAY = '2026-12-20';

describe('a week in numbers', () => {
  it('averages logged days and leaves out today, which is not over', () => {
    const w = summariseWeek([total('2026-12-15', 1800), total('2026-12-17', 2200), total(TODAY, 300)], TODAY, TODAY, 2000);
    expect(w.days).toHaveLength(7);
    expect(w.days[0]).toEqual({ day: '2026-12-14', kcal: 0, meals: 0 });
    expect(w).toMatchObject({ logged: 3, counted: 2, leftOutToday: true, near: 2 });
    expect(w.average).toEqual({ kcal: 2000, macros: { protein: 100, carbs: 250, fat: 67 } });
  });

  it('uses today when it is all there is, and has no average for an empty week', () => {
    expect(summariseWeek([total(TODAY, 300)], TODAY, TODAY, null)).toMatchObject({ counted: 1, leftOutToday: false, near: null, average: { kcal: 300 } });
    expect(summariseWeek([], TODAY, TODAY, 2000)).toMatchObject({ logged: 0, average: null, near: null });
  });

  it('counts a day near the target from either side', () => {
    const w = summariseWeek([total('2026-12-15', 1799), total('2026-12-16', 1800), total('2026-12-17', 2200), total('2026-12-18', 2201)], TODAY, TODAY, 2000);
    expect(w.near).toBe(2);
  });

  it('compares weeks only when both have three days to go on', () => {
    const before = ['08', '09', '10'].map((d) => total(`2026-12-${d}`, 2000));
    const now = ['15', '16', '17'].map((d) => total(`2026-12-${d}`, 1900));
    const week = (t: DayTotal[], end: string) => summariseWeek(t, end, TODAY, 2000);
    expect(changeFrom(week(before, '2026-12-13'), week(now, TODAY))).toBe(-100);
    expect(changeFrom(week(before.slice(1), '2026-12-13'), week(now, TODAY))).toBeNull();
  });

  it('finds what was logged most, in that week only', () => {
    const meals = [meal('2026-12-15', 'Porridge'), meal('2026-12-16', 'porridge '), meal('2026-12-16', 'Soup'), meal('2026-12-01', 'Soup')];
    expect(oftenLogged(meals, TODAY)).toEqual([{ name: 'Porridge', times: 2 }]);
  });
});

describe('a picture to share', () => {
  it('never offers calories under 18 or at a low weight for height', () => {
    expect(mayShareCalories({ age: 17, heightCm: 175, weightKg: 70 })).toBe(false);
    expect(mayShareCalories({ age: 30, heightCm: 175, weightKg: 56 })).toBe(false);
    expect(mayShareCalories({ age: 18, heightCm: 175, weightKg: 70 })).toBe(true);
    expect(mayShareCalories(null)).toBe(true);
  });

  it('has no numbers left anywhere when calories are off', () => {
    const meals = [meal(TODAY, 'Soup', 437), meal('2026-12-19', 'Soup', 611)];
    const week = summariseWeek([total(TODAY, 437), total('2026-12-19', 611)], TODAY, TODAY, 1987);
    for (const p of [weekPicture(week, meals, false, 1987), dayPicture([meals[0]], TODAY, false)]) {
      expect(JSON.stringify(p)).not.toMatch(/437|611|1,?987|kcal":[1-9]/);
      expect(p.calories).toBeNull();
    }
    expect(weekPicture(week, meals, true, 1987).calories).toMatchObject({ kcal: 611, note: expect.stringContaining('1,987') });
  });

  it('picks a photo from each day before a second from any day', () => {
    const meals = [
      ...['a', 'b', 'c', 'd'].map((p) => meal('2026-12-14', p, 1, p)),
      ...['15', '16', '17', '18'].map((d) => meal(`2026-12-${d}`, d, 1, d)),
      meal('2026-12-19', 'again', 1, 'a'),
    ];
    expect(choosePhotos(meals)).toEqual(['a', 'b', '15', '16', '17', '18']);
  });

  it('shortens a long day', () => {
    const p = dayPicture(Array.from({ length: 9 }, (_, i) => meal(TODAY, `Snack ${i}`, 100)), TODAY, true);
    expect(p.list!.rows).toHaveLength(7);
    expect(p.list!.rows[6].name).toBe('and 3 more');
    expect(p.calories!.kcal).toBe(900);
  });
});
