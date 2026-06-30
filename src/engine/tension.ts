import type { Hat, TensionPair } from '../hats/types.js';

const TENSION_TEMPLATES = [
  'Your {hatA} and {hatB} perspectives diverged the most. Re-read both. Where do they pull in opposite directions? The solution lives in that friction.',
  'Your {hatA} thinking and your {hatB} thinking barely overlap. That means they saw different things. What would a solution that honors both look like?',
];

function parsePairKey(key: string): [Hat, Hat] {
  const [a, b] = key.split(':') as [Hat, Hat];
  return [a, b];
}

function fillTemplate(template: string, hatA: Hat, hatB: Hat): string {
  return template.replace(/\{hatA\}/g, hatA).replace(/\{hatB\}/g, hatB);
}

export function computeTensions(similarities: Map<string, number>): TensionPair[] {
  const entries = Array.from(similarities.entries())
    .map(([key, similarity]) => {
      const [hatA, hatB] = parsePairKey(key);
      return { hatA, hatB, similarity };
    })
    .sort((a, b) => a.similarity - b.similarity);

  const top = entries.slice(0, 3);

  return top.map((entry, i) => ({
    hatA: entry.hatA,
    hatB: entry.hatB,
    similarity: entry.similarity,
    challenge: fillTemplate(TENSION_TEMPLATES[i % TENSION_TEMPLATES.length], entry.hatA, entry.hatB),
  }));
}

export function getSynthesisChallenge(tensions: TensionPair[]): string {
  if (tensions.length === 0) return '';

  const pairDescriptions = tensions
    .map(t => `${t.hatA} vs ${t.hatB}`)
    .join(', ');

  return `Your most divergent perspectives were: ${pairDescriptions}. Now integrate them. Don't pick a winner — find the solution that couldn't exist without the tension between these viewpoints.`;
}
