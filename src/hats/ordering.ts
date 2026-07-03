import type { Hat, ProblemCategory } from './types.js';

const CATEGORY_KEYWORDS: Record<Exclude<ProblemCategory, 'default'>, string[]> = {
  risk: ['risk', 'danger', 'fail', 'break', 'secure', 'vulnerability', 'compliance', 'safety', 'threat', 'downtime', 'breach'],
  creative: ['create', 'design', 'invent', 'brainstorm', 'explore', 'imagine', 'new', 'novel', 'idea', 'innovate', 'reimagine'],
  analytical: ['optimize', 'debug', 'analyze', 'measure', 'performance', 'architecture', 'scale', 'migrate', 'refactor', 'data'],
  interpersonal: ['team', 'stakeholder', 'conflict', 'negotiate', 'convince', 'adoption', 'culture', 'trust', 'politics', 'morale'],
};

// Lightweight stemming: tokens and keywords are both reduced by repeatedly stripping
// common suffixes (longest first) while at least MIN_STEM_LENGTH characters remain,
// then collapsing a trailing doubled consonant ("debugg" -> "debug"). Inflected forms
// like "risks", "failing", "optimized", or "vulnerable"/"vulnerability" compare equal
// to their keyword without a full stemming library, while unrelated words that merely
// share a prefix ("november"/"novel", "bread"/"break") do not. Words too short to stem
// (e.g. "new") are left intact and must match exactly.
const MIN_STEM_LENGTH = 4;
const SUFFIXES = [
  'ability', 'ibility', 'ations', 'ation', 'ances', 'ences', 'ments',
  'ance', 'ence', 'ment', 'ings', 'able', 'ible',
  'ous', 'ing', 'ity', 'ers', 'ant', 'ent',
  'ed', 'es', 'er', 'al', 'ly', 's', 'e',
];

function stem(word: string): string {
  let current = word;
  let stripped = true;
  while (stripped) {
    stripped = false;
    for (const suffix of SUFFIXES) {
      if (current.length - suffix.length >= MIN_STEM_LENGTH && current.endsWith(suffix)) {
        current = current.slice(0, current.length - suffix.length);
        stripped = true;
        break;
      }
    }
  }
  if (current.length > MIN_STEM_LENGTH && current[current.length - 1] === current[current.length - 2]) {
    current = current.slice(0, -1);
  }
  return current;
}

const CATEGORY_STEMS = Object.fromEntries(
  Object.entries(CATEGORY_KEYWORDS).map(([category, keywords]) => [category, new Set(keywords.map(stem))]),
) as Record<Exclude<ProblemCategory, 'default'>, Set<string>>;

const HAT_SEQUENCES: Record<ProblemCategory, Hat[]> = {
  risk: ['black', 'white', 'red', 'yellow', 'green', 'blue'],
  creative: ['green', 'red', 'yellow', 'white', 'black', 'blue'],
  analytical: ['white', 'black', 'red', 'green', 'yellow', 'blue'],
  interpersonal: ['red', 'white', 'black', 'yellow', 'green', 'blue'],
  default: ['blue', 'white', 'red', 'green', 'black', 'yellow'],
};

export function categorizeProblem(problemStatement: string): ProblemCategory {
  const lower = problemStatement.toLowerCase();
  const tokens = lower.split(/[\s\W]+/).filter(t => t.length > 0);
  const stems = tokens.map(stem);

  let bestCategory: ProblemCategory = 'default';
  let bestCount = 0;
  let tied = false;

  for (const [category, keywordStems] of Object.entries(CATEGORY_STEMS)) {
    const count = stems.filter(s => keywordStems.has(s)).length;
    if (count > bestCount) {
      bestCount = count;
      bestCategory = category as ProblemCategory;
      tied = false;
    } else if (count === bestCount && count > 0) {
      tied = true;
    }
  }

  return tied ? 'default' : bestCategory;
}

export function getHatOrder(category: ProblemCategory): Hat[] {
  return [...HAT_SEQUENCES[category]];
}
