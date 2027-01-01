import type { PrintedLabel } from './label-text';

/** What label reading takes to download (models and engine, compressed), for telling people before it starts. */
export const LABEL_READER_MB = 17;

/** Null once there's nothing left to download. */
export type LabelProgress = { loaded: number; total: number } | null;

export interface LabelFound {
  /** Null when no label could be made out. */
  label: PrintedLabel | null;
  /** The label cut out of the photo and straightened, to compare the numbers with. */
  closeUp: string | null;
}
