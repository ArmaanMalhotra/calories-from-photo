/** Chooses what a shared picture says. Drawing it is share-picture.web.ts. */
import { addDays } from './dates';
import type { MealSummary } from './db';
import { macrosKnown } from './nutrition';
import type { ShareContent } from './share-picture-types';
import { oftenLogged, prettyDay, weekdayLetter, type WeekSummary } from './week';

const MAX_PHOTOS = 6;
const MAX_ROWS = 7;

const many = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;
const whole = (n: number) => Math.round(n).toLocaleString();

/** One photo from each day first, so a week isn't all Monday; then whatever else fits. In the order eaten. */
export function choosePhotos(meals: Pick<MealSummary, 'day' | 'photoUri'>[]): string[] {
  const all = meals.filter((m) => m.photoUri);
  const first = all.filter((m, i) => all.findIndex((o) => o.day === m.day) === i);
  const order = [...first, ...all.filter((m) => !first.includes(m))];
  const chosen = new Set([...new Set(order.map((m) => m.photoUri!))].slice(0, MAX_PHOTOS));
  return [...new Set(all.map((m) => m.photoUri!))].filter((uri) => chosen.has(uri));
}

export function weekPicture(week: WeekSummary, meals: MealSummary[], calories: boolean, target: number | null): ShareContent {
  const end = week.days[6].day;
  const often = oftenLogged(meals, end);
  const notes = [
    week.leftOutToday ? 'Today isn’t in the average' : null,
    target ? `Dashed line: target of ${whole(target)}` : null,
    week.partly ? 'Some plates may have had more' : null,
  ].filter((n) => n !== null);
  return {
    title: 'My week',
    dates: `${prettyDay(addDays(end, -6), false)} – ${prettyDay(end, false)}`,
    headline: `${week.logged} of 7 days logged`,
    calories: calories && week.average ? { ...week.average, caption: 'kcal a day on average', note: notes.join(' · ') } : null,
    days: week.days.map((d) => ({ letter: weekdayLetter(d.day), kcal: calories ? d.kcal : 0, logged: d.meals > 0 })),
    target: calories ? target : null,
    list: often.length ? { title: 'Logged most', rows: often.map((o) => ({ name: o.name, value: `${o.times} times` })) } : null,
    photos: choosePhotos(meals),
  };
}

export function dayPicture(meals: MealSummary[], today: string, calories: boolean): ShareContent {
  const day = meals[0].day;
  const sum = (k: 'kcal' | 'protein' | 'carbs' | 'fat' | 'kcalOnly') => meals.reduce((a, m) => a + m[k], 0);
  const known = macrosKnown({ kcal: sum('kcal'), kcalOnly: sum('kcalOnly') });
  const shown = meals.length > MAX_ROWS ? meals.slice(0, MAX_ROWS - 1) : meals;
  const rows = shown.map((m) => ({ name: m.name, value: calories ? `${whole(m.kcal)} kcal` : '' }));
  if (shown.length < meals.length) rows.push({ name: `and ${meals.length - shown.length} more`, value: '' });
  return {
    title: day === today ? 'Today' : 'My day',
    dates: prettyDay(day),
    headline: many(meals.length, 'meal'),
    calories: calories
      ? {
          kcal: sum('kcal'),
          macros: known.none ? null : { protein: sum('protein'), carbs: sum('carbs'), fat: sum('fat') },
          caption: day === today ? 'kcal so far' : 'kcal',
          note: meals.some((m) => m.partly) ? 'There may have been more on the plate' : known.none ? '' : known.text.replace(/ where.*/, ''),
        }
      : null,
    list: { rows },
    photos: choosePhotos(meals),
  };
}

/** The same picture in words, for screen readers. */
export function describePicture(c: ShareContent, photos: number): string {
  const parts = [`${c.title}, ${c.dates}`, c.headline, c.calories ? `${whole(c.calories.kcal)} ${c.calories.caption}` : null, photos ? many(photos, 'photo') : null];
  return `Picture: ${parts.filter(Boolean).join('. ')}.`;
}
