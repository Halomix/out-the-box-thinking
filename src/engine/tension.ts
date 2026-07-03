import type { Hat, TensionPair } from '../hats/types.js';

/**
 * Tensions are the canonical Six Hats oppositions, not measured dissimilarity.
 * The previous version ranked hat pairs by lowest Jaccard similarity, but hats
 * use disjoint vocabularies by design, so "most divergent pair" was mostly
 * noise. The two oppositions below are structural: they exist in every session
 * and each one names a concrete integration job for the synthesis.
 */
const CANONICAL_TENSIONS: { hatA: Hat; hatB: Hat; challenge: string }[] = [
  {
    hatA: 'black',
    hatB: 'yellow',
    challenge: 'Your Black Hat named risks; your Yellow Hat named upsides. Keep the strongest upside while surviving the sharpest risk — say concretely how.',
  },
  {
    hatA: 'green',
    hatB: 'white',
    challenge: 'Your Green Hat invented; your White Hat grounded. If a Green idea makes the final answer, show it survives the White Hat facts. If none survive, say so and why.',
  },
];

function pairKey(a: Hat, b: Hat): string {
  return [a, b].sort().join(':');
}

export function computeTensions(similarities: Map<string, number>): TensionPair[] {
  return CANONICAL_TENSIONS.map(({ hatA, hatB, challenge }) => ({
    hatA,
    hatB,
    similarity: similarities.get(pairKey(hatA, hatB)) ?? 0,
    challenge,
  }));
}

export function getSynthesisChallenge(tensions: TensionPair[], problemStatement: string): string {
  const tensionLines = tensions.map((t, i) => `${i + 1}. ${t.challenge}`).join('\n');

  return `All six perspectives are on the table. Now converge — the goal is the best possible answer to the original problem, not a tour of the perspectives.

Original problem: "${problemStatement}"

Draft your synthesis:
- Lead with a concrete recommendation someone could act on.
- Use a hat's insight only where it makes the answer better; discard the rest.
${tensionLines ? `- Resolve these tensions:\n${tensionLines}` : ''}
- State the key assumptions your answer rests on.

When your draft is ready, stress-test it: call premortem with an analysis of how this exact plan fails.`;
}
