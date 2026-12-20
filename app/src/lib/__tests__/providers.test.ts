import { AiError, callProvider } from '../ai/providers';

const payload = JSON.stringify({ isFood: true, mealName: 'Toast', items: [], followUps: [] });

function mockFetch(...responses: { status?: number; body: unknown }[]) {
  const calls: { url: string; init: any }[] = [];
  let i = 0;
  (globalThis as any).fetch = jest.fn(async (url: string, init: any) => {
    calls.push({ url, init });
    const r = responses[Math.min(i++, responses.length - 1)];
    const status = r.status ?? 200;
    return { ok: status < 400, status, text: async () => JSON.stringify(r.body) };
  });
  return calls;
}

const input = { imageBase64: 'AAAA', userText: 'Estimate this meal.' };

describe('Gemini adapter', () => {
  it('sends image + schema and reads the text part (skipping thoughts)', async () => {
    const calls = mockFetch({
      body: { candidates: [{ content: { parts: [{ text: 'thinking…', thought: true }, { text: payload }] } }] },
    });
    const text = await callProvider('gemini', 'gemini-3.1-flash-lite', 'KEY', input);
    expect(text).toBe(payload);
    expect(calls[0].url).toContain('/models/gemini-3.1-flash-lite:generateContent');
    expect(calls[0].init.headers['x-goog-api-key']).toBe('KEY');
    const body = JSON.parse(calls[0].init.body);
    expect(body.contents[0].parts[1].inlineData).toEqual({ mimeType: 'image/jpeg', data: 'AAAA' });
    expect(body.generationConfig.responseMimeType).toBe('application/json');
    expect(JSON.stringify(body.generationConfig.responseJsonSchema)).not.toContain('additionalProperties');
  });

  it('retries without thinkingConfig if the model rejects it', async () => {
    const calls = mockFetch(
      { status: 400, body: { error: { message: 'Thinking level is not supported for this model.' } } },
      { body: { candidates: [{ content: { parts: [{ text: payload }] } }] } }
    );
    await callProvider('gemini', 'gemini-x', 'KEY', input);
    expect(calls).toHaveLength(2);
    expect(JSON.parse(calls[1].init.body).generationConfig.thinkingConfig).toBeUndefined();
  });

  it('maps a bad key to a friendly auth error', async () => {
    mockFetch({ status: 400, body: { error: { message: 'API key not valid. Please pass a valid API key.' } } });
    await expect(callProvider('gemini', 'm', 'bad', input)).rejects.toMatchObject({ kind: 'auth' });
  });
});

describe('Claude adapter', () => {
  it('sends a base64 image block and structured output config', async () => {
    const calls = mockFetch({ body: { stop_reason: 'end_turn', content: [{ type: 'text', text: payload }] } });
    const text = await callProvider('claude', 'claude-haiku-5-5', 'sk-ant-x', input);
    expect(text).toBe(payload);
    expect(calls[0].url).toBe('https://api.anthropic.com/v1/messages');
    expect(calls[0].init.headers['x-api-key']).toBe('sk-ant-x');
    expect(calls[0].init.headers['anthropic-version']).toBe('2026-10-21');
    const body = JSON.parse(calls[0].init.body);
    expect(body.model).toBe('claude-haiku-5-5');
    expect(body.messages[0].content[0]).toEqual({
      type: 'image',
      source: { type: 'base64', media_type: 'image/jpeg', data: 'AAAA' },
    });
    expect(body.output_config.format.type).toBe('json_schema');
  });

  it('reports refusals', async () => {
    mockFetch({ body: { stop_reason: 'refusal', content: [] } });
    await expect(callProvider('claude', 'claude-haiku-5-5', 'k', input)).rejects.toMatchObject({ kind: 'refused' });
  });
});

describe('OpenAI adapter', () => {
  it('uses the Responses API with a strict json_schema and reads output_text', async () => {
    const calls = mockFetch({
      body: { output: [{ type: 'reasoning' }, { type: 'message', content: [{ type: 'output_text', text: payload }] }] },
    });
    const text = await callProvider('openai', 'gpt-6-luna', 'sk-x', input);
    expect(text).toBe(payload);
    expect(calls[0].init.headers.authorization).toBe('Bearer sk-x');
    const body = JSON.parse(calls[0].init.body);
    expect(body.text.format).toMatchObject({ type: 'json_schema', strict: true });
    expect(body.input[0].content[1]).toMatchObject({ type: 'input_image', image_url: 'data:image/jpeg;base64,AAAA' });
  });

  it('maps 429 to a rate-limit error', async () => {
    mockFetch({ status: 429, body: { error: { message: 'Rate limit' } } });
    const err = await callProvider('openai', 'gpt-6-luna', 'k', input).catch((e) => e);
    expect(err).toBeInstanceOf(AiError);
    expect(err.kind).toBe('rate_limit');
  });
});
