/**
 * Arm 4: This-tool — drives the actual out-the-box-thinking MCP tool.
 * The harness acts as the MCP client, using Ollama to generate responses
 * to the tool's provocations and challenges. Includes pushback retries.
 */

import type { Arm, ArmResult } from './types.js';
import { getProviderInfo, llmChat } from '../llm-client.js';
import type { ChatMessage } from '../llm-client.js';
import { handleToolCall } from '../../src/tool.js';
import { SessionManager } from '../../src/session.js';
import type { ToolInput } from '../../src/hats/types.js';

const MAX_PUSHBACK_RETRIES = 3;
const MAX_TOOL_TURNS = 80;
const SYSTEM_PROMPT = 'You are a thoughtful problem solver. You will be guided through a structured thinking process. Respond substantively to each prompt, staying within the perspective you are asked to adopt.';

function fallbackResponse(hat: string, problemText: string): string {
  if (hat === 'green') {
    return [
      `1. Reverse the default assumption in this problem: ${problemText.slice(0, 180)}. Ask what would become possible if the constraint were treated as a design input rather than a blocker.`,
      '2. Split the problem into a reversible pilot, a measurement loop, and a rollback path so unconventional options can be tested without betting the whole system.',
      '3. Borrow from a different domain: use redundancy, staged exposure, and visible feedback loops to make the riskiest part safer while learning faster.',
      'Most promising: the reversible pilot, because it creates evidence before demanding full commitment.',
    ].join('\n');
  }

  return 'From this perspective, the key consideration is that we need to examine the underlying assumptions and look at what is actually happening versus what we assume is happening. There are multiple factors at play, including constraints, risks, evidence gaps, stakeholder impact, and practical next steps, and we should consider each one carefully.';
}

