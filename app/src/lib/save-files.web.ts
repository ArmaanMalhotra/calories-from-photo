/** Saving a copy of the log as a file, and adding one back. See backup.ts for what is in the files. */
import { BackupError, mealsCsv, otherCsv, readBackup, weightsCsv, writeBackup } from './backup';
import { dayKey } from './dates';
import { addBackup, compareBackup, getEverything, updateExtras, type WebDb } from './db.web';
import { giveFile } from './give-file';
import type { FoundInBackup } from './save-files';

export const canSaveFiles = true;

const MAX_MB = 500;

const toDataUrl = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });

/** Everything, photos included. True once the file has been handed over. */
export async function saveBackup(db: WebDb): Promise<boolean> {
  const readPhoto = async (ref: string) => {
    const address = await db.photo(ref);
    if (!address) return null;
    return address.startsWith('data:') ? address : toDataUrl(await (await fetch(address)).blob());
  };
  const parts: string[] = [];
  for await (const part of writeBackup(await getEverything(db), readPhoto)) parts.push(part);
  const saved = await giveFile(parts, `calorie-log-backup-${dayKey()}.json`, 'application/json');
  if (saved) await updateExtras(db, (e) => ({ ...e, backup: { last: new Date().toISOString() } }));
  return saved;
}

export async function saveMealsCsv(db: WebDb) {
  await giveFile([mealsCsv((await getEverything(db)).meals)], `calorie-log-meals-${dayKey()}.csv`, 'text/csv');
}

export async function saveWeightsCsv(db: WebDb) {
  await giveFile([weightsCsv((await getEverything(db)).weights)], `calorie-log-weight-${dayKey()}.csv`, 'text/csv');
}

export async function saveOtherCsv(db: WebDb) {
  await giveFile([otherCsv((await getEverything(db)).extras)], `calorie-log-water-exercise-${dayKey()}.csv`, 'text/csv');
}

const pickFile = () =>
  new Promise<File | null>((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json,application/json';
    input.onchange = () => resolve(input.files?.[0] ?? null);
    input.oncancel = () => resolve(null);
    input.click();
  });

/** Lets the person choose a backup and says what is new in it. Nothing changes until `add` is called. */
export async function chooseBackup(db: WebDb): Promise<FoundInBackup | null> {
  const file = await pickFile();
  if (!file) return null;
  if (file.size > MAX_MB * 1e6) throw new BackupError('That file is too big to be a backup from this app.');
  const backup = readBackup(await file.text());
  const fresh = compareBackup(db, backup);
  return {
    meals: fresh.meals.length,
    weights: fresh.weights.length,
    profile: !!fresh.profile,
    foods: fresh.foods.length,
    other: fresh.water.length + fresh.exercise.length,
    same: backup.meals.length - fresh.meals.length,
    skipped: backup.skipped,
    add: async () => {
      await addBackup(db, backup);
    },
  };
}
