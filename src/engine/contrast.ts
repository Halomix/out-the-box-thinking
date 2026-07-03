import type { Hat } from '../hats/types.js';

const STOP_WORDS = new Set([
  'a', 'about', 'above', 'after', 'again', 'against', 'all', 'am', 'an', 'and',
  'any', 'are', 'aren\'t', 'as', 'at', 'be', 'because', 'been', 'before', 'being',
  'below', 'between', 'both', 'but', 'by', 'can', 'can\'t', 'cannot', 'could',
  'couldn\'t', 'did', 'didn\'t', 'do', 'does', 'doesn\'t', 'doing', 'don\'t',
  'down', 'during', 'each', 'few', 'for', 'from', 'further', 'get', 'got', 'had',
  'hadn\'t', 'has', 'hasn\'t', 'have', 'haven\'t', 'having', 'he', 'her', 'here',
  'hers', 'herself', 'him', 'himself', 'his', 'how', 'i', 'if', 'in', 'into',
  'is', 'isn\'t', 'it', 'it\'s', 'its', 'itself', 'just', 'let', 'like', 'make',
  'me', 'might', 'more', 'most', 'must', 'mustn\'t', 'my', 'myself', 'need', 'no',
  'nor', 'not', 'now', 'of', 'off', 'on', 'once', 'only', 'or', 'other', 'ought',
  'our', 'ours', 'ourselves', 'out', 'over', 'own', 'quite', 'rather', 're',
  'really', 'same', 'say', 'shall', 'shan\'t', 'she', 'should', 'shouldn\'t', 'so',
  'some', 'such', 'take', 'than', 'that', 'the', 'their', 'theirs', 'them',
  'themselves', 'then', 'there', 'these', 'they', 'this', 'those', 'through', 'to',
  'too', 'under', 'until', 'up', 'us', 'very', 'want', 'was', 'wasn\'t', 'we',
  'were', 'weren\'t', 'what', 'when', 'where', 'which', 'while', 'who', 'whom',
  'why', 'will', 'with', 'won\'t', 'would', 'wouldn\'t', 'you', 'your', 'yours',
  'yourself', 'yourselves',
]);

export function filteredTokens(text: string, domainTerms: Set<string>): string[] {
  const lower = text.toLowerCase()
    .replace(/\bcan['’]?t\b/g, 'can not')
    .replace(/\bwon['’]?t\b/g, 'will not')
    .replace(/\bshan['’]?t\b/g, 'shall not')
    .replace(/\b([a-z]+)n['’]t\b/g, '$1 not');
  const tokens = lower.split(/[\s\W]+/).filter(t => t.length > 0);
  return tokens.filter(token => !STOP_WORDS.has(token) && !domainTerms.has(token));
}

export function tokenize(text: string, domainTerms: Set<string>): Set<string> {
  return new Set(filteredTokens(text, domainTerms));
}

export function jaccardSimilarity(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 && b.size === 0) return 0;
  if (a.size === 0 || b.size === 0) return 0;
  let intersection = 0;
  const smaller = a.size <= b.size ? a : b;
  const larger = a.size <= b.size ? b : a;
  for (const item of smaller) {
    if (larger.has(item)) intersection++;
  }
  const union = a.size + b.size - intersection;
  return intersection / union;
}

type HatPairKey = string;

function pairKey(a: Hat, b: Hat): HatPairKey {
  return [a, b].sort().join(':');
}

const PAIR_THRESHOLDS: Record<string, number> = {
  [pairKey('white', 'black')]: 0.50,
  [pairKey('red', 'black')]: 0.50,
  [pairKey('white', 'red')]: 0.35,
};

export function getSimilarityThreshold(hatA: Hat, hatB: Hat): number {
  if (hatA === 'green' || hatB === 'green') return 0.30;
  const key = pairKey(hatA, hatB);
  return PAIR_THRESHOLDS[key] ?? 0.40;
}

// Overlap between hats is advisory, not blocking. Baseline eval data (409 records,
// deepseek-chat) showed hard similarity rejection added no measurable within-session
// diversity over plain prompts (0.489 vs 0.488) while usefulness dropped d=-2.06.
// The note nudges the next response instead of discarding the current one.
const OVERLAP_ADVISORIES: Record<string, string> = {
  'red:white': 'Note: your Red Hat response leaned analytical, echoing your White Hat facts. Feelings and facts are different lenses — keep them apart going forward.',
  'white:red': 'Note: your White Hat response carried Red Hat emotion. Keep facts and feelings in separate lanes going forward.',
  'green:white': 'Note: your Green Hat ideas stayed close to your White Hat analysis. The next perspective is a chance to move further from the obvious.',
  'white:green': 'Note: your White Hat response drifted into invention. Facts and ideas serve different jobs — keep them apart going forward.',
  'green:black': 'Note: your Green Hat ideas read like risk analysis. Ideas propose; risks oppose — keep them apart going forward.',
  'black:green': 'Note: your Black Hat response drifted into idea generation. Name failure modes; save invention for Green.',
  'black:red': 'Note: your Black Hat response overlapped with your Red Hat feelings. Risks need specifics, not just unease.',
  'red:black': 'Note: your Red Hat response read like risk analysis. The gut reaction is allowed to be unjustified.',
  'yellow:white': 'Note: your Yellow Hat response restated White Hat facts as positives. Opportunities are things the facts make possible, not the facts themselves.',
  'white:yellow': 'Note: your White Hat response sold the upside. Keep facts neutral; the optimism already has its own hat.',
};

export function getOverlapAdvisory(currentHat: Hat, similarHat: Hat): string {
  const key = `${currentHat}:${similarHat}`;
  return OVERLAP_ADVISORIES[key]
    ?? `Note: your ${currentHat} response overlapped heavily with your ${similarHat} thinking. Each hat should carve out ground the others didn't cover.`;
}
