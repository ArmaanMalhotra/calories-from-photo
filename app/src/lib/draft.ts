/** Hands a photo or typed meal from one screen to the next (too big for a URL). */
import type { MealItem } from './nutrition';

export interface Draft {
  photo?: { uri: string; base64: string };
  /** Text for an online AI to read. */
  note?: string;
  /** Foods already chosen; skips recognition. */
  items?: MealItem[];
}

let draft: Draft | null = null;

export function setDraft(d: Draft) {
  draft = d;
}

export function peekDraft(): Draft | null {
  return draft;
}
