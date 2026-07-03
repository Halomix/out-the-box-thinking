import { describe, expect, test } from 'vitest';
import { PROBLEMS } from './problems.js';
import type { QuickRecord } from './quick-utils.js';
import { pairedDiffs, selectQuickProblems, summarizePaired } from './quick-utils.js';

function record(arm: string, problemId: string, runIndex: number, usefulnessScore: number): QuickRecord {
  return {
    arm,
    problemId,
    problemCategory: 'risk',
    split: 'train',
    runIndex,
    durationMs: 1,
    hatResponseLengths: [],
    synthesisLength: 0,
    scores: {
      datDistanceToProblem: 0,
      withinSessionDiversity: 0,
      usefulnessScore,
      noveltyScore: 0,
      responseCount: 1,
      totalResponseLength: 10,
    },
  };
}

describe('quick eval utilities', () => {
  test('selects one train and one heldout problem per category', () => {
    const selected = selectQuickProblems(PROBLEMS);

    expect(selected.map(p => p.id)).toEqual([
      'risk-t1', 'risk-h1',
      'cre-t1', 'cre-h1',
      'ana-t1', 'ana-h1',
      'int-t1', 'int-h1',
      'def-t1', 'def-h1',
    ]);
  });

  test('can select heldout-only quick problems', () => {
    const selected = selectQuickProblems(PROBLEMS, 'heldout');

    expect(selected.map(p => p.id)).toEqual([
      'risk-h1',
      'cre-h1',
      'ana-h1',
      'int-h1',
      'def-h1',
    ]);
  });

  test('computes paired this-tool minus manual-six-hats differences', () => {
    const diffs = pairedDiffs([
      record('manual-six-hats', 'risk-t1', 0, 7),
      record('this-tool', 'risk-t1', 0, 9),
      record('manual-six-hats', 'risk-t1', 1, 5),
      record('this-tool', 'risk-t1', 1, 4),
      record('this-tool', 'risk-t1', 2, 10),
    ], 'usefulnessScore');

    expect(diffs).toEqual([2, -1]);
  });

  test('summarizes paired metrics with bootstrap confidence intervals', () => {
    const summary = summarizePaired([
      record('manual-six-hats', 'risk-t1', 0, 7),
      record('this-tool', 'risk-t1', 0, 9),
      record('manual-six-hats', 'risk-t1', 1, 5),
      record('this-tool', 'risk-t1', 1, 4),
    ]);

    const usefulness = summary.find(s => s.metric === 'usefulnessScore');
    expect(usefulness?.n).toBe(2);
    expect(usefulness?.meanDiff).toBe(0.5);
    expect(usefulness?.ci[0]).toBeLessThanOrEqual(0.5);
    expect(usefulness?.ci[1]).toBeGreaterThanOrEqual(0.5);
  });
});
