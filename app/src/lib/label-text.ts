/**
 * Turns the lines of print on a nutrition label into numbers.
 * Knows US and Canadian "Nutrition Facts" (per serving) and UK, Irish, EU, Australian and New Zealand
 * tables (per 100 g, often with a serving column too). Anything it can't find stays null: never a guess.
 *
 * Packs curve and photos tilt, so there is no one right way to line up names with numbers. It tries several
 * and keeps the one that finds the most, preferring numbers whose calories fit the carbs, protein and fat.
 */

/** A line of print: its centre, size and tilt (radians), in the photo's pixels. */
export interface TextLine {
  text: string;
  sure: number;
  x: number;
  y: number;
  width: number;
  height: number;
  angle: number;
}

/** Part of a photo, possibly tilted. */
export type PhotoWindow = Pick<TextLine, 'x' | 'y' | 'width' | 'height' | 'angle'>;

export type LabelField = 'kcal' | 'protein' | 'carbs' | 'fat';
export const LABEL_FIELDS: LabelField[] = ['kcal', 'carbs', 'protein', 'fat'];
export type LabelValues = Record<LabelField, number | null>;

export interface PrintedLabel {
  /** What the four numbers are for. */
  per: 'serving' | '100';
  unit: 'g' | 'ml';
  /** Weight or volume of one serving, if printed. */
  servingSize: number | null;
  /** The serving in the label's own words, without the weight: "2 tbsp". */
  servingText: string;
  values: LabelValues;
  /** False if a misprint had to be worked out from the other numbers. */
  plain: boolean;
}

interface Value {
  /** The likeliest reading first: small print often turns "7.9g" into "7.98". */
  options: number[];
  unit: string;
  x: number;
}

interface Row {
  field: LabelField;
  values: Value[];
  line: Spot;
  /** For energy: what the name says the number is in. */
  kj: boolean;
}

interface Spot extends TextLine {
  /** Lower case, with the names of nutrients put right. Same length as `text`, so places match. */
  plain: string;
}

// ---- Words -------------------------------------------------------------------------------------------------

const WORDS = ['carbohydrate', 'carbohydrates', 'calories', 'protein', 'energy', 'saturated', 'saturates', 'serving', 'servings', 'cholesterol', 'sodium', 'sugars', 'dietary', 'polyunsaturated', 'monounsaturated', 'lipides', 'glucides', 'nutrition', 'container'];

