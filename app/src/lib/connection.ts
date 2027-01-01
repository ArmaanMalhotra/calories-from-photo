/** Whether a big download might cost someone money: on mobile data or data saver, and on phones that don't say (iPhones never do). Websites only. */
export function downloadMayCost(): boolean {
  const c = (navigator as { connection?: { saveData?: boolean; type?: string } }).connection;
  const phone = matchMedia('(pointer: coarse)').matches;
  return !!(c?.saveData || c?.type === 'cellular' || (phone && c?.type !== 'wifi'));
}
