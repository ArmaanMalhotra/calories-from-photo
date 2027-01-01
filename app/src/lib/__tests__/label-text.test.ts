import { boxesFrom, lettersFrom } from '../../../public/recogniser/text-reader.js';
import { addsUp, panelIn, readLabelPhoto, readPrintedLabel, type Look, type TextLine } from '../label-text';

/** Lines as the reader gives them: [text, left edge, row]. `tilt` leans the whole label, as a hand-held photo does. */
function lines(cells: [string, number, number][], tilt = 0): TextLine[] {
  return cells.map(([text, left, row]) => {
    const width = text.length * 10;
    const x = left + width / 2;
    return { text, sure: 0.95, x, y: 100 + row * 30 + Math.tan(tilt) * x, width, height: 20, angle: tilt };
  });
}

const US: [string, number, number][] = [
  ['Nutrition Facts', 0, 0],
  ['8 servings per container', 0, 1],
  ['Serving size', 0, 2],
  ['2/3 cup (55g)', 220, 2],
  ['Amount per serving', 0, 3],
  ['Calories', 0, 4],
  ['230', 280, 4],
  ['% Daily Value*', 200, 5],
  ['Total Fat 8g', 0, 6],
  ['10%', 300, 6],
  ['Saturated Fat 1g', 20, 7],
  ['5%', 300, 7],
  ['Trans Fat 0g', 20, 8],
  ['Sodium 160mg', 0, 9],
  ['7%', 300, 9],
  ['Total Carbohydrate 37g', 0, 10],
  ['13%', 300, 10],
  ['Dietary Fiber 4g', 20, 11],
  ['Total Sugars 12g', 20, 12],
  ['Protein 3g', 0, 13],
];

const UK: [string, number, number][] = [
  ['Typical values', 0, 0],
  ['per 100g', 250, 0],
  ['per 30g serving', 380, 0],
  ['Energy', 0, 1],
  ['1623kJ', 250, 1],
  ['487kJ', 400, 1],
  ['383kcal', 250, 2],
  ['115kcal', 400, 2],
  ['Fat', 0, 3],
  ['1.0g', 250, 3],
  ['0.3g', 400, 3],
  ['of which saturates', 0, 4],
  ['0.2g', 250, 4],
  ['<0.1g', 400, 4],
  ['Carbohydrate', 0, 5],
  ['85g', 250, 5],
  ['26g', 400, 5],
  ['of which sugars', 0, 6],
  ['5.9g', 250, 6],
  ['1.8g', 400, 6],
  ['Protein', 0, 7],
  ['7.1g', 250, 7],
  ['2.1g', 400, 7],
  ['Salt', 0, 8],
  ['0.71g', 250, 8],
  ['0.21g', 400, 8],
];
const swap = (cells: [string, number, number][], from: string, to: string) => cells.map(([t, x, y]): [string, number, number] => [t === from ? to : t, x, y]);

describe('readPrintedLabel', () => {
  it('reads a US label per serving', () => {
    expect(readPrintedLabel(lines(US))).toMatchObject({ per: 'serving', servingSize: 55, unit: 'g', servingText: '2/3 cup', values: { kcal: 230, carbs: 37, protein: 3, fat: 8 } });
  });

  it('reads the per 100 g column of a UK table, and its serving', () => {
    expect(readPrintedLabel(lines(UK))).toMatchObject({ per: '100', servingSize: 30, values: { kcal: 383, carbs: 85, protein: 7.1, fat: 1 } });
  });

  it('copes with a tilted photo', () => {
    for (const tilt of [-0.15, 0.1]) {
      expect(readPrintedLabel(lines(US, tilt))?.values).toEqual({ kcal: 230, carbs: 37, protein: 3, fat: 8 });
      expect(readPrintedLabel(lines(UK, tilt))?.values).toEqual({ kcal: 383, carbs: 85, protein: 7.1, fat: 1 });
    }
  });

  it('uses the per 100 g column when it comes second, as in Australia', () => {
    const mirrored = UK.map(([t, x, y]): [string, number, number] => [t, x === 250 ? 400 : x >= 380 ? 230 : x, y]);
    expect(readPrintedLabel(lines(mirrored))).toMatchObject({ per: '100', values: { kcal: 383, carbs: 85, protein: 7.1, fat: 1 } });
  });

  it('works out a "g" misread as a 9, and says so', () => {
    const r = readPrintedLabel(lines(swap(US, 'Total Carbohydrate 37g', 'Total Carbohydrate 379')));
    expect(r?.values.carbs).toBe(37);
    expect(r?.plain).toBe(false);
  });

  it('turns kJ into kcal when that’s all there is', () => {
    const only = UK.filter(([t]) => !t.endsWith('kcal'));
    expect(readPrintedLabel(lines(only))?.values.kcal).toBe(388);
  });

  it('takes "nil" and "less than 1g" as none', () => {
    const none = swap(swap(UK, '85g', 'nil'), '1.0g', 'less than 1g');
    expect(readPrintedLabel(lines(none))?.values).toMatchObject({ carbs: 0, fat: 0 });
  });

  it('reads running text', () => {
    const r = readPrintedLabel(lines([
      ['Typical values per 100g: Energy 1426kJ/341kcal, Fat', 0, 0],
      ['16.7g, of which saturates 10.1g, Carbohydrates 24.9g,', 0, 1],
      ['of which sugars 2.4g, Protein 22.3g, Salt 2.92g.', 0, 2],
    ]));
    expect(r).toMatchObject({ per: '100', values: { kcal: 341, carbs: 24.9, protein: 22.3, fat: 16.7 } });
  });

  it('leaves out what it can’t find instead of guessing', () => {
    const r = readPrintedLabel(lines(US.filter(([t]) => !t.startsWith('Protein'))));
    expect(r?.values).toEqual({ kcal: 230, carbs: 37, protein: null, fat: 8 });
  });

  it('doesn’t take daily intakes or "calories from fat" for the food’s own', () => {
    const extra: [string, number, number][] = [
      ['Calories from Fat 70', 120, 5],
      ['Total Fat Less than 65g', 0, 16],
      ['*Based on a 2,000 calorie diet', 0, 17],
    ];
    expect(readPrintedLabel(lines([...US, ...extra]))?.values).toEqual({ kcal: 230, carbs: 37, protein: 3, fat: 8 });
  });

  it('says no to other writing', () => {
    expect(readPrintedLabel([])).toBeNull();
    expect(readPrintedLabel(lines([['INGREDIENTS: Wheat flour, sugar, palm oil 12%', 0, 0], ['Best before 28 FEB 26', 0, 1]]))).toBeNull();
  });
});

