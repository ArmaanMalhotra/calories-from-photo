import { BackupError, mealsCsv, readBackup, weightsCsv, writeBackup } from '../backup';
import * as web from '../db.web';
import { askLater, emptyExtras, shouldSuggestBackup } from '../extras';
import type { MealItem } from '../nutrition';
import { moveOld, toBytes } from '../web-store';

const item = (name: string, grams = 100, kcal = 200): MealItem => ({
  name, grams, per100: { kcal, protein: 10, carbs: 10, fat: 5 }, source: 'usda', confidence: 'high',
});
const JPEG = 'data:image/jpeg;base64,/9j/4AAQ';
const profile = {
  sex: 'female' as const, age: 30, heightCm: 165, weightKg: 60, activity: 'light' as const, goal: 'lose' as const, units: 'metric' as const,
  targets: { kcal: 1500, protein: 108, carbs: 162, fat: 47 },
};

async function filled() {
  const db = new web.WebDb(web.emptyState());
  await web.saveProfile(db, profile);
  await web.saveMeal(db, { name: 'Lunch', items: [item('Rice'), item('Egg', 50)], photoUri: JPEG, eatenAt: new Date(2026, 11, 1, 13) });
  await web.saveMeal(db, { name: 'Dinner', items: [item('Soup')], eatenAt: new Date(2026, 11, 2, 19) });
  await web.logWeight(db, 60.4, '2026-12-01');
  return db;
}
async function toFile(db: web.WebDb) {
  let out = '';
  for await (const part of writeBackup(await web.getEverything(db), (r) => db.photo(r))) out += part;
  return out;
}

describe('backup', () => {
  it('comes back whole in an empty browser', async () => {
    const from = await filled();
    const file = await toFile(from);
    const to = new web.WebDb(web.emptyState());
    await web.addBackup(to, readBackup(file));
    const strip = (e: Awaited<ReturnType<typeof web.getEverything>>) => ({ ...e, meals: e.meals.map((m) => ({ ...m, photoUri: !!m.photoUri })) });
    expect(strip(await web.getEverything(to))).toEqual(strip(await web.getEverything(from)));
    expect((await web.getMealsForDay(to, '2026-12-01'))[0].photoUri).toBe(JPEG);
  });

  it('adds only what is missing and changes nothing already there', async () => {
    const from = await filled();
    const file = readBackup(await toFile(from));
    const first = (await web.getMealsForDay(from, '2026-12-01'))[0];
    await web.saveMeal(from, { id: first.id, name: 'Lunch, corrected', items: [item('Rice', 300)] });
    await web.logWeight(from, 59, '2026-12-01');
    await web.deleteMeal(from, (await web.getMealsForDay(from, '2026-12-02'))[0].id);
    const added = await web.addBackup(from, file);
    expect(added.meals.map((m) => m.name)).toEqual(['Dinner']);
    expect((await web.getMealsForDay(from, '2026-12-01')).map((m) => m.name)).toEqual(['Lunch, corrected']);
    expect(await web.getWeights(from)).toEqual([{ day: '2026-12-01', kg: 59 }]);
    expect(web.compareBackup(from, file).meals).toEqual([]);
  });

  it('refuses other files and newer formats', () => {
    for (const bad of ['', 'hello', '[]', 'null', '{"meals":[]}']) expect(() => readBackup(bad)).toThrow(BackupError);
    expect(() => readBackup('{"app":"calories-from-photo","format":2,"meals":[]}')).toThrow(/newer version/);
  });

  it('drops what does not belong and recalculates totals', () => {
    const meal = { day: '2026-12-01', eatenAt: '2026-12-01T12:00:00Z', name: 'x', items: [item('Rice')], kcal: 99999 };
    const r = readBackup(JSON.stringify({
      app: 'calories-from-photo', format: 1,
      photos: { 'photo:a': 'data:image/svg+xml;base64,AAAA', 'photo:b': JPEG },
      meals: [
        { ...meal, photoUri: 'photo:a' },
        { ...meal, photoUri: 'https://example.com/pixel.gif' },
        { ...meal, photoUri: 'photo:b' },
        { ...meal, eatenAt: 'soon' },
        { ...meal, items: [{ ...item('Rice'), grams: -5 }] },
        { ...meal, day: '__proto__' },
      ],
      weights: [{ day: '2026-12-01', kg: 1e9 }, { day: '2026-12-02', kg: 70 }],
    }));
    expect(r.meals.map((m) => m.photoUri)).toEqual([null, null, 'photo:b']);
    expect(r.meals[0].kcal).toBe(200);
    expect(r.skipped).toBe(3);
    expect(r.weights).toEqual([{ day: '2026-12-02', kg: 70 }]);
  });

  it('never brings in a target below the safe limits', () => {
    const read = (p: object) => readBackup(JSON.stringify({ app: 'calories-from-photo', format: 1, meals: [], profile: p })).profile;
    expect(read(profile)?.targets.kcal).toBe(1500);
    expect(read({ ...profile, targets: { ...profile.targets, kcal: 700 } })!.targets.kcal).toBeGreaterThanOrEqual(1200);
    const teen = read({ ...profile, age: 15 })!;
    expect(teen.targets.kcal).toBeGreaterThan(1800); // no calorie cut under 18
    expect(read({ ...profile, sex: 'constructor' })).toBeNull();
    expect(read({ ...profile, age: 9 })).toBeNull();
  });
});

