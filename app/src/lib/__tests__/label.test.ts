import { parseLabel, readLabel } from '../ai/label';

const US_LABEL = {
  isLabel: true,
  productName: 'Honey Oat Granola',
  servingGrams: 55,
  servingDescription: '2/3 cup (55g)',
  kcal: 240,
  protein: 5,
  carbs: 38,
  fat: 8,
  per100Only: false,
};

describe('parseLabel', () => {
  it('parses clean JSON', () => {
    expect(parseLabel(JSON.stringify(US_LABEL))).toEqual(US_LABEL);
  });

  it('recovers JSON wrapped in prose or code fences', () => {
    const r = parseLabel('Here you go:\n```json\n' + JSON.stringify(US_LABEL) + '\n```');
    expect(r.kcal).toBe(240);
  });

  it('clamps nonsense values', () => {
    const r = parseLabel(JSON.stringify({ ...US_LABEL, kcal: -5, fat: 'abc', servingGrams: 99999 }));
    expect(r.kcal).toBe(0);
    expect(r.fat).toBe(0);
    expect(r.servingGrams).toBe(2000);
  });
});

describe('readLabel', () => {
  const realFetch = globalThis.fetch;
  afterEach(() => {
    globalThis.fetch = realFetch;
  });

  const geminiReply = (obj: object) => {
    const payload = JSON.stringify({
      candidates: [{ content: { parts: [{ text: JSON.stringify(obj) }] }, finishReason: 'STOP' }],
    });
    return { ok: true, status: 200, text: async () => payload, json: async () => JSON.parse(payload) };
  };

  it('sends the label schema and returns the reading', async () => {
    const fetchMock = jest.fn().mockResolvedValue(geminiReply(US_LABEL));
    globalThis.fetch = fetchMock as any;
    const r = await readLabel({ provider: 'gemini', model: 'gemini-3.1-flash-lite', apiKey: 'k', imageBase64: 'AAAA' });
    expect(r.productName).toBe('Honey Oat Granola');
    const body = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(JSON.stringify(body)).toContain('servingDescription');
    expect(JSON.stringify(body)).toContain('nutrition labels');
  });

  it('throws a helpful error when the photo is not a label', async () => {
    globalThis.fetch = jest.fn().mockResolvedValue(geminiReply({ ...US_LABEL, isLabel: false })) as any;
    await expect(
      readLabel({ provider: 'gemini', model: 'gemini-3.1-flash-lite', apiKey: 'k', imageBase64: 'AAAA' })
    ).rejects.toThrow(/nutrition label/);
  });
});
