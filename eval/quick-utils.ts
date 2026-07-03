import type { Problem, ProblemCategory } from './problems.js';
import type { Scores } from './scorers.js';

export interface QuickRecord {
  arm: string;
  problemId: string;
  problemCategory: ProblemCategory;
  split: 'train' | 'heldout';
  runIndex: number;
  scores: Scores;
  durationMs: number;
  hatResponseLengths: number[];
  synthesisLength: number;
  // Full transcripts, kept so pairwise judging can run offline after the fact.
  synthesis?: string | null;
  hatResponses?: { hat: string; text: string }[];
  // Workflow cost metrics.
  llmCalls?: number;
  pushbackCount?: number;
}

export interface PairedMetricSummary {
  metric: keyof Scores;
  n: number;
  meanDiff: number;
  ci: [number, number];
  diffs: number[];
}

const CATEGORY_ORDER: ProblemCategory[] = ['risk', 'creative', 'analytical', 'interpersonal', 'default'];
export type QuickSplit = 'train' | 'heldout' | 'both';

export function selectQuickProblems(problems: Problem[], splitMode: QuickSplit = 'both'): Problem[] {
  const selected: Problem[] = [];
  const splits = splitMode === 'both' ? ['train', 'heldout'] as const : [splitMode] as const;

  for (const category of CATEGORY_ORDER) {
    for (const split of splits) {
      const problem = problems.find(p => p.category === category && p.split === split);
      if (problem) selected.push(problem);
    }
  }

  return selected;
}

export function pairedDiffs(records: QuickRecord[], metric: keyof Scores): number[] {
  const manual = new Map<string, number>();
  const tool = new Map<string, number>();

  for (const record of records) {
    const value = record.scores[metric];
    if (typeof value !== 'number') continue;
    const key = `${record.problemId}:${record.runIndex}`;
    if (record.arm === 'manual-six-hats') manual.set(key, value);
    if (record.arm === 'this-tool') tool.set(key, value);
  }

  const diffs: number[] = [];
  for (const [key, toolValue] of tool) {
    const manualValue = manual.get(key);
    if (typeof manualValue === 'number') diffs.push(toolValue - manualValue);
  }
  return diffs;
}

export function mean(values: number[]): number {
  if (values.length === 0) return 0;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

export function bootstrapMeanCI(values: number[], iterations = 2000): [number, number] {
  if (values.length === 0) return [0, 0];
  if (values.length === 1) return [values[0], values[0]];

  let seed = 123456789;
  const samples: number[] = [];
  for (let i = 0; i < iterations; i++) {
    let sum = 0;
    for (let j = 0; j < values.length; j++) {
      seed = (1664525 * seed + 1013904223) >>> 0;
      const index = seed % values.length;
      sum += values[index];
    }
    samples.push(sum / values.length);
  }

  samples.sort((a, b) => a - b);
  return [
    samples[Math.floor(iterations * 0.025)],
    samples[Math.floor(iterations * 0.975)],
  ];
}

export function summarizePaired(records: QuickRecord[]): PairedMetricSummary[] {
  const metrics: (keyof Scores)[] = [
    'datDistanceToProblem',
    'withinSessionDiversity',
    'usefulnessScore',
    'noveltyScore',
  ];

  return metrics.map(metric => {
    const diffs = pairedDiffs(records, metric);
    return {
      metric,
      n: diffs.length,
      meanDiff: mean(diffs),
      ci: bootstrapMeanCI(diffs),
      diffs,
    };
  });
}