describe('spreadsheets', () => {
  it('has a row per food, quotes text and never starts a formula', () => {
    const lines = mealsCsv([
      { day: '2026-12-02', eatenAt: new Date(2026, 11, 2, 8, 5).toISOString(), name: '=HYPERLINK("http://x")', items: [item('Rice, "wild"', 150)] },
      { day: '2026-12-01', eatenAt: new Date(2026, 11, 1, 19).toISOString(), name: 'Crème brûlée', items: [item('Cream'), item('Sugar')] },
    ]).split('\r\n');
    expect(lines[0].charCodeAt(0)).toBe(0xfeff);
    expect(lines[1]).toBe('2026-12-01,19:00,Crème brûlée,Cream,100,200,10,10,5,USDA');
    expect(lines[3]).toBe('2026-12-02,08:05,"\'=HYPERLINK(""http://x"")","Rice, ""wild""",150,300,15,15,7.5,USDA');
    expect(lines).toHaveLength(5);
    expect(weightsCsv([{ day: '2026-12-01', kg: 70 }])).toContain('2026-12-01,70,154.3');
  });
});

describe('moving the old storage over', () => {
  const old = (meals: object[]) => ({ version: 1 as const, profile, meals, weights: { '2026-12-01': { kg: 60, loggedAt: 'x' } }, nextId: 9 }) as unknown as Parameters<typeof moveOld>[0];
  const m = (id: number, name: string, photoUri: string | null = null) => ({ id, name, photoUri, day: '2026-12-01', eatenAt: `2026-12-01T0${id}:00:00Z`, createdAt: `2026-12-01T0${id}:00:01Z`, items: [item(name)] });

  it('keeps every meal, id, weight and the target, and takes photos out once each', () => {
    const { state, photos } = moveOld(old([m(3, 'a', JPEG), m(8, 'b', JPEG), m(5, 'c')]), web.emptyState());
    expect(state.meals.map((x) => [x.id, x.name])).toEqual([[3, 'a'], [8, 'b'], [5, 'c']]);
    expect(Object.values(photos)).toEqual([JPEG]);
    expect(photos[state.meals[1].photoUri!]).toBe(JPEG);
    expect(state.profile).toEqual(profile);
    expect(state.weights['2026-12-01'].kg).toBe(60);
    expect(state.nextId).toBe(9);
  });

  it('adds only new meals when an old tab writes again', () => {
    const now = moveOld(old([m(3, 'a')]), web.emptyState()).state;
    now.meals[0].name = 'edited';
    const { state } = moveOld(old([m(3, 'a'), { ...m(4, 'late'), id: 3 }]), now);
    expect(state.meals.map((x) => x.name)).toEqual(['edited', 'late']);
    expect(new Set(state.meals.map((x) => x.id)).size).toBe(2);
  });

  it('turns a data URL into bytes', () => {
    const p = toBytes('data:image/png;base64,AQID');
    expect(p.type).toBe('image/png');
    expect([...new Uint8Array(p.bytes)]).toEqual([1, 2, 3]);
  });
});

describe('a failed save', () => {
  it('keeps the change, reports it, and tries again with the photo', async () => {
    let full = true;
    const kept: Record<string, string> = {};
    const db = new web.WebDb(web.emptyState(), { save: async (_s, p) => { if (full) throw new Error('quota'); Object.assign(kept, p.added); }, readPhoto: async () => null });
    await web.saveMeal(db, { name: 'A', items: [item('x')], photoUri: JPEG });
    expect(web.getStorageProblem(db)).toBe('failed');
    full = false;
    await web.saveMeal(db, { name: 'B', items: [item('y')] });
    expect(web.getStorageProblem(db)).toBeNull();
    expect(Object.values(kept)).toEqual([JPEG]);
  });
});

describe('the reminder', () => {
  const now = new Date(2026, 11, 20, 12);
  const at = (d: number) => new Date(2026, 11, d, 12).toISOString();
  it('waits until there is something to lose, and respects "Not now"', () => {
    const none = emptyExtras();
    expect(shouldSuggestBackup(none, { meals: 9, firstDay: '2026-11-01' }, now)).toBe(false);
    expect(shouldSuggestBackup(none, { meals: 12, firstDay: '2026-12-18' }, now)).toBe(false);
    expect(shouldSuggestBackup(none, { meals: 12, firstDay: '2026-12-10' }, now)).toBe(true);
    expect(shouldSuggestBackup({ foods: [], backup: { last: at(10) } }, { meals: 90, firstDay: '2026-11-01' }, now)).toBe(false);
    expect(shouldSuggestBackup({ foods: [], backup: { last: at(5) } }, { meals: 90, firstDay: '2026-11-01' }, now)).toBe(true);
    expect(shouldSuggestBackup({ foods: [], backup: { last: at(5), askAfter: askLater(now) } }, { meals: 90, firstDay: '2026-11-01' }, now)).toBe(false);
  });
});
