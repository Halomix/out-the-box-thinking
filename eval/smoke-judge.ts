import { llmGenerate } from './llm-client.js';

async function main() {
  const prompt = `You are evaluating a problem-solving response. Rate it on two dimensions, 1-10.

Problem: Our payment system has a single point of failure.

Response: We should implement redundancy and failover systems.

Rate on:
1. USEFULNESS: How practical and actionable? (1=useless, 10=highly actionable)
2. NOVELTY: How original and non-obvious? (1=generic, 10=highly original)

Respond in EXACTLY this format:
USEFULNESS: <number>
NOVELTY: <number>`;

  const r = await llmGenerate(prompt, { temperature: 0.3, maxTokens: 100, system: 'You are an objective evaluator. Respond only in the specified format.' });
  console.log('Raw response:', JSON.stringify(r));
  const u = r.match(/USEFULNESS:\s*(\d+(?:\.\d+)?)/i);
  const n = r.match(/NOVELTY:\s*(\d+(?:\.\d+)?)/i);
  console.log('Usefulness match:', u?.[1]);
  console.log('Novelty match:', n?.[1]);
}

main().catch(console.error);