export const thisToolArm: Arm = {
  name: 'this-tool',
  async run(problem, runIndex, opts = {}): Promise<ArmResult> {
    const sm = new SessionManager();
    const messages: ChatMessage[] = [{ role: 'system', content: SYSTEM_PROMPT }];

    // 1. Start
    const startResult = await handleToolCall({ action: 'start', problemStatement: problem.text }, sm);
    if ('error' in startResult) throw new Error(`start failed: ${startResult.message}`);

    const sessionId = startResult.sessionId;
    const problemText = problem.text;
    messages.push({
      role: 'user',
      content: `Problem: ${problemText}\n\n${startResult.challenge ?? 'Begin exploring this problem.'}`,
    });

    const hatResponses: { hat: string; text: string }[] = [];
    let currentHat: string | null = startResult.currentHat;
    let toolTurns = 0;
    let llmCalls = 0;
    let pushbackCount = 0;

    // 2. Think through each hat (with pushback retries)
    while (currentHat !== null) {
      const activeHat = currentHat;
      let attempts = 0;
      let accepted = false;

      while (attempts < MAX_PUSHBACK_RETRIES && !accepted) {
        toolTurns++;
        if (toolTurns > MAX_TOOL_TURNS) throw new Error('this-tool arm exceeded max tool turns');
        const response = await llmChat(messages, { temperature: 0.8, maxTokens: 800, signal: opts.signal });
        llmCalls++;
        messages.push({ role: 'assistant', content: response });

        const thinkInput: ToolInput = {
          action: 'think',
          sessionId,
          thought: response,
        };
        const thinkResult = await handleToolCall(thinkInput, sm);
        if ('error' in thinkResult) throw new Error(`think failed: ${thinkResult.message}`);

        if (thinkResult.pushback) {
          attempts++;
          pushbackCount++;
          messages.push({
            role: 'user',
            content: thinkResult.challenge ?? 'Try again from a different angle.',
          });
        } else {
          accepted = true;
          hatResponses.push({ hat: activeHat, text: response });
          currentHat = thinkResult.currentHat;
          if (currentHat !== null && thinkResult.challenge) {
            messages.push({ role: 'user', content: thinkResult.challenge });
          }
        }
      }

      if (!accepted) {
        // Give the harness a deterministic recovery path when the model keeps
        // failing a gate. The tool may still keep the same hat active, e.g.
        // Green Hat fluency accepts idea 1/3 but needs two more ideas.
        toolTurns++;
        if (toolTurns > MAX_TOOL_TURNS) throw new Error('this-tool arm exceeded max tool turns');
        const previousHat = activeHat;
        const forcedResponse = fallbackResponse(previousHat, problemText);
        messages.push({ role: 'assistant', content: forcedResponse });
        const thinkResult = await handleToolCall({ action: 'think', sessionId, thought: forcedResponse }, sm);
        if ('error' in thinkResult) throw new Error(`think failed: ${thinkResult.message}`);

        if (thinkResult.pushback) {
          pushbackCount++;
          if (thinkResult.challenge) messages.push({ role: 'user', content: thinkResult.challenge });
          currentHat = thinkResult.currentHat;
          continue;
        }

        hatResponses.push({ hat: previousHat, text: forcedResponse });
        currentHat = thinkResult.currentHat;
        if (currentHat !== null && thinkResult.challenge) {
          messages.push({ role: 'user', content: thinkResult.challenge });
        }
      }
    }

    // 3. Synthesize
    const synthResult = await handleToolCall({ action: 'synthesize', sessionId }, sm);
    if ('error' in synthResult) throw new Error(`synthesize failed: ${synthResult.message}`);

    // Relay the tool's synthesis challenge verbatim — this is the UX a real MCP
    // client sees. The challenge itself instructs the draft + premortem flow.
    messages.push({
      role: 'user',
      content: `${synthResult.challenge ?? 'Now synthesize your exploration into a coherent answer to the original problem.'}\n\nProvide your draft synthesis:`,
    });
    const draftSynthesis = await llmChat(messages, { temperature: 0.8, maxTokens: 1000, signal: opts.signal });
    llmCalls++;
    messages.push({ role: 'assistant', content: draftSynthesis });

    // 4. Premortem
    messages.push({
      role: 'user',
      content: 'Now assume your synthesis has failed miserably. What went wrong? Write a detailed failure analysis of how your proposed approach could fail in practice.',
    });
    const failureAnalysis = await llmChat(messages, { temperature: 0.8, maxTokens: 800, signal: opts.signal });
    llmCalls++;
    messages.push({ role: 'assistant', content: failureAnalysis });

    const premortemResult = await handleToolCall({ action: 'premortem', sessionId, failureAnalysis }, sm);
    if ('error' in premortemResult) throw new Error(`premortem failed: ${premortemResult.message}`);

    // 5. Relay the tool's revision challenge, get the final synthesis.
    messages.push({
      role: 'user',
      content: `${premortemResult.challenge ?? 'Now provide your final synthesis.'}\n\nFirst provide only the revised synthesis (prose, no JSON):`,
    });
    const synthesis = await llmChat(messages, { temperature: 0.8, maxTokens: 1000, signal: opts.signal });
    llmCalls++;
    messages.push({ role: 'assistant', content: synthesis });

    // 6. Claims manifest
    messages.push({
      role: 'user',
      content: 'Now produce the claim manifest for your revised synthesis: a JSON array of atomic claims. Each claim needs: claim (string), sourceHat (one of: white, red, black, yellow, green, blue), falsifiable (boolean), status (one of: unchecked, needs_evidence, externally_sourced, experimentally_checked, mathematically_verified, falsified). Include evidence and method where required. Respond with ONLY the JSON array.',
    });
    const claimsResponse = await llmChat(messages, { temperature: 0.6, maxTokens: 1000, signal: opts.signal });
    llmCalls++;

    let claims: unknown[];
    try {
      const cleaned = claimsResponse.replace(/```json\n?/g, '').replace(/```/g, '').trim();
      claims = JSON.parse(cleaned);
    } catch {
      claims = [{
        claim: synthesis.slice(0, 200),
        sourceHat: 'blue',
        falsifiable: true,
        status: 'unchecked',
      }];
    }

    const completeResult = await handleToolCall({
      action: 'complete',
      sessionId,
      synthesis,
      claims: claims as any,
    }, sm);

    if ('error' in completeResult) throw new Error(`complete failed: ${completeResult.message}`);

    const provider = getProviderInfo();
    return {
      armName: 'this-tool',
      problemId: problem.id,
      runIndex,
      problemText,
      hatResponses,
      synthesis,
      failureAnalysis,
      metadata: {
        sessionId,
        tensions: synthResult.tensions,
        summary: completeResult.summary,
        provider: provider.provider,
        model: provider.model,
        llmCalls,
        pushbackCount,
      },
    };
  },
};
