import { beforeEach, describe, expect, test, vi } from 'vitest';

const verdicts: string[] = [];

vi.mock('./llm-client.js', () => ({
  llmGenerate: vi.fn(async () => verdicts.shift() ?? 'TIE'),
  checkLLM: vi.fn(async () => ({ ok: true, provider: 'mock', model: 'mock' })),
  getProviderInfo: vi.fn(() => ({ provider: 'mock', model: 'mock' })),
}));

const pair = { key: 'p:0', problemText: 'problem', a: 'response A', b: 'response B' };

describe('judgePair position-swapped scoring', () => {
  beforeEach(() => {
    verdicts.length = 0;
  });

  test('A winning both orders scores 1', async () => {
    const { judgePair } = await import('./judge-pairs.js');
    // Order 1: A is FIRST. Order 2: A is SECOND.
    verdicts.push('FIRST', 'SECOND');
    const result = await judgePair(pair, 'usefulness');
    expect(result.scoreA).toBe(1);
  });

  test('B winning both orders scores 0', async () => {
    const { judgePair } = await import('./judge-pairs.js');
    verdicts.push('SECOND', 'FIRST');
    const result = await judgePair(pair, 'usefulness');
    expect(result.scoreA).toBe(0);
  });

  test('position-biased verdicts (always FIRST) score 0.5', async () => {
    const { judgePair } = await import('./judge-pairs.js');
    verdicts.push('FIRST', 'FIRST');
    const result = await judgePair(pair, 'novelty');
    expect(result.scoreA).toBe(0.5);
  });

  test('double tie scores 0.5', async () => {
    const { judgePair } = await import('./judge-pairs.js');
    verdicts.push('TIE', 'TIE');
    const result = await judgePair(pair, 'novelty');
    expect(result.scoreA).toBe(0.5);
  });

  test('one win plus one tie scores 0.75', async () => {
    const { judgePair } = await import('./judge-pairs.js');
    verdicts.push('FIRST', 'TIE');
    const result = await judgePair(pair, 'usefulness');
    expect(result.scoreA).toBe(0.75);
  });

  test('sanitizes generated output filenames', async () => {
    const { defaultJudgeOutputName } = await import('./judge-pairs.js');

    expect(defaultJudgeOutputName('C:\\tmp\\baseline.json', '..\\new:run.json', 'this-tool')).toBe('judged-baseline-vs-new-run.json');
  });
});
