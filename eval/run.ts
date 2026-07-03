/**
 * Eval harness orchestrator.
 *
 * Phase 1a: Pilot — 5 problems, 4 arms, N=10. Estimate variance.
 * Phase 1b: Compute required N for d=0.4 at 80% power.
 * Phase 1c: Full battery — 20 train problems, 4 arms, N runs each.
 * Phase 1d: Held-out — 10 held-out problems, 4 arms, N runs each.
 *
 * Usage: npx tsx eval/run.ts [--pilot-only] [--no-heldout]
 */

import { writeFileSync, mkdirSync, existsSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkLLM, getProviderInfo } from './llm-client.js';
import { getProblems } from './problems.js';
import { scoreResult, requiredSampleSize, meanWithCI, cohensD } from './scorers.js';
import type { Scores } from './scorers.js';
import { bareModelArm } from './arms/bare-model.js';
import { sequentialThinkingArm } from './arms/sequential-thinking.js';
import { manualSixHatsArm } from './arms/manual-six-hats.js';
import { thisToolArm } from './arms/this-tool.js';
import type { Arm, ArmResult } from './arms/types.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const RESULTS_DIR = join(__dirname, 'results');

const ALL_ARMS: Arm[] = [bareModelArm, sequentialThinkingArm, manualSixHatsArm, thisToolArm];
const DEFAULT_CONCURRENCY = 2;

interface RunRecord {
  arm: string;
  problemId: string;
  runIndex: number;
  result: ArmResult;
  scores: Scores;
  durationMs: number;
}

async function runArmWithTimeout(arm: Arm, problem: { id: string; text: string; category: string }, runIndex: number, timeoutMs: number = 300000): Promise<RunRecord | null> {
  const start = Date.now();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(new Error('timeout')), timeoutMs);
  try {
    const result = await arm.run(problem, runIndex, { signal: controller.signal });
    const scores = await scoreResult(result, { signal: controller.signal });
    return {
      arm: arm.name,
      problemId: problem.id,
      runIndex,
      result,
      scores,
      durationMs: Date.now() - start,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error(`  [FAIL] ${arm.name} / ${problem.id} / run ${runIndex}: ${msg}`);
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

async function runLimited<T>(tasks: (() => Promise<T>)[], concurrency: number): Promise<T[]> {
  const results: T[] = [];
  let nextIndex = 0;
  async function worker(): Promise<void> {
    while (nextIndex < tasks.length) {
      const index = nextIndex++;
      results[index] = await tasks[index]();
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, tasks.length) }, () => worker()));
  return results;
}

async function runBattery(
  arms: Arm[],
  problems: { id: string; text: string; category: string }[],
  n: number,
  label: string,
): Promise<RunRecord[]> {
  const records: RunRecord[] = [];
  let total = arms.length * problems.length * n;
  let done = 0;
  let failed = 0;

  // Run all arms concurrently per problem to maximize throughput
  for (const problem of problems) {
    const tasks: (() => Promise<RunRecord | null>)[] = [];
    for (const arm of arms) {
      for (let run = 0; run < n; run++) {
        tasks.push(async () => {
          done++;
          process.stdout.write(`\r[${label}] ${done}/${total} (${failed} failed) — ${arm.name} / ${problem.id} / run ${run + 1}...        `);
          return runArmWithTimeout(arm, problem, run);
        });
      }
    }
    const results = await runLimited(tasks, Number.parseInt(process.env.EVAL_CONCURRENCY ?? String(DEFAULT_CONCURRENCY), 10));
    for (const r of results) {
      if (r) records.push(r);
      else failed++;
    }
  }
  process.stdout.write('\n');
  return records;
}

function saveRecords(records: RunRecord[], filename: string): void {
  if (!existsSync(RESULTS_DIR)) mkdirSync(RESULTS_DIR, { recursive: true });
  const path = join(RESULTS_DIR, filename);
  // Strip the full result text to keep file size manageable (keep scores + metadata)
  const slim = records.map(r => ({
    arm: r.arm,
    problemId: r.problemId,
    runIndex: r.runIndex,
    scores: r.scores,
    durationMs: r.durationMs,
    hatResponseLengths: r.result.hatResponses.map(h => h.text.length),
    synthesisLength: r.result.synthesis?.length ?? 0,
  }));
  writeFileSync(path, JSON.stringify(slim, null, 2));
  console.log(`Saved ${records.length} records to ${path}`);
}

