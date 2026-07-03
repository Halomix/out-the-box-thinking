/**
 * Analyze eval results from JSON files.
 * Usage: npx tsx eval/analyze.ts [results-file.json]
 */

import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { meanWithCI, cohensD } from './scorers.js';

const __dirname = dirname(fileURLToPath(import.meta.url));

interface RunRecord {
  arm: string;
  problemId: string;
  runIndex: number;
  scores: {
    datDistanceToProblem: number | null;
    withinSessionDiversity: number | null;
    usefulnessScore: number | null;
    noveltyScore: number | null;
    responseCount: number;
    totalResponseLength: number;
  };
  durationMs: number;
}

function loadRecords(filename: string): RunRecord[] {
  const path = join(__dirname, 'results', filename);
  const content = readFileSync(path, 'utf-8');
  return JSON.parse(content) as RunRecord[];
}

function analyze(records: RunRecord[], label: string): void {
  console.log(`\n${'='.repeat(70)}`);
  console.log(`  ${label}`);
  console.log(`${'='.repeat(70)}`);
  console.log(`  Total records: ${records.length}`);

  const arms = [...new Set(records.map(r => r.arm))];
  const problems = [...new Set(records.map(r => r.problemId))];
  console.log(`  Arms: ${arms.join(', ')}`);
  console.log(`  Problems: ${problems.length}`);

  const measures: { key: keyof RunRecord['scores']; label: string; higherIsBetter: boolean | null }[] = [
    { key: 'datDistanceToProblem', label: 'DAT Distance to Problem', higherIsBetter: null },
    { key: 'withinSessionDiversity', label: 'Within-Session Diversity', higherIsBetter: true },
    { key: 'usefulnessScore', label: 'Usefulness (LLM judge)', higherIsBetter: true },
    { key: 'noveltyScore', label: 'Novelty (LLM judge)', higherIsBetter: true },
  ];

  for (const measure of measures) {
    console.log(`\n  --- ${measure.label} ---`);
    const groupData: Record<string, number[]> = {};

    for (const arm of arms) {
      groupData[arm] = records
        .filter(r => r.arm === arm && r.scores[measure.key] !== null)
        .map(r => r.scores[measure.key] as number);
    }

    // Print means + CIs
    for (const arm of arms) {
      const values = groupData[arm];
      if (values.length === 0) {
        console.log(`    ${arm.padEnd(22)}: no data`);
        continue;
      }
      const stats = meanWithCI(values);
      console.log(`    ${arm.padEnd(22)}: ${stats.mean.toFixed(3)} [${stats.ci[0].toFixed(3)}, ${stats.ci[1].toFixed(3)}] n=${stats.n}`);
    }

    // Effect sizes vs bare-model
    const baseline = groupData['bare-model'];
    if (baseline && baseline.length >= 2) {
      console.log(`    ${'─'.repeat(50)}`);
      for (const arm of arms) {
        if (arm === 'bare-model') continue;
        const d = cohensD(groupData[arm], baseline);
        const interp = Math.abs(d) < 0.2 ? 'negligible' : Math.abs(d) < 0.5 ? 'small' : Math.abs(d) < 0.8 ? 'medium' : 'large';
        console.log(`    d(${arm.padEnd(18)} vs bare) = ${d.toFixed(3).padStart(7)}  (${interp})`);
      }
    }

    // Effect sizes: this-tool vs manual-six-hats (the key causal comparison)
    const manual = groupData['manual-six-hats'];
    const tool = groupData['this-tool'];
    if (manual && manual.length >= 2 && tool && tool.length >= 2) {
      const d = cohensD(tool, manual);
      const interp = Math.abs(d) < 0.2 ? 'negligible' : Math.abs(d) < 0.5 ? 'small' : Math.abs(d) < 0.8 ? 'medium' : 'large';
      console.log(`    d(this-tool          vs manual) = ${d.toFixed(3).padStart(7)}  (${interp}) ← architecture effect`);
    }
  }
}

function main(): void {
  const filename = process.argv[2] ?? 'full-train.json';

  try {
    const records = loadRecords(filename);
    if (records.length === 0) {
      console.log(`No records in ${filename}`);
      return;
    }
    analyze(records, `${filename} — Full Analysis`);

    // Per-category breakdown
    const categories = new Set<string>();
    for (const r of records) {
      const cat = r.problemId.split('-')[0];
      categories.add(cat);
    }

    for (const cat of categories) {
      const catRecords = records.filter(r => r.problemId.startsWith(cat + '-'));
      if (catRecords.length >= 8) {
        analyze(catRecords, `${cat.toUpperCase()} category (n=${catRecords.length})`);
      }
    }
  } catch (err) {
    console.error(`Failed to load ${filename}:`, err instanceof Error ? err.message : err);
    process.exitCode = 1;
  }
}

main();
