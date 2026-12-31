import { analyzeMeal } from '../ai/pipeline';
import { availableProviders } from '../ai/providers';
import { loadAiSettings, setProvider } from '../settings';

const mockStore = new Map<string, string>();
jest.mock('../secure-storage', () => ({
  getItem: async (k: string) => mockStore.get(k) ?? null,
  setItem: async (k: string, v: string) => void mockStore.set(k, v),
  deleteItem: async (k: string) => void mockStore.delete(k),
}));
jest.mock('../ai/hosted', () => ({ ...jest.requireActual('../ai/hosted'), FREE_AI_URL: '' }));

describe('free AI before its server exists', () => {
  it('is not offered', () => expect(availableProviders()).not.toContain('free'));

  it('is never chosen, even if it was saved earlier', async () => {
    expect((await loadAiSettings()).provider).not.toBe('free');
    await setProvider('free');
    const s = await loadAiSettings();
    expect(s.provider).not.toBe('free');
    expect(s.ready).toBe(false);
  });

  it('makes no network request if called anyway', async () => {
    const fetchMock = jest.fn();
    const real = globalThis.fetch;
    globalThis.fetch = fetchMock as any;
    await expect(analyzeMeal({ provider: 'free', model: '', apiKey: '', note: 'toast' })).rejects.toThrow('isn’t available');
    expect(fetchMock).not.toHaveBeenCalled();
    globalThis.fetch = real;
  });
});
