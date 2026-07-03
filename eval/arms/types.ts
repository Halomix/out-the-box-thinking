/**
 * Common types and interfaces for eval arms.
 */

export type ArmName = 'bare-model' | 'sequential-thinking' | 'this-tool' | 'manual-six-hats';

export interface HatResponse {
  hat: string;
  text: string;
}

export interface ArmResult {
  armName: ArmName;
  problemId: string;
  runIndex: number;
  problemText: string;
  hatResponses: HatResponse[];
  synthesis: string | null;
  failureAnalysis: string | null;
  metadata: Record<string, unknown>;
}

export interface Arm {
  name: ArmName;
  run(problem: { id: string; text: string; category: string }, runIndex: number, opts?: { signal?: AbortSignal }): Promise<ArmResult>;
}
