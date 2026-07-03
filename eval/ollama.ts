/**
 * Minimal Ollama client for the eval harness.
 * Uses /api/generate for broad model compatibility.
 */

const OLLAMA_URL = process.env.OLLAMA_URL ?? 'http://localhost:11434';
const DEFAULT_MODEL = process.env.OLLAMA_MODEL ?? 'phi3:mini';

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

function messagesToPrompt(messages: ChatMessage[]): string {
  return messages.map(m => {
    if (m.role === 'system') return `[System: ${m.content}]`;
    if (m.role === 'user') return `Human: ${m.content}`;
    return `Assistant: ${m.content}`;
  }).join('\n\n') + '\n\nAssistant:';
}

export async function ollamaChat(
  messages: ChatMessage[],
  opts: { model?: string; temperature?: number; maxTokens?: number } = {},
): Promise<string> {
  const model = opts.model ?? DEFAULT_MODEL;
  const prompt = messagesToPrompt(messages);
  const body = {
    model,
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
  });

  if (!resp.ok) {
    throw new Error(`Ollama API error ${resp.status}: ${await resp.text()}`);
  }

  const data = (await resp.json()) as { response?: string; error?: string };
  if (data.error) throw new Error(`Ollama error: ${data.error}`);
  return data.response?.trim() ?? '';
}

export async function ollamaGenerate(
  prompt: string,
  opts: { model?: string; temperature?: number; maxTokens?: number; system?: string } = {},
): Promise<string> {
  const messages: ChatMessage[] = [];
  if (opts.system) messages.push({ role: 'system', content: opts.system });
  messages.push({ role: 'user', content: prompt });
  return ollamaChat(messages, opts);
}

export async function checkOllama(): Promise<{ ok: boolean; models: string[] }> {
  try {
    const resp = await fetch(`${OLLAMA_URL}/api/tags`);
    if (!resp.ok) return { ok: false, models: [] };
    const data = (await resp.json()) as { models: { name: string }[] };
    return { ok: true, models: data.models.map(m => m.name) };
  } catch {
    return { ok: false, models: [] };
  }
}

export function getDefaultModel(): string {
  return DEFAULT_MODEL;
}
