/**
 * LLM client for the eval harness.
 * Uses OpenRouter or DeepSeek's OpenAI-compatible API.
 * Falls back to Ollama if no API key is set.
 */

import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));

function loadEnvFile(): void {
  const envPath = join(__dirname, '..', '.env.local');
  if (!existsSync(envPath)) return;
  const content = readFileSync(envPath, 'utf-8');
  for (const line of content.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx === -1) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    const value = stripEnvValue(trimmed.slice(eqIdx + 1).trim());
    if (!(key in process.env)) process.env[key] = value;
  }
}

function stripEnvValue(raw: string): string {
  let value = raw;
  if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
    value = value.slice(1, -1);
  } else {
    const commentIndex = value.indexOf(' #');
    if (commentIndex !== -1) value = value.slice(0, commentIndex).trim();
  }
  return value.replace(/^\uFEFF/, '');
}

loadEnvFile();

const OPENROUTER_API_KEY = process.env.OPENROUTER_API_KEY;
const OPENROUTER_BASE_URL = process.env.OPENROUTER_BASE_URL ?? 'https://openrouter.ai/api/v1';
const OPENROUTER_MODEL = process.env.OPENROUTER_MODEL ?? 'deepseek/deepseek-v4-flash';
const OPENROUTER_HTTP_REFERER = process.env.OPENROUTER_HTTP_REFERER;
const OPENROUTER_TITLE = process.env.OPENROUTER_TITLE;
const OPENROUTER_REASONING_EFFORT = process.env.OPENROUTER_REASONING_EFFORT ?? 'none';

const DEEPSEEK_API_KEY = process.env.DEEPSEEK_API_KEY;
const DEEPSEEK_BASE_URL = process.env.DEEPSEEK_BASE_URL ?? 'https://api.deepseek.com';
const DEEPSEEK_MODEL = process.env.DEEPSEEK_MODEL ?? 'deepseek-chat';

const OLLAMA_URL = process.env.OLLAMA_URL ?? 'http://localhost:11434';
const OLLAMA_MODEL = process.env.OLLAMA_MODEL ?? 'phi3:mini';

const USE_OPENROUTER = !!OPENROUTER_API_KEY;
const USE_DEEPSEEK = !USE_OPENROUTER && !!DEEPSEEK_API_KEY;
const OPENROUTER_MAX_ATTEMPTS = 4;

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface LlmOptions {
  temperature?: number;
  maxTokens?: number;
  system?: string;
  signal?: AbortSignal;
}

export async function llmChat(
  messages: ChatMessage[],
  opts: LlmOptions = {},
): Promise<string> {
  if (USE_OPENROUTER) return openRouterChat(messages, opts);
  if (USE_DEEPSEEK) return deepseekChat(messages, opts);
  return ollamaChatFallback(messages, opts);
}

async function openRouterChat(
  messages: ChatMessage[],
  opts: LlmOptions,
): Promise<string> {
  const body = {
    model: OPENROUTER_MODEL,
    messages,
    temperature: opts.temperature ?? 0.8,
    max_tokens: opts.maxTokens ?? 1000,
    reasoning: { effort: OPENROUTER_REASONING_EFFORT },
    stream: false,
  };

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'Authorization': `Bearer ${OPENROUTER_API_KEY}`,
  };
  if (OPENROUTER_HTTP_REFERER) headers['HTTP-Referer'] = OPENROUTER_HTTP_REFERER;
  if (OPENROUTER_TITLE) headers['X-OpenRouter-Title'] = OPENROUTER_TITLE;

  let lastError: Error | null = null;
  for (let attempt = 0; attempt < OPENROUTER_MAX_ATTEMPTS; attempt++) {
    try {
      const resp = await fetch(`${OPENROUTER_BASE_URL}/chat/completions`, {
        method: 'POST',
        headers,
        body: JSON.stringify(body),
        signal: opts.signal,
      });

      if (!resp.ok) {
        const text = await resp.text();
        throw new Error(`OpenRouter API error ${resp.status}: ${text}`);
      }

      const data = (await resp.json()) as {
        choices?: { message?: { content: string } }[];
        error?: { message: string };
      };

      if (data.error) throw new Error(`OpenRouter error: ${data.error.message}`);
      const content = data.choices?.[0]?.message?.content?.trim() ?? '';
      if (content.length > 0) return content;
      lastError = new Error('Empty response from OpenRouter');
    } catch (err) {
      lastError = err instanceof Error ? err : new Error(String(err));
      if (opts.signal?.aborted) throw lastError;
      await sleep(backoffMs(attempt));
    }
  }
  throw lastError ?? new Error('OpenRouter failed after retries');
}

