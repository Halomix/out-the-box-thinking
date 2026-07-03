import { beforeEach, describe, expect, test, vi } from 'vitest';
import type { ArmResult } from './arms/types.js';

let judgeResponse = 'USEFULNESS: 7\nNOVELTY: 8';

vi.mock('./llm-client.js', () => ({
  llmGenerate: vi.fn(async () => judgeResponse),
}));

function resultWithOneResponse(): ArmResult {
  return {
    armName: 'bare-model',
    problemId: 'p1',
    runIndex: 0,
    problemText: 'solve the problem',
    hatResponses: [{ hat: 'none', text: 'answer text' }],
    synthesis: 'answer text',
    failureAnalysis: null,
    metadata: {},
  };
}

describe('eval scorers', () => {
  beforeEach(() => {
    judgeResponse = 'USEFULNESS: 7\nNOVELTY: 8';
  });

  test('uses null rather than zero when diversity is not meaningful', async () => {
    const { scoreResult } = await import('./scorers.js');
    const scores = await scoreResult(resultWithOneResponse());

    expect(scores.withinSessionDiversity).toBeNull();
  });

  test('rejects out-of-range judge scores', async () => {
    judgeResponse = 'USEFULNESS: 12\nNOVELTY: 0';
    const { scoreResult } = await import('./scorers.js');
    const scores = await scoreResult(resultWithOneResponse());

    expect(scores.usefulnessScore).toBeNull();
    expect(scores.noveltyScore).toBeNull();
  });
});
