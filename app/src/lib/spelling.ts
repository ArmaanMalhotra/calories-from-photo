/** Small spelling slips in food names: "sphagetti", "brocoli", "omlette". */

/** Edits needed to turn one word into another; swapping two neighbours counts as one. Stops counting past `most`. */
export function distance(a: string, b: string, most: number): number {
  if (Math.abs(a.length - b.length) > most) return most + 1;
  let before: number[] = [];
  let last = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      const same = a[i - 1] === b[j - 1] ? 0 : 1;
      row[j] = Math.min(last[j] + 1, row[j - 1] + 1, last[j - 1] + same);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) row[j] = Math.min(row[j], before[j - 2] + 1);
    }
    if (Math.min(...row) > most) return most + 1;
    before = last;
    last = row;
  }
  return last[b.length];
}

/** The closest known word, if it's close enough to be a slip and nothing else is as close. */
export function correct(word: string, known: Set<string>): string | null {
  if (word.length < 4 || known.has(word)) return null;
  const most = word.length >= 7 ? 2 : 1;
  let best: string | null = null;
  let least = most + 1;
  let tied = false;
  for (const k of known) {
    if (k[0] !== word[0] || k.length < 4) continue;
    const d = distance(word, k, most);
    if (d < least) {
      best = k;
      least = d;
      tied = false;
    } else if (d === least) tied = true;
  }
  return least <= most && !tied ? best : null;
}
