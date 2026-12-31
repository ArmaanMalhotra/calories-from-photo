import { configuredUrl, FREE_AI_URL } from '../ai/hosted';
import { readLabel } from '../ai/label';
import { analyzeMeal } from '../ai/pipeline';
import { AiError } from '../ai/providers';
import { getConsent, loadAiSettings, setApiKey, setConsent, setProvider, withdrawAllConsent } from '../settings';

// In-memory stand-in for the Keychain / browser storage.
const mockStore = new Map<string, string>();
jest.mock('../secure-storage', () => ({
  getItem: async (k: string) => mockStore.get(k) ?? null,
  setItem: async (k: string, v: string) => void mockStore.set(k, v),
  deleteItem: async (k: string) => void mockStore.delete(k),
}));

// Pretend the server has been deployed.
jest.mock('../ai/hosted', () => ({ ...jest.requireActual('../ai/hosted'), FREE_AI_URL: 'https://free-ai.example.workers.dev' }));

const MEAL_JSON = JSON.stringify({
  isFood: true,
  mealName: 'Banana',
  items: [
    {
      name: 'Banana',
      usdaSearch: 'Bananas raw',
      grams: 118,
      confidence: 'high',
      isHiddenFat: false,
      kcalPer100g: 89,
      proteinPer100g: 1.1,
      carbsPer100g: 23,
      fatPer100g: 0.3,
      note: '',
    },
  ],
  followUps: [],
});

const reply = (status: number, body: unknown) =>
  Promise.resolve({ ok: status >= 200 && status < 300, status, text: async () => JSON.stringify(body) });

describe('free built-in AI', () => {
  const realFetch = globalThis.fetch;
  beforeEach(() => mockStore.clear());
  afterEach(() => {
    globalThis.fetch = realFetch;
  });

  it('is the default, and is ready without a key', async () => {
    const s = await loadAiSettings();
    expect(s.provider).toBe('free');
    expect(s.ready).toBe(true);
    expect(s.apiKey).toBeNull();
  });

  it('needs a key once someone picks their own service', async () => {
    await setProvider('gemini');
    expect((await loadAiSettings()).ready).toBe(false);
    await setApiKey('gemini', 'AIza-test');
    expect((await loadAiSettings()).ready).toBe(true);
  });

  it('keeps consent separate per destination', async () => {
    await setConsent('gemini', true);
    expect(await getConsent('gemini')).toBe(true);
    expect(await getConsent('free')).toBe(false);
    await setConsent('free', true);
    await withdrawAllConsent();
    expect(await getConsent('free')).toBe(false);
    expect(await getConsent('gemini')).toBe(false);
  });

  it('sends only the task, photo, note and an anonymous device id to the server', async () => {
    const fetchMock = jest.fn().mockReturnValue(reply(200, { text: MEAL_JSON, remainingToday: 9 }));
    globalThis.fetch = fetchMock as any;
    const r = await analyzeMeal({ provider: 'free', model: 'ignored', apiKey: '', imageBase64: 'aGVsbG8=', note: 'ate it all' });
    expect(r.mealName).toBe('Banana');

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(`${FREE_AI_URL}/v1/analyze`);
    expect(JSON.parse(init.body)).toEqual({ task: 'meal_analysis', imageBase64: 'aGVsbG8=', note: 'ate it all' });
    expect(init.headers['x-device-id']).toMatch(/^[0-9a-f]{32}$/);
    expect(init.headers.authorization).toBeUndefined();

    // Same id next time.
    await analyzeMeal({ provider: 'free', model: 'ignored', apiKey: '', note: 'toast' });
    expect(fetchMock.mock.calls[1][1].headers['x-device-id']).toBe(init.headers['x-device-id']);
  });

  it('uses the label task for nutrition labels', async () => {
    const label = { isLabel: true, productName: 'Bar', servingGrams: 40, servingDescription: '1 bar', kcal: 190, protein: 8, carbs: 22, fat: 7, per100Only: false };
    const fetchMock = jest.fn().mockReturnValue(reply(200, { text: JSON.stringify(label) }));
    globalThis.fetch = fetchMock as any;
    const r = await readLabel({ provider: 'free', model: 'ignored', apiKey: '', imageBase64: 'aGVsbG8=' });
    expect(r.kcal).toBe(190);
    expect(JSON.parse(fetchMock.mock.calls[0][1].body).task).toBe('nutrition_label');
  });

  it('shows the server’s friendly message when free scans run out', async () => {
    globalThis.fetch = jest.fn().mockReturnValue(
      reply(429, { error: 'daily_limit', message: 'You’ve used today’s free scans.' })
    ) as any;
    const err = await analyzeMeal({ provider: 'free', model: 'x', apiKey: '', note: 'toast' }).catch((e) => e);
    expect(err).toBeInstanceOf(AiError);
    expect(err.kind).toBe('rate_limit');
    expect(err.message).toBe('You’ve used today’s free scans.');
  });
});

it('only accepts a real server address', () => {
  expect(configuredUrl('https://calories-from-photo-ai.REPLACE-ME.workers.dev')).toBe('');
  expect(configuredUrl(undefined)).toBe('');
  expect(configuredUrl('not a url')).toBe('');
  expect(configuredUrl('https://x.workers.dev/')).toBe('https://x.workers.dev');
  expect(configuredUrl('http://localhost:8787')).toBe('http://localhost:8787');
});
