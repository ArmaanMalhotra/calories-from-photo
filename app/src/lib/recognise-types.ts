import type { CommonFood } from './foods';

export type RecogniserProgress =
  | { stage: 'downloading'; loaded: number; total: number }
  | { stage: 'starting' }
  | { stage: 'looking' };

export interface Recognised {
  /** Best guesses first. Empty when the photo doesn't look like food. */
  guesses: CommonFood[];
  /** False when the top guess is little better than the next ones. */
  sure: boolean;
}

/** Download size of the recogniser, for telling people before it starts. */
export const RECOGNISER_MB = 73;