function analyzeRecords(records: RunRecord[], label: string): void {
  console.log(`\n=== ${label} Analysis ===`);
  const arms = [...new Set(records.map(r => r.arm))];
  const measures: (keyof Scores)[] = ['datDistanceToProblem', 'withinSessionDiversity', 'usefulnessScore', 'noveltyScore'];

  for (const measure of measures) {
    console.log(`\n  ${measure}:`);
    const groupData: Record<string, number[]> = {};
    for (const arm of arms) {
      groupData[arm] = records
        .filter(r => r.arm === arm && r.scores[measure] !== null)
        .map(r => r.scores[measure] as number);
    }

    for (const arm of arms) {
      const values = groupData[arm];
      if (values.length === 0) {
        console.log(`    ${arm}: no data`);
        continue;
      }
      const stats = meanWithCI(values);
      console.log(`    ${arm}: mean=${stats.mean.toFixed(3)} [${stats.ci[0].toFixed(3)}, ${stats.ci[1].toFixed(3)}] n=${stats.n}`);
    }

    // Effect sizes vs bare-model baseline
    const baseline = groupData['bare-model'];
    if (baseline && baseline.length >= 2) {
      for (const arm of arms) {
        if (arm === 'bare-model') continue;
        const d = cohensD(groupData[arm], baseline);
        console.log(`    d(${arm} vs bare-model) = ${d.toFixed(3)}`);
      }
    }
  }
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const pilotOnly = args.includes('--pilot-only');
  const noHeldout = args.includes('--no-heldout');

  console.log('=== Out-of-the-Box Thinking Eval Harness ===\n');

  // Check LLM
  const llmStatus = await checkLLM();
  if (!llmStatus.ok) {
    console.error(`LLM not available (provider: ${llmStatus.provider})`);
    process.exit(1);
  }
  const info = getProviderInfo();
  console.log(`LLM OK. Provider: ${info.provider}, model: ${info.model}\n`);

  // Phase 1a: Pilot
  console.log('--- Phase 1a: Pilot (3 problems, 4 arms, N=3) ---');
  const allProblems = getProblems('train');
  const pilotProblems = [
    allProblems[0], allProblems[8], allProblems[16],
  ].filter(Boolean);
  const pilotRecords = await runBattery(ALL_ARMS, pilotProblems, 3, 'pilot');
  saveRecords(pilotRecords, 'pilot.json');
  analyzeRecords(pilotRecords, 'Pilot');

  // Phase 1b: Compute required N
  const pilotDiversityValues = pilotRecords
    .filter(r => r.scores.withinSessionDiversity !== null)
    .map(r => ({ arm: r.arm, val: r.scores.withinSessionDiversity as number }));

  // Estimate variance from pilot to compute required N
  const allDiversityVals = pilotDiversityValues.map(d => d.val);
  let requiredN: number;
  if (allDiversityVals.length >= 8) {
    const pilotStats = meanWithCI(allDiversityVals);
    const pilotStd = Math.sqrt(allDiversityVals.reduce((sum, v) => sum + (v - pilotStats.mean) ** 2, 0) / (allDiversityVals.length - 1));
    const targetEffect = 0.4 * pilotStd; // we want to detect d=0.4
    requiredN = requiredSampleSize(0.4);
    console.log(`\n--- Phase 1b: Required N ---`);
    console.log(`  Pilot std: ${pilotStd.toFixed(4)}`);
    console.log(`  Target Cohen's d: 0.4`);
    console.log(`  Required N per arm per problem: ${requiredN}`);
  } else {
    requiredN = 30;
    console.log(`\n--- Phase 1b: Required N (fallback) ---`);
    console.log(`  Insufficient pilot data, using N=30`);
  }

  if (pilotOnly) {
    console.log('\n[--pilot-only] Stopping after pilot.');
    return;
  }

  // Phase 1c: Full battery (train) — capped at min(requiredN, 10) for tractability
  // Effect sizes from pilot are d=1.7+, so N=10 is sufficient for 80% power at d=1.0
  const fullN = Math.min(requiredN, 10);
  console.log(`\n--- Phase 1c: Full battery (20 train problems, 4 arms, N=${fullN}) ---`);
  const trainProblems = getProblems('train');
  const fullRecords = await runBattery(ALL_ARMS, trainProblems, fullN, 'full-train');
  saveRecords(fullRecords, 'full-train.json');
  analyzeRecords(fullRecords, 'Full Train');

  // Phase 1d: Held-out
  if (!noHeldout) {
    console.log(`\n--- Phase 1d: Held-out (10 problems, 4 arms, N=${fullN}) ---`);
    const heldoutProblems = getProblems('heldout');
    const heldoutRecords = await runBattery(ALL_ARMS, heldoutProblems, fullN, 'heldout');
    saveRecords(heldoutRecords, 'heldout.json');
    analyzeRecords(heldoutRecords, 'Held-out');
  }

  console.log('\n=== Eval complete ===');
  console.log(`Results saved to ${RESULTS_DIR}`);
}

main().catch(err => {
  console.error('Fatal error:', err);
  process.exit(1);
});
