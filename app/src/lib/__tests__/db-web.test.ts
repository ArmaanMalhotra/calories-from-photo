import { dayKey } from '../dates';
import * as web from '../db.web';
import type { MealItem } from '../nutrition';

const item = (name: string, grams: number, kcalPer100: number): MealItem => ({
  name,
  grams,
  per100: { kcal: kcalPer100, protein: 10, carbs: 10, fat: 5 },
  source: 'usda',
  confidence: 'high',
});

function freshDb() {
  const saves: web.WebState[] = [];
  const photos: Record<string, string> = {};
  const db = new web.WebDb(web.emptyState(), {
    save: (s, p) => {
      saves.push(JSON.parse(JSON.stringify(s)));
      Object.assign(photos, p.added);
      p.removed.forEach((r) => delete photos[r]);
    },
    readPhoto: async (r) => photos[r] ?? null,
  });
  return { db, saves, photos };
}

describe('web database', () => {
  it('saves, reads and edits a meal, persisting each change', async () => {
    const { db, saves } = freshDb();
    const eatenAt = new Date(2026, 11, 18, 13);
    const id = await web.saveMeal(db, { name: 'Lunch', items: [item('Rice', 200, 130)], eatenAt });
    expect(saves).toHaveLength(1);

    const day = await web.getMealsForDay(db, '2026-12-18');
    expect(day).toHaveLength(1);
    expect(day[0].kcal).toBe(260);

    await web.saveMeal(db, { id, name: 'Big lunch', items: [item('Rice', 300, 130)] });
    const m = await web.getMeal(db, id);
    expect(m?.name).toBe('Big lunch');
    expect(m?.kcal).toBe(390);
    expect(m?.day).toBe('2026-12-18'); // editing keeps the original day
    expect(saves).toHaveLength(2);
  });

  it('returns copies, so screens cannot accidentally change stored data', async () => {
    const { db } = freshDb();
    const id = await web.saveMeal(db, { name: 'Toast', items: [item('Bread', 50, 265)] });
    const m = await web.getMeal(db, id);
    m!.items[0].grams = 9999;
    expect((await web.getMeal(db, id))!.items[0].grams).toBe(50);
  });

  it('recent meals are distinct by name, newest first; relog copies to a new day', async () => {
    const { db } = freshDb();
    await web.saveMeal(db, { name: 'Oats', items: [item('Oats', 80, 380)], eatenAt: new Date(2026, 11, 10, 8) });
    await web.saveMeal(db, { name: 'Oats', items: [item('Oats', 90, 380)], eatenAt: new Date(2026, 11, 12, 8) });
    await web.saveMeal(db, { name: 'Salad', items: [item('Lettuce', 100, 15)], eatenAt: new Date(2026, 11, 11, 12) });
    const recent = await web.getRecentMeals(db);
    expect(recent.map((r) => r.name)).toEqual(['Oats', 'Salad']);
    expect(recent[0].day).toBe('2026-12-12');

    const newId = await web.relogMeal(db, recent[0].id, new Date(2026, 11, 20, 8));
    const copy = await web.getMeal(db, newId!);
    expect(copy?.day).toBe('2026-12-20');
    expect(copy?.items[0].grams).toBe(90);
  });

  it('daily totals, logged days and deleting', async () => {
    const { db } = freshDb();
    const a = await web.saveMeal(db, { name: 'A', items: [item('x', 100, 500)], eatenAt: new Date(2026, 11, 19, 9) });
    await web.saveMeal(db, { name: 'B', items: [item('x', 100, 300)], eatenAt: new Date(2026, 11, 19, 19) });
    await web.saveMeal(db, { name: 'C', items: [item('x', 100, 200)], eatenAt: new Date(2026, 11, 15, 9) });
    expect(await web.getDailyTotals(db, '2026-12-16', '2026-12-20')).toEqual([
      { day: '2026-12-19', kcal: 800, protein: 20, carbs: expect.any(Number), fat: expect.any(Number), meals: 2, kcalOnly: 0, partly: 0 },
    ]);
    expect(await web.getLoggedDays(db)).toEqual(['2026-12-19', '2026-12-15']);
    await web.deleteMeal(db, a);
    expect((await web.getMealsForDay(db, '2026-12-19')).map((m) => m.name)).toEqual(['B']);
  });

  it('removes a photo only when no other meal uses it', async () => {
    const { db, saves, photos } = freshDb();
    const photo = 'data:image/jpeg;base64,AAAA';
    const a = await web.saveMeal(db, { name: 'A', items: [item('x', 100, 100)], photoUri: photo });
    const b = await web.relogMeal(db, a, new Date());
    expect(Object.values(photos)).toEqual([photo]); // one copy, kept apart from the log
    expect(JSON.stringify(saves.at(-1))).not.toContain('base64');
    expect((await web.getMeal(db, b!))!.photoUri).toBe(photo);
    await web.deleteMeal(db, a);
    expect(Object.values(photos)).toEqual([photo]);
    await web.deleteMeal(db, b!);
    expect(photos).toEqual({});
  });

  it('weights: one per day, sorted oldest first, deletable', async () => {
    const { db } = freshDb();
    await web.logWeight(db, 72, '2026-12-19');
    await web.logWeight(db, 71.5, '2026-12-17');
    await web.logWeight(db, 71.8, '2026-12-19'); // replaces the same day
    expect(await web.getWeights(db)).toEqual([
      { day: '2026-12-17', kg: 71.5 },
      { day: '2026-12-19', kg: 71.8 },
    ]);
    await web.deleteWeight(db, '2026-12-17');
    expect(await web.getWeights(db)).toHaveLength(1);
  });

  it('delete all data clears everything but never reuses meal ids', async () => {
    const { db } = freshDb();
    await web.saveProfile(db, {
      sex: 'female', age: 30, heightCm: 165, weightKg: 60, activity: 'light', goal: 'maintain', units: 'metric',
      targets: { kcal: 1900, protein: 100, carbs: 230, fat: 60 },
    });
    const id = await web.saveMeal(db, { name: 'A', items: [item('x', 100, 100)] });
    await web.logWeight(db, 60);
    await web.deleteAllData(db);
    expect(await web.getProfile(db)).toBeNull();
    expect(await web.getMealsForDay(db, dayKey())).toEqual([]);
    expect(await web.getWeights(db)).toEqual([]);
    expect(await web.saveMeal(db, { name: 'B', items: [item('x', 100, 100)] })).toBeGreaterThan(id);
  });
});