function editsBetween(a: string, b: string): number {
  let before = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const now = [i];
    for (let j = 1; j <= b.length; j++) now[j] = Math.min(before[j] + 1, now[j - 1] + 1, before[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    before = now;
  }
  return before[b.length];
}

/** "Carbohydrale" and "Pr0tein" mean what they nearly say. Keeps the length, so positions still match. */
const plainly = (text: string) =>
  text.toLowerCase().replace(/[a-zéè0-9|]*[a-zéè|]/g, (word) => {
    if (word.length < 6 || WORDS.includes(word) || /^\d/.test(word)) return word;
    const meant = WORDS.find((w) => Math.abs(w.length - word.length) < 3 && editsBetween(word, w) <= (w.length > 8 ? 3 : w.length > 6 ? 2 : 1));
    return meant ? meant.slice(0, word.length).padEnd(word.length) : word;
  });

const NAMES: [LabelField, RegExp][] = [
  ['kcal', /\bcalorie?s?(?![a-z])|\benerg(?:y|ie)?(?![a-z])|\bkcal\b|\bcal(?=\s*:?\s*\d|$)/],
  ['fat', /^\W*[a-z]?[a-z]?\W*total\W*$|tota[il]\s*fats?\b|\bfats?\b[\s,.;:-]*tota[il]|(?<!saturated |saturates |trans |mono |poly |sat |sat\. |from |milk |low |high |less )\bfats?\b(?!\s*(?:free|cal))|\blipides\b/],
  ['carbs', /(?<!net )\bcarb(?!on)|\bglucides\b|bohydrat|^hydrates\b/],
  ['protein', /\bprotei|\bprotéin|^rotein|\bpro(?=\s*:?\s*\d|$)/],
];

/** The next nutrient in running text ends the last one's numbers. */
const OTHER = /\b(?:sat|of which|trans|mono|poly|sugar|sucres|fib|salt|sodi|cholest|starch|vit|calcium|iron|potas|includes|incl|added|dietary|ingredients|percent)/;
const ADVICE = /adult|average|reference|intake|daily|diet|based|advice|from fat/;

// ---- Numbers -----------------------------------------------------------------------------------------------

/** Letters often misread as digits and the other way round, settled by what surrounds them. Keeps lengths where it can. */
const tidy = (s: string) =>
  s
    .replace(/[‹≤＜«]/g, '<')
    .replace(/less than\s*/gi, '<')
    .replace(/\bnil\b/gi, '0g')
    .replace(/(\d),(\d{3})(?!\d)/g, '$1$2')
    .replace(/(\d),(\d{1,2})(?!\d)/g, '$1.$2')
    .replace(/(\d)\s?\.\s?(\d|[OoD]{1,2}\s?[gk])/g, '$1.$2')
    .replace(/(^|[\s<(~./\d])[OoQD]{1,2}(?=\s*(?:g|mg|mcg|kj|kcal)\b|[.,]\d)/gi, (m, a: string) => a + '0'.repeat(m.length - a.length))
    .replace(/(^|[\s<(])[Il|it](?=\s?(?:g|mg)\b|[.\d])/g, '$11')
    .replace(/(^|\s)[O0][f8ts]$/, '$10g')
    .replace(/(\d)\s?s$/, '$1g')
    .replace(/(\d)\s*(?:k[jJlLdI1\]]?|KJ)(?![a-z])/g, '$1kJ')
    .replace(/(\d)\s*(?:k?cals?|kca[l1I]?|kcai|calories)\b/gi, '$1kcal');

const NUMBER = /(<\s*)?(\d+(?:\.\d+)?)\s*(kcal|kJ|mcg|mg|ml|g|%|µg|ug)?/gi;

/** The numbers in some text. `at` and `step` say where in the photo it starts and how wide a letter is. */
function numbersIn(text: string, at: number, step: number): Value[] {
  const out: Value[] = [];
  const clean = tidy(text);
  let before = 0;
  for (const m of clean.matchAll(NUMBER)) {
    const unit = (m[3] ?? '').toLowerCase();
    const previous = clean[m.index - 1] ?? ' ';
    const next = clean[m.index + m[0].length] ?? ' ';
    let value = Number(m[2]);
    const pair = previous === '/' && before && Math.abs(before / value - 4.184) < 0.25; // "1284/308" is kJ/kcal
    if (pair) out.pop();
    before = value;
    if ((/[a-z/]/i.test(previous) && !pair && !(previous === '/' && unit)) || (!unit && /[a-z]/i.test(next))) continue;
    if (m[1] && unit === 'g') {
      if (value > 1) continue; // "Less than 65g" is advice
      value = 0; // "<1g" is as good as none
    }
    if (!unit && /^0\d$/.test(m[2])) value /= 10; // "06" is 0.6 with its point lost
    const options = [value];
    if (!unit && !pair) {
      // A "g" read as 9, 8 or 0: "7.98" is 7.9g, and "19" may be 1g.
      const shorter = Number(m[2].slice(0, -1));
      if (/\.\d[98]$/.test(m[2])) options.unshift(shorter);
      else if (/\d[980]$/.test(m[2]) && !m[2].includes('.')) options.push(shorter);
    }
    out.push({ options, unit: pair ? 'kcal' : unit, x: at + (m.index + m[0].length / 2) * step });
  }
  return out;
}

const SIZE = /(\d+(?:\.\d+)?)\s*(g|9|ml|gr|gm|gms|grams?|millilit(?:er|re)s?)(?![a-z0-9])/gi;

/** The last weight or volume in some text: "1 cup (250 mL)" → 250 ml. */
function sizeIn(text: string): { size: number; unit: 'g' | 'ml' } | null {
  let best = null;
  for (const m of tidy(text).matchAll(SIZE)) {
    const size = Number(m[1]);
    if (size > 0 && size <= 2000) best = { size, unit: /^m/i.test(m[2]) ? ('ml' as const) : ('g' as const) };
  }
  return best;
}

// ---- Lining names up with numbers ----------------------------------------------------------------------------

/** One way the label might be laid out. */
interface Layout {
  /** Tilt at the top and bottom of the label. */
  tilt: (y: number) => number;
  /** Numbers under their names instead of beside them. */
  below?: boolean;
}

const left = (l: TextLine) => l.x - l.width / 2;
const isName = (l: Spot) => OTHER.test(l.plain) || NAMES.some(([, p]) => p.test(l.plain));

function findRows(lines: Spot[], { tilt, below }: Layout): Row[] {
  const rows: Row[] = [];
  const names = lines.filter(isName);
  for (const line of names) {
    const found: { field: LabelField; from: number; to: number }[] = [];
    for (const [field, pattern] of NAMES) {
      const m = pattern.exec(line.plain);
      if (m) found.push({ field, from: m.index, to: m.index + m[0].length });
    }
    const step = line.width / Math.max(1, line.text.length);
    for (const f of found) {
      if (f.field === 'kcal' && ADVICE.test(line.plain)) continue;
      const rest = line.plain.slice(f.to);
      const ends = [OTHER.exec(rest)?.index ?? Infinity, ...found.filter((o) => o.from > f.from && o.field !== f.field).map((o) => o.from - f.to)];
      const stop = Math.min(rest.length, ...ends);
      const values = numbersIn(line.text.slice(f.to, f.to + stop), left(line) + f.to * step, step);
      const t = Math.tan(tilt(line.y));
      const off = (from: TextLine, to: TextLine) => Math.abs(to.y - from.y - t * (to.x - from.x));
      // Another name further along the row starts its own numbers.
      const end = Math.min(...names.filter((n) => left(n) > line.x + line.width / 2 && off(line, n) < 0.6 * Math.max(line.height, n.height) && /[a-z]{3}/.test(n.plain.slice(0, 6))).map(left));
      if (stop === rest.length)
        for (const other of lines) {
          if (other === line) continue;
          const dx = other.x - line.x;
          const dy = other.y - line.y;
          if (below) {
            if (found.length > 1 || Math.abs(dx + t * dy) > Math.max(line.width, other.width) * 0.6) continue;
            if (dy < line.height * 0.5 || dy > line.height * 3.2) continue;
          } else {
            if (dx <= 0 || left(other) < left(line) + f.to * step * 0.8 || other.x > end) continue;
            const big = f.field === 'kcal' && /calor/.test(line.plain);
            const reach = big ? Math.max(line.height, other.height) * 0.6 : Math.min(line.height, other.height) * 0.55;
            const away = off(line, other);
            if (away > reach || (!big && names.some((n) => n !== line && left(n) < left(other) && off(n, other) < away))) continue;
          }
          if (/[a-zé]{4,}/.test(other.plain.replace(/kcal|calories|less than/g, '')) && !/^\W*\d/.test(other.plain)) continue;
          values.push(...numbersIn(other.text, left(other), other.width / Math.max(1, other.text.length)));
          if (below && values.length) break;
        }
      values.sort((a, b) => a.x - b.x);
      rows.push({ field: f.field, values, line, kj: /\bkj\b/.test(line.plain) && !/kcal|cal\b/.test(line.plain) });
    }
  }
  return rows;
}

/** Energy anywhere in the table: kcal is often on a line of its own under the kJ. */
function findEnergy(lines: Spot[], unit: 'kcal' | 'kj'): Value[] {
  return lines
    .filter((l) => !ADVICE.test(l.plain))
    .flatMap((l) => numbersIn(l.text, left(l), l.width / Math.max(1, l.text.length)))
    .filter((v) => v.unit === unit && ![2000, 8400, 8700].includes(v.options[0]));
}

/** Big calories under the word, as on wide, short packs. */
const under = (lines: Spot[], name: Spot): Value[] =>
  lines
    .filter((l) => /^\W*\d{1,4}\W*$/.test(l.text) && l.height > name.height * 0.8 && Math.abs(l.x - name.x) < name.width && l.y > name.y && l.y - name.y < 2.5 * Math.max(l.height, name.height))
    .flatMap((l) => numbersIn(l.text, left(l), l.width / l.text.length))
    .sort((a, b) => a.x - b.x)
    .slice(0, 1);

interface Heading {
  x: number;
  y: number;
  ml: boolean;
  /** Says "per" on the same line. */
  per: boolean;
}

/** Where "100 g" heads a column. */
function findHundred(lines: Spot[]): Heading[] {
  return lines.flatMap((l) => {
    const m = /(?:\b|^|[a-z])(?:1[0oO]{2}|[tTiIl][oO0][0oOq])\s*(?:g|9|q|6|m[ltI1]|gm|gms|grams?)(?![a-z0-9])/i.exec(l.text);
    if (!m || /kcal|\bkj/.test(l.plain.slice(0, m.index)) || /size|satisf/.test(l.plain)) return [];
    return [{ x: left(l) + (m.index + m[0].length / 2) * (l.width / l.text.length), y: l.y, per: /\bper?\b/.test(l.plain), ml: /m[lti1]/i.test(m[0].toLowerCase()) && !/gm|gram/i.test(m[0]) }];
  });
}

function findServing(lines: Spot[], slope: number, hundred: Heading[]): { size: number | null; unit: 'g' | 'ml'; text: string } {
  const say = (s: string) => {
    const cut = s.replace(/^[\s:;.,=-]+/, '').split(/[([,]/)[0].trim();
    return /^(?:about |approx\.? )?[\d½¼¾⅓⅔][\d\s./½¼¾⅓⅔]*\s*[a-z]/i.test(cut) && cut.length < 40 && !/^[\d.]+\s*(?:g|ml)\b/i.test(cut) ? cut : '';
  };
  let words = '';
  for (const l of lines) {
    const near = lines
      .filter((o) => o !== l && o.x > l.x && Math.abs(o.y - l.y - Math.tan(slope) * (o.x - l.x)) < Math.max(l.height, o.height) * 0.6)
      .sort((a, b) => a.x - b.x);
    let own = l.text;
    let said = l.plain;
    if (/^\W*serv(?:ing|e)?\W*$/.test(l.plain) && near.length) {
      own += ` ${near[0].text}`; // "Serving" and "Size" found apart
      said += ` ${near.shift()!.plain}`;
    }
    const m = /(?:serv(?:ing|e|\.)?\s*s[il1]ze|portion size|serving\s*=)\s*[:=.]?/.exec(said);
    if (!m) continue;
    own = own.slice(m.index + m[0].length);
    const below = lines
      .filter((o) => o !== l && Math.abs(left(o) - left(l)) < l.width && o.y > l.y && o.y - l.y < l.height * 1.9)
      .sort((a, b) => a.y - b.y);
    const text = [own, ...near.map((o) => o.text)].join(' ');
    words ||= say(text) || say(below[0]?.text ?? '');
    const texts = [own, ...near.map((o) => o.text), ...below.map((o) => o.text)];
    const size = sizeIn(texts.find((t) => /\(\s*\d[\d.]*\s*(?:g|9|ml)/i.test(t)) ?? texts.find((t) => sizeIn(t)) ?? '');
    if (size) return { ...size, text: words };
  }
  // "Per 1 cup (43 g)", "per portion (80g)", "Per 45g", or "(153g)" over a column
  for (const l of lines) {
    if (/kcal|\bkj|adult|container|contents|\bnet\b|produces/.test(l.plain)) continue;
    for (const part of l.text.split(/(?=\bper\b)/i)) {
      const size = sizeIn(part);
      if (!size || size.size === 100 || !/\bper\b|^\W*\(\d|serving|portion/i.test(part)) continue;
      return { ...size, text: words || say(part.replace(/^.*?per\s*/i, '')) };
    }
  }
  // A column headed "180g" beside the one headed "100g"
  for (const h of hundred)
    for (const l of lines)
      if (/^\W*\d[\d.]*\s*(?:g|ml)\W*$/i.test(l.text) && Math.abs(l.y - h.y - Math.tan(slope) * (l.x - h.x)) < l.height) {
        const size = sizeIn(l.text);
        if (size && size.size !== 100 && size.size > 5) return { ...size, text: words };
      }
  return { size: null, unit: 'g', text: words };
}

// ---- Putting it together --------------------------------------------------------------------------------------

/** Calories the carbs, protein and fat would give. */
const fromParts = (v: { carbs: number; protein: number; fat: number }) => 4 * v.carbs + 4 * v.protein + 9 * v.fat;

/** Whether calories fit the rest: fibre, sweeteners, alcohol and rounding all leave a gap, so this is generous. */
export function addsUp({ kcal, carbs, protein, fat }: LabelValues): boolean {
  if (kcal == null || carbs == null || protein == null || fat == null) return false;
  return Math.abs(kcal - fromParts({ carbs, protein, fat })) <= Math.max(10, 0.12 * kcal);
}

/** Picks between readings of the same print (1g or 19?) by which makes the calories fit. */
function settle(cells: Record<LabelField, Value | null>, per100: boolean): { values: LabelValues; plain: boolean } {
  const weight = (v: Value | null) => {
    if (!v) return [null];
    const all = [...v.options, ...(per100 && v.options[0] > 9 && Number.isInteger(v.options[0]) ? [v.options[0] / 10] : []), ...(per100 && v.options[0] > 99 ? [v.options[0] / 100] : [])];
    const real = per100 ? all.filter((o) => o <= 100) : all;
    return real.length ? real : [null];
  };
  const [carbs, protein, fat] = [weight(cells.carbs), weight(cells.protein), weight(cells.fat)];
  const kcal = cells.kcal?.options ?? [null];
  let best: LabelValues = { kcal: kcal[0], carbs: carbs[0], protein: protein[0], fat: fat[0] };
  if (addsUp(best) || Object.values(best).some((v) => v == null)) return { values: best, plain: true };
  let least = Infinity;
  for (const [a, k] of kcal.entries())
    for (const [b, c] of carbs.entries())
      for (const [d, p] of protein.entries())
        for (const [e, f] of fat.entries()) {
          const v = { kcal: k!, carbs: c!, protein: p!, fat: f! };
          const gap = Math.abs(k! - fromParts(v)) / Math.max(20, k!) + 0.08 * (a + b + d + e);
          if (gap < least) {
            least = gap;
            if (addsUp(v)) best = v;
          }
        }
  return { values: best, plain: false };
}

/** Reads the numbers on the assumption that the label is laid out one particular way. */
function readAs(lines: Spot[], layout: Layout, hundred: Heading[], perServing: boolean, european: boolean) {
  const rows = findRows(lines, layout);
  const weights = (['carbs', 'protein', 'fat'] as const).map((f) => {
    const all = rows.filter((r) => r.field === f).map((r) => r.values.filter((v) => v.unit === 'g' || v.unit === ''));
    // The first row with a weight in grams, or failing that the fullest.
    return all.find((r) => r.some((v) => v.unit === 'g')) ?? all.sort((a, b) => b.length - a.length)[0] ?? [];
  });
  const columns = Math.max(0, ...weights.map((w) => w.length));
  const per100 = hundred.length > 0 ? !(perServing && columns < 2) : european && columns < 2;

  // The column to read: under "100 g", or else the first.
  let column: number | null = null;
  let reach = Infinity;
  if (columns > 1 && !layout.below) {
    const many = weights.filter((w) => w.length > 1);
    const gaps = many.map((w) => w[1].x - w[0].x).sort((a, b) => a - b);
    reach = gaps[gaps.length >> 1] * 0.5;
    const all = weights.flat().map((v) => v.x);
    const head = per100 && hundred.length ? hundred.map((h) => ({ h, d: Math.min(...all.map((x) => Math.abs(x - h.x))) })).sort((a, b) => a.d - b.d)[0].h.x : null;
    const picks = many.map((w) => (head == null ? w[0].x : w.reduce((a, b) => (Math.abs(b.x - head) < Math.abs(a.x - head) ? b : a)).x)).sort((a, b) => a - b);
    column = picks[picks.length >> 1];
  }
  const choose = (values: Value[], room = reach) => {
    if (column == null) return values[0] ?? null;
    const near = values.reduce<Value | null>((a, b) => (a && Math.abs(a.x - column) <= Math.abs(b.x - column) ? a : b), null);
    return near && Math.abs(near.x - column) <= room ? near : null;
  };

  const named = rows.filter((r) => r.field === 'kcal');
  const fromKj = (v: Value): Value => ({ ...v, unit: 'kcal', options: v.options.map((o) => Math.round(o / 4.184)) });
  const sources = [
    findEnergy(lines, 'kcal'),
    named.filter((r) => !r.kj).flatMap((r) => r.values.filter((v) => v.unit === '')),
    named.filter((r) => !r.values.length).flatMap((r) => under(lines, r.line)),
    [...findEnergy(lines, 'kj'), ...named.filter((r) => r.kj).flatMap((r) => r.values.filter((v) => v.unit === ''))].map(fromKj),
  ];
  let kcal: Value | null = null;
  for (const s of sources) kcal ??= choose(s, reach * 1.2);
  if (per100 && kcal && kcal.options[0] > 950) kcal = null; // more than pure fat
  const { values, plain } = settle({ kcal, carbs: choose(weights[0]), protein: choose(weights[1]), fat: choose(weights[2]) }, per100);
  return { values, plain, per100, names: new Set(rows.map((r) => r.field)).size };
}

/** Lines of running text as one line, in reading order: "Energy 349kJ/83kcal, Fat 1.5g, of which…" */
function asProse(lines: Spot[], slope: number): Spot[] {
  const flat = (l: Spot) => l.y - Math.tan(slope) * l.x;
  const several = lines.filter((l) => NAMES.filter(([, p]) => p.test(l.plain)).length + (OTHER.test(l.plain) ? 1 : 0) > 1 && /\d/.test(l.text));
  if (several.length < 2) return [];
  const start = several.sort((a, b) => b.width - a.width)[0];
  const block = lines.filter((l) => Math.min(l.x + l.width / 2, start.x + start.width / 2) - Math.max(left(l), left(start)) > 0.5 * Math.min(l.width, start.width));
  const text = block.sort((a, b) => (Math.abs(flat(a) - flat(b)) < 0.5 * Math.min(a.height, b.height) ? a.x - b.x : flat(a) - flat(b))).map((l) => l.text).join(' ');
  return [{ ...start, text, plain: plainly(text), x: text.length / 2, y: 0, width: text.length, height: 1, angle: 0 }];
}

const spots = (lines: TextLine[]): Spot[] =>
  lines.map((l) => {
    const aside = /\bcal\w*\s*from\s*fat.*$/i.exec(l.text); // "Calories 120  Calories from Fat 20"
    const text = aside ? l.text.slice(0, aside.index) + ' '.repeat(aside[0].length) : l.text;
    return { ...l, text, plain: plainly(text) };
  });

function slopeOf(lines: TextLine[]): number {
  const long = lines.filter((l) => l.width > 3 * l.height).map((l) => l.angle).sort((a, b) => a - b);
  return long[long.length >> 1] ?? 0;
}

/** Reads a label, or null if these lines aren't one. */
export function readPrintedLabel(input: TextLine[]): PrintedLabel | null {
  const lines = spots(input);
  if (!lines.length) return null;
  const slope = slopeOf(lines);
  const top = Math.min(...lines.map((l) => l.y));
  const tall = Math.max(1, Math.max(...lines.map((l) => l.y)) - top);
  const american = lines.some((l) => /\bcalorie/.test(l.plain) && !ADVICE.test(l.plain));
  // US labels are per serving; a stray "100g" on one is a misread percentage.
  const hundred = findHundred(lines).filter((h) => !american || h.per);
  const serving = findServing(lines, slope, hundred);
  // Tables with kJ must give values per 100 g, so one column without a heading is that.
  const european = !american && !hundred.length && serving.size == null && lines.some((l) => /\bkj\b|\dkj/.test(l.plain)) && !lines.some((l) => /serv|portion/.test(l.plain));

  let best: ReturnType<typeof readAs> | null = null;
  let most = 0;
  const consider = (from: Spot[], layout: Layout, cost: number, perServing = american && serving.size != null) => {
    const r = readAs(from, layout, hundred, perServing, european);
    const score = Object.values(r.values).filter((v) => v != null).length + (addsUp(r.values) ? 2 : 0) + (r.names > 1 ? 0.5 : 0) - cost;
    if (r.names > 1 && score > most) {
      most = score;
      best = r;
    }
  };
  for (const turn of [0, 0.02, -0.02, 0.04, -0.04, 0.06, -0.06, 0.09, -0.09, 0.12, -0.12])
    for (const bend of [0, 0.06, -0.06, 0.12, -0.12, 0.25, -0.25]) consider(lines, { tilt: (y) => slope + turn + bend * ((y - top) / tall - 0.5) }, 4 * Math.abs(turn) + 1.5 * Math.abs(bend));
  consider(asProse(lines, slope), { tilt: () => 0 }, 0.3);
  consider(lines, { tilt: () => slope, below: true }, 0.6);
  if (!best) return null;
  const { values, per100, plain } = best as ReturnType<typeof readAs>;
  return { per: per100 ? '100' : 'serving', unit: per100 && hundred[0]?.ml ? 'ml' : serving.unit, servingSize: serving.size, servingText: serving.text, values, plain };
}

/** The part of the photo with the nutrition table, straightened, for a closer look. Null if there's no sign of one. */
export function panelIn(input: TextLine[], photo: { width: number; height: number }): PhotoWindow | null {
  const lines = spots(input);
  const signs = lines.filter((l) => NAMES.some(([, p]) => p.test(l.plain)) || /\b(?:saturate|sugars|fibre|fiber|sodium|cholest|serving|nutrition|typical)/.test(l.plain) || /\d\s?(?:kcal|kj)\b/.test(l.plain));
  if (signs.length < 2) return null;
  const slope = slopeOf(signs.length > 3 ? signs : lines);
  const cos = Math.cos(slope);
  const sin = Math.sin(slope);
  const flat = (l: TextLine) => ({ u: l.x * cos + l.y * sin, v: -l.x * sin + l.y * cos, w: l.width, h: l.height });
  const boxes = signs.map(flat);
  let [l, r, t, b] = [Math.min(...boxes.map((o) => o.u - o.w / 2)), Math.max(...boxes.map((o) => o.u + o.w / 2)), Math.min(...boxes.map((o) => o.v)), Math.max(...boxes.map((o) => o.v))];
  const row = boxes.map((o) => o.h).sort((x, y) => x - y)[boxes.length >> 1];
  // Columns of numbers beside the names.
  for (const o of lines.filter((x) => /^\W*\d/.test(x.text)).map(flat)) if (o.v > t && o.v < b && o.u < r + 1.5 * (r - l)) r = Math.max(r, o.u + o.w / 2);
  const wide = r - l;
  l -= 0.08 * wide + row;
  r += 0.2 * wide + row;
  t -= 4.5 * row; // headings
  b += 2.5 * row;
  const box = { x: ((l + r) / 2) * cos - ((t + b) / 2) * sin, y: ((l + r) / 2) * sin + ((t + b) / 2) * cos, width: r - l, height: b - t, angle: slope };
  return box.width * box.height < 1.2 * photo.width * photo.height ? box : { x: photo.width / 2, y: photo.height / 2, width: photo.width, height: photo.height, angle: slope };
}

// ---- Looking again --------------------------------------------------------------------------------------------

/** What to read: the whole photo, or a window in it after some quarter turns. `side` is how finely to look. */
export interface Look {
  window?: PhotoWindow;
  turns?: number;
  side?: number;
  /** Widens letters, for narrow typefaces. */
  stretch?: number;
}
/** The lines found, and the size of the photo after the quarter turns it took to read them. */
export interface Seen {
  lines: TextLine[];
  turns: number;
  width: number;
  height: number;
}

const merit = (l: PrintedLabel | null) => (l ? LABEL_FIELDS.filter((f) => l.values[f] != null).length + (addsUp(l.values) ? (l.plain ? 2 : 1.5) : 0) : 0);

/** What a photo of a label says, and where in the photo the table is. */
export interface LabelPhoto {
  label: PrintedLabel | null;
  panel: { window: PhotoWindow; turns: number } | null;
}

/** Reads the label in a photo. If the numbers don't all make sense, it looks closer at the table and keeps the better answer. */
export async function readLabelPhoto(look: (at: Look) => Promise<Seen>): Promise<LabelPhoto> {
  const first = await look({});
  const panel = panelIn(first.lines, first);
  const where = panel && { window: panel, turns: first.turns };
  let best = readPrintedLabel(first.lines);
  if (merit(best) === 6) return { label: best, panel: where };
  const at: Look = { window: panel ?? undefined, turns: first.turns };
  const tries: Look[] = [panel ? at : { ...at, side: 1600 }, { ...at, side: 1440, stretch: 1.6 }];
  const answers = [best];
  for (const next of tries) {
    const label = readPrintedLabel((await look(next)).lines);
    if (!label) continue;
    answers.push(label);
    if (merit(label) > merit(best) || (merit(label) === merit(best) && !next.stretch)) best = label;
    if (merit(best) === 6) break;
  }
  if (!best) return { label: null, panel: where };
  // What one look missed, another may have seen.
  const rest = answers.filter((l): l is PrintedLabel => !!l && l !== best);
  const values = { ...best.values };
  for (const f of LABEL_FIELDS) values[f] ??= rest.find((l) => l.per === best!.per && l.values[f] != null)?.values[f] ?? null;
  const label = {
    ...best,
    values,
    servingSize: best.servingSize ?? rest.find((l) => l.servingSize != null)?.servingSize ?? null,
    servingText: best.servingText || (rest.find((l) => l.servingText)?.servingText ?? ''),
  };
  return { label, panel: where };
}
