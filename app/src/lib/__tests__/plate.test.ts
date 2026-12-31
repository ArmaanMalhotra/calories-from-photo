import foods from '../../../public/recogniser/foods.json';
import { foodVectors, plateFoods, similarities, WINDOWS } from '../../../public/recogniser/plate.js';
import { toFoods } from '../guesses';

const vectors = foodVectors({ ...foods, vectors: Int8Array.from(atob(foods.vectors), (c) => c.charCodeAt(0)) });
const { labels } = foods;
const at = (name: string) => vectors[labels.indexOf(name)];
/** Similarities for a picture that looks exactly like these foods. */
const like = (...names: string[]) => similarities(vectors, at(names[0]).map((_, k) => names.reduce((a, n) => a + at(n)[k], 0)));
const names = (r: { label: string }[]) => r.map((x) => x.label);

describe('foods on a plate', () => {
  it('looks at five windows inside the photo', () => {
    expect(WINDOWS).toHaveLength(5);
    expect(WINDOWS.flat().every((x) => x >= 0 && x <= 0.5)).toBe(true);
  });

  it('gives a food its own vector as the closest', () => {
    const s = like('Broccoli');
    expect(labels[s.indexOf(Math.max(...s))]).toBe('Broccoli');
    expect(Math.max(...s)).toBeCloseTo(1, 4);
  });

  it('finds foods that each fill a different part', () => {
    const found = plateFoods(labels, vectors, like('Broccoli', 'Croissant'), [like('Broccoli'), like('Croissant')]);
    expect(names(found).sort()).toEqual(['Broccoli', 'Croissant']);
  });

  it('names look-alikes once', () => {
    const found = plateFoods(labels, vectors, like('Roast chicken'), [like('Roast chicken'), like('Grilled chicken breast')]);
    expect(names(found).filter((n) => /chicken/i.test(n))).toHaveLength(1);
  });

  it('puts a certain main food first and doesn’t repeat it', () => {
    const found = plateFoods(labels, vectors, like('Broccoli', 'Croissant'), [like('Broccoli'), like('Croissant')], 'Croissant');
    expect(names(found)).toEqual(['Croissant', 'Broccoli']);
  });

  it('never offers things that aren’t food', () => {
    const other = labels.find((l) => l.startsWith('!'))!;
    expect(names(plateFoods(labels, vectors, like(other), [like(other)])).some((n) => n.startsWith('!'))).toBe(false);
  });

  it('keeps to the limit, and everything found can be logged', () => {
    const many = ['Broccoli', 'Croissant', 'Apple', 'Sushi', 'Cheese pizza'];
    const found = plateFoods(labels, vectors, like(...many), many.map((n) => like(n)), null, 3);
    expect(found).toHaveLength(3);
    expect(toFoods(found).map((f) => f.name)).toEqual(names(found));
  });
});
