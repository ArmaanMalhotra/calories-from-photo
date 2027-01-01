import phrases from '../../../scripts/phrases/phrases.json';
import { judge, type Phrase } from '../../../scripts/phrases/score';
import { describeMeal } from '../describe';

/** Keeps typed meals from getting worse. Raise the numbers when they improve; see docs/ACCURACY.md. */
describe('typed meals', () => {
  it.each([
    ['development', 211],
    ['unseen', 56],
    ['unseen2', 80],
  ] as const)('%s phrases', (set, least) => {
    const results = (phrases[set] as Phrase[]).map((p) => judge(p, describeMeal(p.phrase).items).verdict);
    expect(results.filter((v) => v === 'right').length).toBeGreaterThanOrEqual(least);
  });
});