async function deepseekChat(
  messages: ChatMessage[],
  opts: LlmOptions,
): Promise<string> {
  const body = {
    model: DEEPSEEK_MODEL,
    messages,
    temperature: opts.temperature ?? 0.8,
    max_tokens: opts.maxTokens ?? 1000,
    stream: false,
  };

  let lastError: Error | null = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const resp = await fetch(`${DEEPSEEK_BASE_URL}/v1/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${DEEPSEEK_API_KEY}`,
        },
        body: JSON.stringify(body),
        signal: opts.signal,
      });

      if (!resp.ok) {
        const text = await resp.text();
        throw new Error(`DeepSeek API error ${resp.status}: ${text}`);
      }

      const data = (await resp.json()) as {
        choices?: { message?: { content: string } }[];
        error?: { message: string };
      };

      if (data.error) throw new Error(`DeepSeek error: ${data.error.message}`);
      const content = data.choices?.[0]?.message?.content?.trim() ?? '';
      if (content.length > 0) return content;
      // Empty content — retry once
      lastError = new Error('Empty response from DeepSeek');
    } catch (err) {
      lastError = err instanceof Error ? err : new Error(String(err));
      if (opts.signal?.aborted) throw lastError;
      await sleep(backoffMs(attempt));
    }
  }
  throw lastError ?? new Error('DeepSeek failed after retries');
}

async function ollamaChatFallback(
  messages: ChatMessage[],
  opts: LlmOptions,
): Promise<string> {
  const prompt = messages.map(m => {
    if (m.role === 'system') return `[System: ${m.content}]`;
    if (m.role === 'user') return `Human: ${m.content}`;
    return `Assistant: ${m.content}`;
  }).join('\n\n') + '\n\nAssistant:';

  const body = {
    model: OLLAMA_MODEL,
    prompt,
    stream: false,
    options: {
      temperature: opts.temperature ?? 0.8,
      num_predict: opts.maxTokens ?? 1000,
    },
  };

  const resp = await fetch(`${OLLAMA_URL}/api/generate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: opts.signal,
  });

  if (!resp.ok) throw new Error(`Ollama API error ${resp.status}: ${await resp.text()}`);
  const data = (await resp.json()) as { response?: string; error?: string };
  if (data.error) throw new Error(`Ollama error: ${data.error}`);
  return data.response?.trim() ?? '';
}

export async function llmGenerate(
  prompt: string,
  opts: LlmOptions = {},
): Promise<string> {
  const messages: ChatMessage[] = [];
  if (opts.system) messages.push({ role: 'system', content: opts.system });
  messages.push({ role: 'user', content: prompt });
  return llmChat(messages, opts);
}

export async function checkLLM(): Promise<{ ok: boolean; provider: string; model: string }> {
  if (USE_OPENROUTER) {
    try {
      await llmGenerate('Say OK.', { maxTokens: 20 });
      return { ok: true, provider: 'openrouter', model: OPENROUTER_MODEL };
    } catch {
      return { ok: false, provider: 'openrouter', model: OPENROUTER_MODEL };
    }
  }
  if (USE_DEEPSEEK) {
    try {
      const resp = await llmGenerate('Say OK.', { maxTokens: 5 });
      return { ok: true, provider: 'deepseek', model: DEEPSEEK_MODEL };
    } catch (err) {
      return { ok: false, provider: 'deepseek', model: DEEPSEEK_MODEL };
    }
  }
  try {
    const resp = await fetch(`${OLLAMA_URL}/api/tags`);
    if (!resp.ok) return { ok: false, provider: 'ollama', model: OLLAMA_MODEL };
    const data = (await resp.json()) as { models?: { name?: string; model?: string }[] };
    const models = data.models ?? [];
    const hasModel = models.some(model => model.name === OLLAMA_MODEL || model.model === OLLAMA_MODEL);
    return { ok: hasModel, provider: 'ollama', model: OLLAMA_MODEL };
  } catch {
    return { ok: false, provider: 'ollama', model: OLLAMA_MODEL };
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function backoffMs(attempt: number): number {
  return Math.min(1000, 100 * 2 ** attempt) + Math.floor(Math.random() * 50);
}

export function getProviderInfo(): { provider: string; model: string } {
  if (USE_OPENROUTER) return { provider: 'openrouter', model: OPENROUTER_MODEL };
  return USE_DEEPSEEK
    ? { provider: 'deepseek', model: DEEPSEEK_MODEL }
    : { provider: 'ollama', model: OLLAMA_MODEL };
}
