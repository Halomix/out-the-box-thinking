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

const PUSHBACK_TEMPLATES: Record<string, string> = {
  'red:white': 'Your emotional response reads like a facts list. Stop analyzing. What *feels* wrong?',
  'white:red': 'Your white response is echoing Red Hat feelings. Strip out the emotion and give sourced facts, assumptions, and missing data.',
  'green:white': "That's not creative — it's a logical extension. Break something. Be unreasonable.",
  'white:green': 'Your white response is drifting into Green Hat invention. Stop inventing and list only facts, assumptions, and missing evidence.',
  'green:black': "You're listing risks, not ideas. Forget what could go wrong — what could go impossibly right?",
  'black:green': 'Your Black Hat response sounds like idea generation. Stop inventing and name the concrete failure modes.',
  'black:red': "You're dressing up fear as analysis. Separate the emotion from the risk.",
  'red:black': 'Your Red Hat response sounds like risk analysis. Drop the evidence and name the raw feeling.',
  'yellow:white': "You're listing features, not opportunities. What does this *unlock* that nobody's thinking about?",
  'white:yellow': 'Your White Hat response is selling the upside. Remove optimism and list verifiable facts only.',
};

export function getPushbackTemplate(currentHat: Hat, similarHat: Hat): string {
  const key = `${currentHat}:${similarHat}`;
  return PUSHBACK_TEMPLATES[key]
    ?? `Your ${currentHat} response overlaps too much with your ${similarHat} thinking. These are supposed to be different lenses — push further.`;
}
