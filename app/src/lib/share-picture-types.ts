/** What goes in a picture to share. Kept apart so the web and iPhone files can both use it. */
export interface ShareContent {
  title: string;
  dates: string;
  /** Left out entirely when the person would rather not show calories. */
  calories: { kcal: number; caption: string; note: string; /** null: not known. */ macros: { protein: number; carbs: number; fat: number } | null } | null;
  /** The week's days, for the bars (or ticks, without calories). */
  days?: { letter: string; kcal: number; logged: boolean }[];
  target?: number | null;
  /** A line such as "5 of 7 days logged", shown when calories aren't. */
  headline: string;
  list: { title?: string; rows: { name: string; value: string }[] } | null;
  photos: string[];
}
