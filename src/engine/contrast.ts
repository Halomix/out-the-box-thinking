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

export function tokenize(text: string, domainTerms: Set<string>): Set<string> {
  const lower = text.toLowerCase();
  const tokens = lower.split(/[\s\W]+/).filter(t => t.length > 0);
  const result = new Set<string>();
  for (const token of tokens) {
    if (!STOP_WORDS.has(token) && !domainTerms.has(token)) {
      result.add(token);
    }
  }
  return result;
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

const PUSHBACK_TEMPLATES: Record<string, string> = {
  [pairKey('white', 'red')]: 'Your emotional response reads like a facts list. Stop analyzing. What *feels* wrong?',
  [pairKey('green', 'white')]: "That's not creative — it's a logical extension. Break something. Be unreasonable.",
  [pairKey('green', 'black')]: "You're listing risks, not ideas. Forget what could go wrong — what could go impossibly right?",
  [pairKey('black', 'red')]: "You're dressing up fear as analysis. Separate the emotion from the risk.",
  [pairKey('white', 'yellow')]: "You're listing features, not opportunities. What does this *unlock* that nobody's thinking about?",
};

export function getPushbackTemplate(currentHat: Hat, similarHat: Hat): string {
  const key = pairKey(currentHat, similarHat);
  return PUSHBACK_TEMPLATES[key]
    ?? `Your ${currentHat} response overlaps too much with your ${similarHat} thinking. These are supposed to be different lenses — push further.`;
}
