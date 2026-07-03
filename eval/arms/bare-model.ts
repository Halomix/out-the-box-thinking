/**
 * Arm 1: Bare model — no tool, just ask the LLM to think about the problem.
 * This is the baseline. One response, no structure.
 */

import type { Arm, ArmResult } from './types.js';
import { getProviderInfo, llmGenerate } from '../llm-client.js';

const SYSTEM_PROMPT = 'You are a helpful assistant. Think carefully about the problem and provide your best analysis and suggestions.';

export const bareModelArm: Arm = {
  name: 'bare-model',
  async run(problem, runIndex, opts = {}): Promise<ArmResult> {
    const prompt = `Think about this problem and provide your analysis and suggestions:\n\n${problem.text}`;
    const response = await llmGenerate(prompt, { system: SYSTEM_PROMPT, temperature: 0.8, maxTokens: 1500, signal: opts.signal });
    const provider = getProviderInfo();

    return {
      armName: 'bare-model',
      problemId: problem.id,
      runIndex,
      problemText: problem.text,
      hatResponses: [{ hat: 'none', text: response }],
      synthesis: response,
      failureAnalysis: null,
      metadata: { prompt, provider: provider.provider, model: provider.model },
    };
  },
};
