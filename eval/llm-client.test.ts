import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

const ORIGINAL_ENV = { ...process.env };

async function importClient() {
  vi.resetModules();
  return import('./llm-client.js');
}

beforeEach(() => {
  process.env = { ...ORIGINAL_ENV };
  process.env.OPENROUTER_API_KEY = 'test-openrouter-key';
  process.env.OPENROUTER_HTTP_REFERER = 'https://example.test';
  process.env.OPENROUTER_TITLE = 'out-the-box-thinking eval';
  delete process.env.OPENROUTER_MODEL;
});

afterEach(() => {
  vi.restoreAllMocks();
  process.env = { ...ORIGINAL_ENV };
});

describe('OpenRouter LLM provider', () => {
  test('uses OpenRouter before direct DeepSeek when both API keys are present', async () => {
    process.env.DEEPSEEK_API_KEY = 'test-deepseek-key';

    const { getProviderInfo } = await importClient();

    expect(getProviderInfo()).toEqual({
      provider: 'openrouter',
      model: 'deepseek/deepseek-v4-flash',
    });
  });

  test('posts OpenAI-compatible chat requests to OpenRouter', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ choices: [{ message: { content: ' OK ' } }] }),
    });
    vi.stubGlobal('fetch', fetchMock);

    const { llmGenerate } = await importClient();
    const response = await llmGenerate('Say OK.', { maxTokens: 5, temperature: 0.2 });

    expect(response).toBe('OK');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith(
      'https://openrouter.ai/api/v1/chat/completions',
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({
          'Authorization': 'Bearer test-openrouter-key',
          'Content-Type': 'application/json',
          'HTTP-Referer': 'https://example.test',
          'X-OpenRouter-Title': 'out-the-box-thinking eval',
        }),
      }),
    );

    const body = JSON.parse(fetchMock.mock.calls[0][1].body as string);
    expect(body).toMatchObject({
      model: 'deepseek/deepseek-v4-flash',
      temperature: 0.2,
      max_tokens: 5,
      reasoning: { effort: 'none' },
      stream: false,
    });
    expect(body.messages).toEqual([{ role: 'user', content: 'Say OK.' }]);
  });

  test('uses enough output budget for OpenRouter health checks', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ choices: [{ message: { content: 'OK' } }] }),
    });
    vi.stubGlobal('fetch', fetchMock);

    const { checkLLM } = await importClient();
    const status = await checkLLM();

    expect(status).toEqual({ provider: 'openrouter', model: 'deepseek/deepseek-v4-flash', ok: true });
    const body = JSON.parse(fetchMock.mock.calls[0][1].body as string);
    expect(body.max_tokens).toBe(20);
  });

  test('retries transient empty OpenRouter responses', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({ ok: true, json: async () => ({ choices: [{ message: { content: '' } }] }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ choices: [{ message: { content: '' } }] }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ choices: [{ message: { content: '' } }] }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ choices: [{ message: { content: 'OK' } }] }) });
    vi.stubGlobal('fetch', fetchMock);

    const { llmGenerate } = await importClient();

    await expect(llmGenerate('Say OK.', { maxTokens: 20 })).resolves.toBe('OK');
    expect(fetchMock).toHaveBeenCalledTimes(4);
  });

  test('passes abort signals through to OpenRouter requests', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ choices: [{ message: { content: 'OK' } }] }),
    });
    vi.stubGlobal('fetch', fetchMock);
    const signal = new AbortController().signal;

    const { llmGenerate } = await importClient();
    await llmGenerate('Say OK.', { maxTokens: 20, signal });

    expect(fetchMock).toHaveBeenCalledWith(
      'https://openrouter.ai/api/v1/chat/completions',
      expect.objectContaining({ signal }),
    );
  });
});

describe('Ollama provider', () => {
  test('health check fails when the configured model is missing', async () => {
    process.env.OPENROUTER_API_KEY = '';
    process.env.DEEPSEEK_API_KEY = '';
    process.env.OLLAMA_MODEL = 'missing:model';
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ models: [{ name: 'other:model' }] }),
    });
    vi.stubGlobal('fetch', fetchMock);

    const { checkLLM } = await importClient();

    await expect(checkLLM()).resolves.toEqual({ ok: false, provider: 'ollama', model: 'missing:model' });
  });
});
