/**
 * Fast paired eval for the core causal question:
 * does this tool add value over manual Six Hats prompts?
 *
 * Defaults: 10 stratified problems (one train + one held-out per category),
 * 2 runs each, 2 arms = 40 records. Results save incrementally.
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { manualSixHatsArm } from './arms/manual-six-hats.js';
import { thisToolArm } from './arms/this-tool.js';
import type { Arm, ArmResult } from './arms/types.js';
import { checkLLM, getProviderInfo } from './llm-client.js';
import { PROBLEMS } from './problems.js';
import { scoreResult } from './scorers.js';
import type { Scores } from './scorers.js';
import type { QuickRecord } from './quick-utils.js';
import type { QuickSplit } from './quick-utils.js';
import { selectQuickProblems, summarizePaired } from './quick-utils.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const RESULTS_DIR = join(__dirname, 'results');
const DEFAULT_OUTPUT = 'quick-upgraded.json';
const DEFAULT_TIMEOUT_MS = 600_000;
const QUICK_ARMS: Arm[] = [manualSixHatsArm, thisToolArm];

function parseNumberArg(args: string[], name: string, fallback: number): number {
  const raw = args.find(arg => arg.startsWith(`--${name}=`))?.split('=')[1];
  if (!raw) return fallback;
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function parseStringArg(args: string[], name: string, fallback: string): string {
  return args.find(arg => arg.startsWith(`--${name}=`))?.split('=').slice(1).join('=') || fallback;
}

function parseSplit(args: string[]): QuickSplit {
  const split = parseStringArg(args, 'split', 'both');
  if (split === 'train' || split === 'heldout' || split === 'both') return split;
  return 'both';
}

function saveRecords(records: QuickRecord[], filename: string): void {
  if (!existsSync(RESULTS_DIR)) mkdirSync(RESULTS_DIR, { recursive: true });
  writeFileSync(join(RESULTS_DIR, filename), JSON.stringify(records, null, 2));
}

function loadExistingRecords(filename: string): QuickRecord[] {
  const path = join(RESULTS_DIR, filename);
  if (!existsSync(path)) return [];
  return JSON.parse(readFileSync(path, 'utf-8')) as QuickRecord[];
}

function recordKey(arm: string, problemId: string, runIndex: number): string {
  return `${arm}:${problemId}:${runIndex}`;
}

async function runArmWithTimeout(
  arm: Arm,
  problem: { id: string; text: string; category: string; split: 'train' | 'heldout' },
  runIndex: number,
  timeoutMs: number,
): Promise<{ result: ArmResult; scores: Scores; durationMs: number }> {
  const start = Date.now();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(new Error('timeout')), timeoutMs);
  try {
    const result = await arm.run(problem, runIndex, { signal: controller.signal });
    const scores = await scoreResult(result, { signal: controller.signal });
    return { result, scores, durationMs: Date.now() - start };
  } finally {
    clearTimeout(timeout);
  }
}

function printPairedSummary(records: QuickRecord[]): void {
  console.log('\n--- Paired Architecture Effect (this-tool minus manual-six-hats) ---');
  for (const summary of summarizePaired(records)) {
    const ci = `[${summary.ci[0].toFixed(3)}, ${summary.ci[1].toFixed(3)}]`;
    const direction = summary.meanDiff > 0 ? '+' : '';
    console.log(`${summary.metric.padEnd(24)} ${direction}${summary.meanDiff.toFixed(3)}  ${ci}  n=${summary.n}`);
  }
  console.log('Interpretation: positive is better for diversity/usefulness/novelty; positive DAT means farther from the original problem wording.');
}

export async function runQuickEval(args = process.argv.slice(2)): Promise<void> {
  const n = parseNumberArg(args, 'n', 2);
  const output = parseStringArg(args, 'out', DEFAULT_OUTPUT);
  const split = parseSplit(args);
  const resume = args.includes('--resume');
  const timeoutMs = parseNumberArg(args, 'timeout-ms', DEFAULT_TIMEOUT_MS);

  const llmStatus = await checkLLM();
  if (!llmStatus.ok) throw new Error(`LLM not available (provider: ${llmStatus.provider}, model: ${llmStatus.model})`);
  const info = getProviderInfo();
  console.log(`LLM OK. Provider: ${info.provider}, model: ${info.model}`);

  const problems = selectQuickProblems(PROBLEMS, split);
  const records = resume ? loadExistingRecords(output) : [];
  const completed = new Set(records.map(r => recordKey(r.arm, r.problemId, r.runIndex)));
  const total = problems.length * QUICK_ARMS.length * n;
  let attempted = completed.size;
  let failed = 0;

  console.log(`Quick eval: ${problems.length} problems x ${QUICK_ARMS.length} arms x N=${n} = ${total} records`);
  console.log(`Output: ${join(RESULTS_DIR, output)}${resume ? ' (resume enabled)' : ''}\n`);

  for (const problem of problems) {
    for (let runIndex = 0; runIndex < n; runIndex++) {
      for (const arm of QUICK_ARMS) {
        const key = recordKey(arm.name, problem.id, runIndex);
        if (completed.has(key)) continue;

        attempted++;
        process.stdout.write(`\r[quick] ${attempted}/${total} (${failed} failed) — ${arm.name} / ${problem.id} / run ${runIndex + 1}...        `);
        try {
          const { result, scores, durationMs } = await runArmWithTimeout(arm, problem, runIndex, timeoutMs);
          records.push({
            arm: arm.name,
            problemId: problem.id,
            problemCategory: problem.category,
            split: problem.split,
            runIndex,
            scores,
            durationMs,
            hatResponseLengths: result.hatResponses.map(h => h.text.length),
            synthesisLength: result.synthesis?.length ?? 0,
            synthesis: result.synthesis,
            hatResponses: result.hatResponses,
            llmCalls: typeof result.metadata.llmCalls === 'number' ? result.metadata.llmCalls : undefined,
            pushbackCount: typeof result.metadata.pushbackCount === 'number' ? result.metadata.pushbackCount : undefined,
          });
          completed.add(key);
          saveRecords(records, output);
        } catch (err) {
          failed++;
          const message = err instanceof Error ? err.message : String(err);
          console.error(`\n  [FAIL] ${arm.name} / ${problem.id} / run ${runIndex + 1}: ${message}`);
          saveRecords(records, output);
        }
      }
    }
  }

  process.stdout.write('\n');
  console.log(`Saved ${records.length} records to ${join(RESULTS_DIR, output)}`);
  printPairedSummary(records);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  runQuickEval().catch(err => {
    console.error(err instanceof Error ? err.message : err);
    process.exit(1);
  });
}
