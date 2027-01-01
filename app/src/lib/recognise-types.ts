import type { CommonFood } from './foods';

export type RecogniserProgress =
  | { stage: 'downloading'; loaded: number; total: number }
  | { stage: 'starting' }
  | { stage: 'looking' };

export interface Recognised {
  /** Best guesses first. Empty when the photo doesn't look like food. */
  guesses: CommonFood[];
  /** When it doesn't look like food: the nearest foods all the same, to offer but never to fill in. */
  nearest?: CommonFood[];
  /** False when the top guess is little better than the next ones. */
  sure: boolean;
  /** Looks at parts of the photo for everything on the plate, main food first. Null if it was stopped. */
  lookCloser?: () => Promise<CommonFood[] | null>;
  stop?: () => void;
}

/** What the recogniser takes to download (model, engine and food list, compressed), for telling people before it starts. */
export const RECOGNISER_MB = 59;
