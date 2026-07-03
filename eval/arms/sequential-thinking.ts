/**
 * Arm 2: Sequential-thinking — structured chain-of-thought reasoning.
 * Simulates the sequential-thinking MCP pattern: break the problem into steps,
 * reason through each, then synthesize.
 */

import type { Arm, ArmResult } from './types.js';
import { getProviderInfo, llmChat } from '../llm-client.js';
import type { ChatMessage } from '../llm-client.js';

const SYSTEM_PROMPT = 'You are a helpful assistant. You think through problems step by step, considering multiple angles before reaching a conclusion.';

export const sequentialThinkingArm: Arm = {
  name: 'sequential-thinking',
  async run(problem, runIndex, opts = {}): Promise<ArmResult> {
    const steps = [
      'First, identify the key components and constraints of this problem.',
      'Now, consider the root causes and underlying dynamics.',
      'Next, explore possible approaches and their trade-offs.',
      'Then, consider what could go wrong with the most obvious approach.',
      'Finally, synthesize your analysis into a concrete recommendation.',
    ];

    const messages: ChatMessage[] = [{ role: 'system', content: SYSTEM_PROMPT }];
    let lastResponse = '';

    for (const step of steps) {
      if (messages.length === 1) {
        messages.push({ role: 'user', content: `Problem: ${problem.text}\n\n${step}` });
      } else {
        messages.push({ role: 'assistant', content: lastResponse });
        messages.push({ role: 'user', content: step });
      }
      lastResponse = await llmChat(messages, { temperature: 0.8, maxTokens: 1000, signal: opts.signal });
    }
    const provider = getProviderInfo();

    return {
      armName: 'sequential-thinking',
      problemId: problem.id,
      runIndex,
      problemText: problem.text,
      hatResponses: [{ hat: 'sequential', text: lastResponse }],
      synthesis: lastResponse,
      failureAnalysis: null,
      metadata: { steps: steps.length, provider: provider.provider, model: provider.model },
    };
  },
};
