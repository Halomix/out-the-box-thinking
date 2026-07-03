/**
 * Arm 3: Manual six-hats — feed provocations in sequence WITHOUT the contrast
 * engine, length gates, or pushback. This is the causal control: does the
 * contrast/pushback mechanism add value over structured prompting alone?
 *
 * The harness acts as the state machine but skips all the clever parts.
 */

import type { Arm, ArmResult } from './types.js';
import { getProviderInfo, llmChat } from '../llm-client.js';
import type { ChatMessage } from '../llm-client.js';
import { categorizeProblem, getHatOrder } from '../../src/hats/ordering.js';
import { getHatDefinition } from '../../src/hats/definitions.js';
import { selectProvocation } from '../../src/engine/provocation.js';

const HAT_PURPOSES: Record<string, string> = {
  white: 'Separate known facts from assumptions. Identify missing data.',
  red: 'Emotional reactions, hunches, discomfort. No justification allowed.',
  black: 'Risks, failure modes, unspoken fears, embarrassing scenarios.',
  yellow: 'Hidden opportunities, unexpected upsides, reframing problems as assets.',
  green: 'Wild alternatives, impossible ideas, constraint removal.',
  blue: 'Step back from content. Which perspective is being ignored? What is the real question?',
};

export const manualSixHatsArm: Arm = {
  name: 'manual-six-hats',
  async run(problem, runIndex, opts = {}): Promise<ArmResult> {
    const category = categorizeProblem(problem.text);
    const hatOrder = getHatOrder(category);

    const messages: ChatMessage[] = [{
      role: 'system',
      content: 'You are a thoughtful problem solver. You will be guided through six different perspectives on a problem. Respond to each perspective honestly and substantively.',
    }];

    messages.push({
      role: 'user',
      content: `Here is the problem we will explore: ${problem.text}\n\nWe will now look at it from six different perspectives in sequence.`,
    });

    const hatResponses: { hat: string; text: string }[] = [];
    const usedProvocations: Record<string, string[]> = {};

    for (let i = 0; i < hatOrder.length; i++) {
      const hat = hatOrder[i];
      const def = getHatDefinition(hat);
      const isFirstPosition = i === 0 && hat === 'blue';
      const used = usedProvocations[hat] ?? [];
      const provocation = selectProvocation(hat, used, isFirstPosition);
      if (!usedProvocations[hat]) usedProvocations[hat] = [];
      usedProvocations[hat].push(provocation);

      const hatLabel = hat.charAt(0).toUpperCase() + hat.slice(1);
      const prompt = `=== ${hatLabel} Hat: ${def.name} ===\nPurpose: ${HAT_PURPOSES[hat]}\n\nPrompt: ${provocation}\n\nRespond from this perspective:`;

      const lastAssistant = hatResponses.length > 0 ? hatResponses[hatResponses.length - 1].text : '';
      if (hatResponses.length > 0) {
        messages.push({ role: 'assistant', content: lastAssistant });
      }
      messages.push({ role: 'user', content: prompt });

      const response = await llmChat(messages, { temperature: 0.8, maxTokens: 800, signal: opts.signal });
      hatResponses.push({ hat, text: response });
    }

    // Ask for synthesis (but without tension analysis — just "synthesize")
    messages.push({ role: 'assistant', content: hatResponses[hatResponses.length - 1].text });
    messages.push({
      role: 'user',
      content: 'Now synthesize everything you have explored across all six perspectives into a coherent response to the original problem. What is the best path forward?',
    });
    const synthesis = await llmChat(messages, { temperature: 0.8, maxTokens: 1000, signal: opts.signal });
    const provider = getProviderInfo();

    return {
      armName: 'manual-six-hats',
      problemId: problem.id,
      runIndex,
      problemText: problem.text,
      hatResponses,
      synthesis,
      failureAnalysis: null,
      metadata: { category, hatOrder, provider: provider.provider, model: provider.model, llmCalls: hatOrder.length + 1, pushbackCount: 0 },
    };
  },
};