describe('readLabelPhoto', () => {
  const seen = (l: TextLine[]) => ({ lines: l, turns: 0, width: 1000, height: 1400 });

  it('looks once when everything fits', async () => {
    const look = jest.fn(async (_at: Look) => seen(lines(US)));
    const r = await readLabelPhoto(look);
    expect(r.label?.values.kcal).toBe(230);
    expect(look).toHaveBeenCalledTimes(1);
  });

  it('looks closer at the table when something is missing, and combines what it saw', async () => {
    const first = lines(US.filter(([t]) => !t.startsWith('Protein') && t !== '2/3 cup (55g)'));
    const look = jest.fn(async (at: Look) => seen(at.window ? lines(US) : first));
    const r = await readLabelPhoto(look);
    expect(look.mock.calls[1][0].window).toBeTruthy();
    expect(r.label).toMatchObject({ servingSize: 55, values: { kcal: 230, carbs: 37, protein: 3, fat: 8 } });
  });
});

it('finds the table in the photo', () => {
  const w = panelIn(lines(US), { width: 1000, height: 1400 })!;
  expect(w.x - w.width / 2).toBeLessThan(0);
  expect(w.x + w.width / 2).toBeGreaterThan(310);
  expect(panelIn(lines([['Hello', 0, 0]]), { width: 100, height: 100 })).toBeNull();
});

it('knows when calories fit', () => {
  expect(addsUp({ kcal: 230, carbs: 37, protein: 3, fat: 8 })).toBe(true);
  expect(addsUp({ kcal: 230, carbs: 37, protein: 30, fat: 8 })).toBe(false);
  expect(addsUp({ kcal: 230, carbs: 37, protein: null, fat: 8 })).toBe(false);
});

describe('the reader', () => {
  it('boxes each line in the finder’s map', () => {
    const w = 64;
    const map = new Float32Array(w * 32);
    for (let y = 4; y < 9; y++) for (let x = 10; x < 50; x++) map[y * w + x] = 0.9;
    for (let y = 20; y < 25; y++) for (let x = 5; x < 20; x++) map[y * w + x] = 0.4; // too faint
    const boxes = boxesFrom(map, w, 32);
    expect(boxes).toHaveLength(1);
    expect(boxes[0].x).toBeCloseTo(30, 0);
    expect(boxes[0].y).toBeCloseTo(6.5, 0);
    expect(boxes[0].width).toBeGreaterThan(40);
    expect(Math.abs(boxes[0].angle)).toBeLessThan(0.01);
  });

  it('drops blanks and repeats', () => {
    const letters = ['a', 'b'];
    const steps = [0, 1, 1, 0, 1, 2]; // blank, a, a, blank, a, b
    const scores = new Float32Array(steps.length * 3);
    steps.forEach((k, i) => (scores[i * 3 + k] = 1));
    expect(lettersFrom(scores, steps.length, letters)).toEqual({ text: 'aab', sure: 1 });
  });
});
