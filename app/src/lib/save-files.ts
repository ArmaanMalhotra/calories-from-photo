/**
 * Saving a copy of the log as a file, and adding one back. Web only for now (save-files.web.ts):
 * the iPhone app's log is in the phone's own backups.
 */
import type { SQLiteDatabase } from 'expo-sqlite';

export const canSaveFiles = false;

export interface FoundInBackup {
  /** Not in the log yet. */
  meals: number;
  weights: number;
  profile: boolean;
  foods: number;
  /** Days of water and exercise entries. */
  other: number;
  /** Already here, so left alone. */
  same: number;
  skipped: number;
  add: () => Promise<void>;
}

export async function saveBackup(_db: SQLiteDatabase): Promise<boolean> {
  return false;
}
export async function saveMealsCsv(_db: SQLiteDatabase): Promise<void> {}
export async function saveOtherCsv(_db: SQLiteDatabase): Promise<void> {}
export async function saveWeightsCsv(_db: SQLiteDatabase): Promise<void> {}
export async function chooseBackup(_db: SQLiteDatabase): Promise<FoundInBackup | null> {
  return null;
}
