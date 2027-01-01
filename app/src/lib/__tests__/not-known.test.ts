/** What isn't known is never shown as zero, and a plate that may not be counted in full says so. */
import { mealsCsv, readItem } from '../backup';
import * as web from '../db.web';
import { describeMeal } from '../describe';
import { makeFood, makeMeal, makeRecipe, toForm } from '../my-foods';
import { CALORIES_ONLY, macrosKnown, maybeAlsoOf, withMaybeAlso, type MealItem } from '../nutrition';
import { dayPicture, weekPicture } from '../share-content';
import { summariseWeek, weekNotes } from '../week';

const freshDb = () => new web.WebDb(web.emptyState(), { save: () => {}, readPhoto: async () => null });
const rice: MealItem = { name: 'Rice', grams: 200, per100: { kcal: 130, protein: 3, carbs: 28, fat: 0 }, source: 'usda', confidence: 'medium' };
const typed = (text: string) => describeMeal(text)!.items;

describe('calories typed on their own', () => {
  it.each([['lunch 650 kcal', 'Lunch', 650], ['650 kcal', 'Quick add', 650], ['snack 120 calories', 'Snack', 120], ['dinner was 900 kcal', 'Dinner', 900]])('%s keeps its name', (text, name, kcal) => {
    const items = typed(text);
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ name, note: CALORIES_ONLY });
    expect(Math.round((items[0].per100.kcal * items[0].grams) / 100)).toBe(kcal);
  });

  it('has no protein, carbs or fat in the day, the week or the pictures', async () => {
    const db = freshDb();
    const eatenAt = new Date(2026, 11, 18, 13);
    await web.saveMeal(db, { name: 'Lunch', items: typed('lunch 650 kcal'), eatenAt });
    const meals = await web.getMealsForDay(db, '2026-12-18');
    expect(meals[0]).toMatchObject({ kcal: 650, kcalOnly: 650, partly: false });
    expect(macrosKnown(meals[0])).toMatchObject({ none: true, all: false });
    expect(dayPicture(meals, '2026-12-20', true).calories).toMatchObject({ kcal: 650, macros: null });
    const week = summariseWeek(await web.getDailyTotals(db, '2026-12-14', '2026-12-20'), '2026-12-20', '2026-12-20', null);
    expect(week.average).toEqual({ kcal: 650, macros: null });
    expect(weekPicture(week, meals, true, null).calories).toMatchObject({ kcal: 650, macros: null });
  });

  it('leaves such days out of the average protein, and says so', async () => {
    const db = freshDb();
    await web.saveMeal(db, { name: 'Lunch', items: typed('lunch 650 kcal'), eatenAt: new Date(2026, 11, 18, 13) });
    await web.saveMeal(db, { name: 'Rice', items: [rice], eatenAt: new Date(2026, 11, 17, 13) });
    const week = summariseWeek(await web.getDailyTotals(db, '2026-12-14', '2026-12-20'), '2026-12-20', '2026-12-20', null);
    expect(week.average).toEqual({ kcal: 455, macros: { protein: 6, carbs: 56, fat: 0 } });
    expect(weekNotes(week)).toEqual(['Protein, carbs and fat are from the 1 of 2 days where they’re known.']);
  });

  it('gives the sum of what is known on a mixed day, and how much it leaves out', async () => {
    const db = freshDb();
    await web.saveMeal(db, { name: 'Both', items: [rice, ...typed('650 kcal')], eatenAt: new Date(2026, 11, 18, 13) });
    const [m] = await web.getMealsForDay(db, '2026-12-18');
    expect(macrosKnown(m)).toMatchObject({ none: false, all: false, text: expect.stringContaining('650 kcal') });
    expect(dayPicture([m], '2026-12-20', true).calories).toMatchObject({ macros: { protein: 6 }, note: expect.stringContaining('leave out 650 kcal') });
  });

  it('is empty in a spreadsheet, and real zeros stay', () => {
    const rows = mealsCsv([{ day: '2026-12-18', eatenAt: '2026-12-18T12:00:00.000Z', name: 'Lunch', items: [...typed('650 kcal'), rice] }]).split('\r\n');
    expect(rows[1]).toMatch(/,650,,,,/);
    expect(rows[2]).toMatch(/,260,6,56,0,/);
  });

  it('works for your own foods and recipes with those boxes left empty', () => {
    const own = { name: 'Pie', kcal: 400, protein: null, carbs: null, fat: null, grams: 150 };
    const pie = makeFood('a', own);
    expect(pie.items[0].note).toBe(CALORIES_ONLY);
    expect(toForm(pie)).toMatchObject(own);
    expect(makeFood('b', { ...own, protein: 0, carbs: 0, fat: 0 }).items[0].note).toBeUndefined();
    expect(makeRecipe('c', 'Pies', pie.items, 2).items[0].note).toBe(CALORIES_ONLY);
    expect(makeRecipe('d', 'Pie and rice', [...pie.items, rice], 2).items[0].note).not.toBe(CALORIES_ONLY);
  });
});

describe('a plate that may not be counted in full', () => {
  it('says so until someone answers, and after a backup', async () => {
    const db = freshDb();
    const eatenAt = new Date(2026, 11, 18, 13);
    const id = await web.saveMeal(db, { name: 'Turkey', items: withMaybeAlso([rice, rice], ['Corn on the cob']), eatenAt });
    expect((await web.getMealsForDay(db, '2026-12-18'))[0].partly).toBe(true);
    const [total] = await web.getDailyTotals(db, '2026-12-18', '2026-12-18');
    expect(total.partly).toBe(1);
    const m = (await web.getMeal(db, id))!;
    expect(maybeAlsoOf(m.items)).toEqual(['Corn on the cob']);
    expect(maybeAlsoOf(m.items.map((i) => readItem(JSON.parse(JSON.stringify(i)))!))).toEqual(['Corn on the cob']);
    expect(dayPicture(await web.getMealsForDay(db, '2026-12-18'), '2026-12-20', true).calories!.note).toBe('There may have been more on the plate');
    await web.saveMeal(db, { id, name: 'Turkey', items: withMaybeAlso(m.items, null) });
    expect((await web.getMealsForDay(db, '2026-12-18'))[0].partly).toBe(false);
  });

  it('stays with the meal when its first food goes, and isn’t kept in My foods', () => {
    const marked = withMaybeAlso([rice, { ...rice, name: 'Beans' }], []);
    expect(maybeAlsoOf(marked)).toEqual([]);
    expect(maybeAlsoOf(withMaybeAlso(marked.slice(1), []))).toEqual([]);
    expect(maybeAlsoOf(makeMeal('a', 'Usual', marked).items)).toBeNull();
  });
});
