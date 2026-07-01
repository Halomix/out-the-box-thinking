import type { Hat, ProblemCategory } from './types.js';

const CATEGORY_KEYWORDS: Record<Exclude<ProblemCategory, 'default'>, string[]> = {
  risk: ['risk', 'danger', 'fail', 'break', 'secure', 'vulnerability', 'compliance', 'safety', 'threat', 'downtime', 'breach'],
  creative: ['create', 'design', 'invent', 'brainstorm', 'explore', 'imagine', 'new', 'novel', 'idea', 'innovate', 'reimagine'],
  analytical: ['optimize', 'debug', 'analyze', 'measure', 'performance', 'architecture', 'scale', 'migrate', 'refactor', 'data'],
  interpersonal: ['team', 'stakeholder', 'conflict', 'negotiate', 'convince', 'adoption', 'culture', 'trust', 'politics', 'morale'],
};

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

  let bestCategory: ProblemCategory = 'default';
  let bestCount = 0;
  let tied = false;

  for (const [category, keywords] of Object.entries(CATEGORY_KEYWORDS)) {
    const keywordSet = new Set(keywords);
    const count = tokens.filter(token => keywordSet.has(token)).length;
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
