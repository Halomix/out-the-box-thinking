# Out-the-Box Thinking MCP Server — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build an MCP server that forces AI models into lateral/creative reasoning via a provocation engine built on De Bono's Six Thinking Hats framework.

**Architecture:** Single MCP tool (`outOfTheBoxThinking`) with 5 actions (start, think, revisit, synthesize, complete). In-memory session manager tracks hat progress. Contrast detection engine uses Jaccard similarity to detect perspective repetition. Tension mapping identifies divergent hat pairs for synthesis.

**Tech Stack:** TypeScript, `@modelcontextprotocol/sdk`, `uuid`, `vitest` (dev)

## Global Constraints

- Node.js >= 18
- TypeScript strict mode
- No runtime dependencies beyond `@modelcontextprotocol/sdk` and `uuid`
- No LLM calls from the server — all analysis is mechanical
- Sessions are in-memory with 1-hour TTL
- Each hat provocation bank must have >= 8 entries
- All string inputs validated for non-empty after trimming

---

### Task 1: Project Setup + Types

**Files:**
- Create: `package.json`
- Create: `tsconfig.json`
- Create: `vitest.config.ts`
- Create: `src/hats/types.ts`
- Test: `src/hats/types.test.ts`

**Interfaces:**
- Consumes: nothing
- Produces: All shared types used by every other task — `Hat`, `ProblemCategory`, `SessionStatus`, `HatStatus`, `HatDefinition`, `TensionPair`, `SessionSummary`, `SuccessResponse`, `ErrorResponse`, `ToolResponse`, `ToolInput`, `Session`

- [ ] **Step 1: Create package.json**

```json
{
  "name": "out-the-box-thinking",
  "version": "0.1.0",
  "description": "MCP server for lateral/creative reasoning using Six Thinking Hats",
  "type": "module",
  "main": "dist/index.js",
  "bin": {
    "out-the-box-thinking": "dist/index.js"
  },
  "scripts": {
    "build": "tsc",
    "start": "node dist/index.js",
    "test": "vitest run",
    "test:watch": "vitest"
  },
  "keywords": ["mcp", "lateral-thinking", "six-thinking-hats", "creative-reasoning"],
  "license": "MIT"
}
```

- [ ] **Step 2: Create tsconfig.json**

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "Node16",
    "moduleResolution": "Node16",
    "outDir": "./dist",
    "rootDir": "./src",
    "strict": true,
    "esModuleInterop": true,
    "declaration": true,
    "skipLibCheck": true
  },
  "include": ["src/**/*"],
  "exclude": ["src/**/*.test.ts"]
}
```

- [ ] **Step 3: Create vitest.config.ts**

```typescript
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {},
});
```

- [ ] **Step 4: Install dependencies**

Run: `npm install @modelcontextprotocol/sdk uuid`
Run: `npm install -D typescript vitest @types/uuid @types/node`

- [ ] **Step 5: Write the failing test for types**

Create `src/hats/types.test.ts`:

```typescript
import { describe, it, expect } from 'vitest';
import type {
  Hat,
  ProblemCategory,
  SessionStatus,
  HatStatus,
  HatDefinition,
  TensionPair,
  SessionSummary,
  SuccessResponse,
  ErrorResponse,
  ToolResponse,
  ToolInput,
  Session,
} from './types.js';
import { ALL_HATS, ALL_CATEGORIES, isValidHat, isValidAction } from './types.js';

describe('types', () => {
  it('ALL_HATS contains exactly 6 hats', () => {
    expect(ALL_HATS).toEqual(['white', 'red', 'black', 'yellow', 'green', 'blue']);
  });

  it('ALL_CATEGORIES contains exactly 5 categories', () => {
    expect(ALL_CATEGORIES).toEqual(['risk', 'creative', 'analytical', 'interpersonal', 'default']);
  });

  it('isValidHat accepts valid hats', () => {
    expect(isValidHat('white')).toBe(true);
    expect(isValidHat('red')).toBe(true);
    expect(isValidHat('blue')).toBe(true);
  });

  it('isValidHat rejects invalid strings', () => {
    expect(isValidHat('purple')).toBe(false);
    expect(isValidHat('')).toBe(false);
    expect(isValidHat('WHITE')).toBe(false);
  });

  it('isValidAction accepts valid actions', () => {
    expect(isValidAction('start')).toBe(true);
    expect(isValidAction('think')).toBe(true);
    expect(isValidAction('revisit')).toBe(true);
    expect(isValidAction('synthesize')).toBe(true);
    expect(isValidAction('complete')).toBe(true);
  });

  it('isValidAction rejects invalid strings', () => {
    expect(isValidAction('stop')).toBe(false);
    expect(isValidAction('')).toBe(false);
  });
});
```

- [ ] **Step 6: Run test to verify it fails**

Run: `npx vitest run src/hats/types.test.ts`
Expected: FAIL — module not found

- [ ] **Step 7: Write types implementation**

Create `src/hats/types.ts`:

```typescript
export type Hat = 'white' | 'red' | 'black' | 'yellow' | 'green' | 'blue';
export type ProblemCategory = 'risk' | 'creative' | 'analytical' | 'interpersonal' | 'default';
export type SessionStatus = 'in_progress' | 'ready_to_synthesize' | 'synthesizing' | 'complete';
export type HatStatus = 'pending' | 'in_progress' | 'completed';
export type ErrorCode = 'SESSION_NOT_FOUND' | 'SESSION_EXPIRED' | 'INVALID_ACTION' | 'INVALID_HAT';

export const ALL_HATS: Hat[] = ['white', 'red', 'black', 'yellow', 'green', 'blue'];
export const ALL_CATEGORIES: ProblemCategory[] = ['risk', 'creative', 'analytical', 'interpersonal', 'default'];

const VALID_HATS = new Set<string>(ALL_HATS);
const VALID_ACTIONS = new Set<string>(['start', 'think', 'revisit', 'synthesize', 'complete']);

export function isValidHat(value: string): value is Hat {
  return VALID_HATS.has(value);
}

export function isValidAction(value: string): value is ToolInput['action'] {
  return VALID_ACTIONS.has(value);
}

export interface HatDefinition {
  hat: Hat;
  name: string;
  purpose: string;
  provocations: string[];
  framingProvocations?: string[];
  minimumTokens: number;
  lengthPushbackMessage: string;
}

export interface TensionPair {
  hatA: Hat;
  hatB: Hat;
  similarity: number;
  challenge: string;
}

export interface SessionSummary {
  problemStatement: string;
  problemCategory: ProblemCategory;
  hatOrder: Hat[];
  thoughts: Record<string, string[]>;
  provocationsUsed: Record<string, string[]>;
  tensions: TensionPair[];
  synthesis: string;
}

export interface SuccessResponse {
  sessionId: string;
  currentHat: Hat | null;
  hatProgress: Record<string, HatStatus>;
  challenge: string | null;
  pushback: boolean;
  tensions?: TensionPair[];
  summary?: SessionSummary;
  status: SessionStatus;
}

export interface ErrorResponse {
  error: true;
  code: ErrorCode;
  message: string;
}

export type ToolResponse = SuccessResponse | ErrorResponse;

export interface ToolInput {
  action: 'start' | 'think' | 'revisit' | 'synthesize' | 'complete';
  problemStatement?: string;
  sessionId?: string;
  thought?: string;
  hat?: string;
  newInsight?: string;
  synthesis?: string;
}

export interface Session {
  id: string;
  problemStatement: string;
  problemCategory: ProblemCategory;
  hatOrder: Hat[];
  currentHatIndex: number;
  thoughts: Map<Hat, string[]>;
  provocationsUsed: Map<Hat, string[]>;
  activeChallenge: string | null;
  wordSets: Map<Hat, Set<string>>;
  similarities: Map<string, number>;
  tensions: TensionPair[];
  synthesis: string | null;
  status: SessionStatus;
  createdAt: Date;
}
```

- [ ] **Step 8: Run test to verify it passes**

Run: `npx vitest run src/hats/types.test.ts`
Expected: PASS

- [ ] **Step 9: Commit**

```bash
git add package.json tsconfig.json vitest.config.ts src/hats/types.ts src/hats/types.test.ts package-lock.json
git commit -m "feat: project setup and shared type definitions"
```

---

### Task 2: Hat Definitions + Provocation Banks

**Files:**
- Create: `src/hats/definitions.ts`
- Test: `src/hats/definitions.test.ts`

**Interfaces:**
- Consumes: `Hat`, `HatDefinition` from `src/hats/types.ts`
- Produces: `getHatDefinition(hat: Hat): HatDefinition`, `getHatDefinitions(): Map<Hat, HatDefinition>`

- [ ] **Step 1: Write the failing test**

Create `src/hats/definitions.test.ts`:

```typescript
import { describe, it, expect } from 'vitest';
import { getHatDefinition, getHatDefinitions } from './definitions.js';
import { ALL_HATS } from './types.js';
import type { Hat } from './types.js';

describe('hat definitions', () => {
  it('provides a definition for every hat', () => {
    const definitions = getHatDefinitions();
    for (const hat of ALL_HATS) {
      expect(definitions.has(hat)).toBe(true);
    }
  });

  it('each hat has at least 8 provocations', () => {
    for (const hat of ALL_HATS) {
      const def = getHatDefinition(hat);
      expect(def.provocations.length).toBeGreaterThanOrEqual(8);
    }
  });

  it('blue hat has framing provocations', () => {
    const blue = getHatDefinition('blue');
    expect(blue.framingProvocations).toBeDefined();
    expect(blue.framingProvocations!.length).toBeGreaterThanOrEqual(8);
  });

  it('non-blue hats do not have framing provocations', () => {
    const nonBlue: Hat[] = ['white', 'red', 'black', 'yellow', 'green'];
    for (const hat of nonBlue) {
      const def = getHatDefinition(hat);
      expect(def.framingProvocations).toBeUndefined();
    }
  });

  it('no duplicate provocations within a hat', () => {
    for (const hat of ALL_HATS) {
      const def = getHatDefinition(hat);
      const unique = new Set(def.provocations);
      expect(unique.size).toBe(def.provocations.length);
      if (def.framingProvocations) {
        const uniqueFraming = new Set(def.framingProvocations);
        expect(uniqueFraming.size).toBe(def.framingProvocations.length);
      }
    }
  });

  it('red hat has minimum 5 tokens', () => {
    expect(getHatDefinition('red').minimumTokens).toBe(5);
  });

  it('blue hat has minimum 10 tokens', () => {
    expect(getHatDefinition('blue').minimumTokens).toBe(10);
  });

  it('white, black, yellow, green have minimum 20 tokens', () => {
    for (const hat of ['white', 'black', 'yellow', 'green'] as Hat[]) {
      expect(getHatDefinition(hat).minimumTokens).toBe(20);
    }
  });

  it('every hat has a non-empty lengthPushbackMessage', () => {
    for (const hat of ALL_HATS) {
      expect(getHatDefinition(hat).lengthPushbackMessage.length).toBeGreaterThan(0);
    }
  });

  it('red hat has a distinct length pushback message', () => {
    const red = getHatDefinition('red');
    const white = getHatDefinition('white');
    expect(red.lengthPushbackMessage).not.toBe(white.lengthPushbackMessage);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/hats/definitions.test.ts`
Expected: FAIL — module not found

- [ ] **Step 3: Write hat definitions implementation**

Create `src/hats/definitions.ts`:

```typescript
import type { Hat, HatDefinition } from './types.js';

const DEFAULT_LENGTH_PUSHBACK = "That's too brief to be a real perspective shift. Go deeper — give this hat a full response.";

const definitions: Map<Hat, HatDefinition> = new Map([
  ['white', {
    hat: 'white',
    name: 'Analyst',
    purpose: 'Separate known facts from assumptions. Identify missing data.',
    provocations: [
      'What would change if the opposite of your core assumption were true?',
      'List only what you can prove. Everything else is a guess — label it as one.',
      'What data would make this problem disappear? Does that data exist?',
      'Name one thing you\'re treating as a constraint. Who decided it was one?',
      'What would a skeptical auditor ask you to source?',
      'What are you measuring? What should you be measuring instead?',
      'Which of your facts are actually opinions that everyone agrees on?',
      'If you had to brief someone with zero context, what three facts would you lead with?',
    ],
    minimumTokens: 20,
    lengthPushbackMessage: DEFAULT_LENGTH_PUSHBACK,
  }],
  ['red', {
    hat: 'red',
    name: 'Gut/Intuition',
    purpose: 'Emotional reactions, hunches, discomfort. No justification allowed.',
    provocations: [
      'Ignore logic. What does this problem smell like?',
      'What\'s the thing you\'re not saying because it sounds irrational?',
      'If you had to bet your reputation on one approach right now, which and why?',
      'What part of this makes you uncomfortable? Don\'t explain it — just name it.',
      'First instinct, no editing: what\'s the real problem here?',
      'What would you do if nobody was watching and there were no consequences?',
      'Close your eyes. What\'s the first image that comes to mind about this problem?',
      'If this problem were a weather pattern, what would it be?',
    ],
    minimumTokens: 5,
    lengthPushbackMessage: 'Even a gut reaction needs more than a word. Name the feeling and what triggered it.',
  }],
  ['black', {
    hat: 'black',
    name: 'Devil\'s Advocate',
    purpose: 'Risks, failure modes, unspoken fears, embarrassing scenarios.',
    provocations: [
      'What\'s the failure mode nobody talks about because it\'s embarrassing?',
      'Assume this ships and fails. Write the post-mortem headline.',
      'Who gets hurt by this solution? Not \'nobody\' — think harder.',
      'What\'s the laziest version of this that would still get approved?',
      'In what world does this make the problem worse?',
      'What would a hostile competitor do with this information?',
      'What happens when this works perfectly but at 100x the expected scale?',
      'What\'s the thing you\'re hoping nobody asks about?',
    ],
    minimumTokens: 20,
    lengthPushbackMessage: DEFAULT_LENGTH_PUSHBACK,
  }],
  ['yellow', {
    hat: 'yellow',
    name: 'Optimist',
    purpose: 'Hidden opportunities, unexpected upsides, reframing problems as assets.',
    provocations: [
      'What if this \'problem\' is actually the solution to something else?',
      'What\'s the most exciting version of this that\'s still realistic?',
      'Who would celebrate this change? Why? What do they see that you don\'t?',
      'What becomes possible if this works that wasn\'t possible before?',
      'What adjacent opportunity does this unlock that nobody\'s mentioned?',
      'If this succeeded beyond all expectations, what would that look like?',
      'What\'s the hidden strength in the current situation that everyone is overlooking?',
      'How could this become a competitive advantage instead of just a fix?',
    ],
    minimumTokens: 20,
    lengthPushbackMessage: DEFAULT_LENGTH_PUSHBACK,
  }],
  ['green', {
    hat: 'green',
    name: 'Provocateur',
    purpose: 'Wild alternatives, impossible ideas, constraint removal.',
    provocations: [
      'How would this be solved if technology didn\'t exist?',
      'Combine this problem with something completely unrelated. What happens?',
      'What\'s the most absurd solution you can think of? Now find the kernel of truth in it.',
      'Remove the biggest constraint. What do you build now?',
      'How would a 5-year-old solve this? A comedian? A civil engineer?',
      'What if you had to solve this in 5 minutes? What would you skip?',
      'What\'s the exact opposite of the obvious solution? Does it have any merit?',
      'If money, time, and physics were not constraints, what would you do?',
    ],
    minimumTokens: 20,
    lengthPushbackMessage: DEFAULT_LENGTH_PUSHBACK,
  }],
  ['blue', {
    hat: 'blue',
    name: 'Meta/Process',
    purpose: 'Step back from content. Which perspective is being ignored? What\'s the real question?',
    provocations: [
      'Which hat\'s thinking are you most tempted to ignore? That\'s the one that matters.',
      'Restate the original problem. Has it changed? Should it?',
      'State what problem you\'ve been solving. Now ask: is that the right problem?',
      'What question hasn\'t been asked yet?',
      'If you had to throw away everything so far and keep one insight, which?',
      'Which perspective has been the weakest so far? Why?',
      'What would change if you framed this as an opportunity instead of a problem?',
      'Are you solving the problem or managing the symptoms?',
    ],
    framingProvocations: [
      'Before anything else: what is the actual question here?',
      'What are you really trying to achieve? Not the task — the outcome.',
      'Who cares about this problem and why? Start there.',
      'What would "solved" look like? Be specific.',
      'What\'s the scope? What\'s explicitly out of scope?',
      'Is this one problem or several problems wearing a trench coat?',
      'What has already been tried? What happened?',
      'If you could only ask one question about this problem, what would it be?',
    ],
    minimumTokens: 10,
    lengthPushbackMessage: DEFAULT_LENGTH_PUSHBACK,
  }],
]);

export function getHatDefinition(hat: Hat): HatDefinition {
  const def = definitions.get(hat);
  if (!def) {
    throw new Error(`Unknown hat: ${hat}`);
  }
  return def;
}

export function getHatDefinitions(): Map<Hat, HatDefinition> {
  return definitions;
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/hats/definitions.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/hats/definitions.ts src/hats/definitions.test.ts
git commit -m "feat: hat definitions with provocation banks (8+ per hat)"
```

---

### Task 3: Problem Categorization + Hat Ordering

**Files:**
- Create: `src/hats/ordering.ts`
- Test: `src/hats/ordering.test.ts`

**Interfaces:**
- Consumes: `Hat`, `ProblemCategory` from `src/hats/types.ts`
- Produces: `categorizeProblem(problemStatement: string): ProblemCategory`, `getHatOrder(category: ProblemCategory): Hat[]`

- [ ] **Step 1: Write the failing test**

Create `src/hats/ordering.test.ts`:

```typescript
import { describe, it, expect } from 'vitest';
import { categorizeProblem, getHatOrder } from './ordering.js';

describe('categorizeProblem', () => {
  it('detects risk category', () => {
    expect(categorizeProblem('How do we handle the security vulnerability?')).toBe('risk');
  });

  it('detects creative category', () => {
    expect(categorizeProblem('Let\'s brainstorm new ideas for the design')).toBe('creative');
  });

  it('detects analytical category', () => {
    expect(categorizeProblem('We need to optimize the database performance')).toBe('analytical');
  });

  it('detects interpersonal category', () => {
    expect(categorizeProblem('The team has a conflict about adoption')).toBe('interpersonal');
  });

  it('falls through to default when no keywords match', () => {
    expect(categorizeProblem('What should we do about lunch?')).toBe('default');
  });

  it('is case-insensitive', () => {
    expect(categorizeProblem('RISK of FAILURE is high')).toBe('risk');
  });

  it('highest keyword count wins', () => {
    expect(categorizeProblem('analyze and optimize the performance data')).toBe('analytical');
  });

  it('ties fall through to default', () => {
    expect(categorizeProblem('risk and design')).toBe('default');
  });
});

describe('getHatOrder', () => {
  it('returns correct order for risk', () => {
    expect(getHatOrder('risk')).toEqual(['black', 'white', 'red', 'yellow', 'green', 'blue']);
  });

  it('returns correct order for creative', () => {
    expect(getHatOrder('creative')).toEqual(['green', 'red', 'yellow', 'white', 'black', 'blue']);
  });

  it('returns correct order for analytical', () => {
    expect(getHatOrder('analytical')).toEqual(['white', 'black', 'red', 'green', 'yellow', 'blue']);
  });

  it('returns correct order for interpersonal', () => {
    expect(getHatOrder('interpersonal')).toEqual(['red', 'white', 'black', 'yellow', 'green', 'blue']);
  });

  it('returns correct order for default', () => {
    expect(getHatOrder('default')).toEqual(['blue', 'white', 'red', 'green', 'black', 'yellow']);
  });

  it('every order contains all 6 hats exactly once', () => {
    const categories = ['risk', 'creative', 'analytical', 'interpersonal', 'default'] as const;
    for (const cat of categories) {
      const order = getHatOrder(cat);
      expect(order.length).toBe(6);
      expect(new Set(order).size).toBe(6);
    }
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/hats/ordering.test.ts`
Expected: FAIL — module not found

- [ ] **Step 3: Write ordering implementation**

Create `src/hats/ordering.ts`:

```typescript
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
  const tokenSet = new Set(tokens);

  let bestCategory: ProblemCategory = 'default';
  let bestCount = 0;
  let tied = false;

  for (const [category, keywords] of Object.entries(CATEGORY_KEYWORDS)) {
    const count = keywords.filter(kw => tokenSet.has(kw)).length;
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
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/hats/ordering.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/hats/ordering.ts src/hats/ordering.test.ts
git commit -m "feat: problem categorization and dynamic hat ordering"
```

---

### Task 4: Tokenization + Contrast Detection

**Files:**
- Create: `src/engine/contrast.ts`
- Test: `src/engine/contrast.test.ts`

**Interfaces:**
- Consumes: `Hat` from `src/hats/types.ts`
- Produces: `tokenize(text: string, domainTerms: Set<string>): Set<string>`, `jaccardSimilarity(a: Set<string>, b: Set<string>): number`, `getSimilarityThreshold(hatA: Hat, hatB: Hat): number`, `getPushbackTemplate(currentHat: Hat, similarHat: Hat): string`

- [ ] **Step 1: Write the failing test**

Create `src/engine/contrast.test.ts`:

```typescript
import { describe, it, expect } from 'vitest';
import { tokenize, jaccardSimilarity, getSimilarityThreshold, getPushbackTemplate } from './contrast.js';

describe('tokenize', () => {
  it('lowercases and splits on whitespace/punctuation', () => {
    const result = tokenize('Hello, World! This is a Test.', new Set());
    expect(result.has('hello')).toBe(true);
    expect(result.has('world')).toBe(true);
    expect(result.has('test')).toBe(true);
  });

  it('removes stop words', () => {
    const result = tokenize('this is a very important thing', new Set());
    expect(result.has('this')).toBe(false);
    expect(result.has('is')).toBe(false);
    expect(result.has('a')).toBe(false);
    expect(result.has('important')).toBe(true);
    expect(result.has('thing')).toBe(true);
  });

  it('removes domain terms', () => {
    const domainTerms = new Set(['authentication', 'api']);
    const result = tokenize('The authentication API needs better security', domainTerms);
    expect(result.has('authentication')).toBe(false);
    expect(result.has('api')).toBe(false);
    expect(result.has('security')).toBe(true);
  });

  it('returns empty set for all-stop-word input', () => {
    const result = tokenize('the is a an', new Set());
    expect(result.size).toBe(0);
  });
});

describe('jaccardSimilarity', () => {
  it('returns 1 for identical sets', () => {
    const a = new Set(['hello', 'world']);
    expect(jaccardSimilarity(a, a)).toBe(1);
  });

  it('returns 0 for disjoint sets', () => {
    const a = new Set(['hello', 'world']);
    const b = new Set(['foo', 'bar']);
    expect(jaccardSimilarity(a, b)).toBe(0);
  });

  it('returns correct value for partial overlap', () => {
    const a = new Set(['a', 'b', 'c']);
    const b = new Set(['b', 'c', 'd']);
    // intersection: {b, c} = 2, union: {a, b, c, d} = 4
    expect(jaccardSimilarity(a, b)).toBeCloseTo(0.5);
  });

  it('returns 0 for two empty sets', () => {
    expect(jaccardSimilarity(new Set(), new Set())).toBe(0);
  });

  it('returns 0 when one set is empty', () => {
    expect(jaccardSimilarity(new Set(['a']), new Set())).toBe(0);
  });
});

describe('getSimilarityThreshold', () => {
  it('returns 0.50 for White-Black pair', () => {
    expect(getSimilarityThreshold('white', 'black')).toBe(0.50);
    expect(getSimilarityThreshold('black', 'white')).toBe(0.50);
  });

  it('returns 0.50 for Red-Black pair', () => {
    expect(getSimilarityThreshold('red', 'black')).toBe(0.50);
  });

  it('returns 0.35 for White-Red pair', () => {
    expect(getSimilarityThreshold('white', 'red')).toBe(0.35);
  });

  it('returns 0.30 for Green paired with anything', () => {
    expect(getSimilarityThreshold('green', 'white')).toBe(0.30);
    expect(getSimilarityThreshold('green', 'red')).toBe(0.30);
    expect(getSimilarityThreshold('yellow', 'green')).toBe(0.30);
  });

  it('returns 0.40 for unlisted pairs', () => {
    expect(getSimilarityThreshold('yellow', 'red')).toBe(0.40);
    expect(getSimilarityThreshold('blue', 'yellow')).toBe(0.40);
  });
});

describe('getPushbackTemplate', () => {
  it('returns specific template for White-Red', () => {
    const result = getPushbackTemplate('red', 'white');
    expect(result).toContain('feels');
  });

  it('returns specific template for Green-White', () => {
    const result = getPushbackTemplate('green', 'white');
    expect(result).toContain('creative');
  });

  it('returns generic template for unlisted pairs', () => {
    const result = getPushbackTemplate('yellow', 'blue');
    expect(result).toContain('yellow');
    expect(result).toContain('blue');
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/engine/contrast.test.ts`
Expected: FAIL — module not found

- [ ] **Step 3: Write contrast detection implementation**

Create `src/engine/contrast.ts`:

```typescript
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
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/engine/contrast.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/engine/contrast.ts src/engine/contrast.test.ts
git commit -m "feat: tokenization, Jaccard similarity, and contrast detection"
```

---

### Task 5: Provocation Engine

**Files:**
- Create: `src/engine/provocation.ts`
- Test: `src/engine/provocation.test.ts`

**Interfaces:**
- Consumes: `Hat`, `HatDefinition` from `src/hats/types.ts`; `getHatDefinition()` from `src/hats/definitions.ts`
- Produces: `selectProvocation(hat: Hat, usedProvocations: string[], isFirstPosition: boolean): string`

- [ ] **Step 1: Write the failing test**

Create `src/engine/provocation.test.ts`:

```typescript
import { describe, it, expect } from 'vitest';
import { selectProvocation, EXHAUSTION_MESSAGE } from './provocation.js';
import { getHatDefinition } from '../hats/definitions.js';

describe('selectProvocation', () => {
  it('returns a provocation from the hat bank', () => {
    const result = selectProvocation('white', [], false);
    const def = getHatDefinition('white');
    expect(def.provocations).toContain(result);
  });

  it('does not return a previously used provocation', () => {
    const def = getHatDefinition('white');
    const used = def.provocations.slice(0, 5);
    const result = selectProvocation('white', used, false);
    expect(used).not.toContain(result);
    expect(def.provocations).toContain(result);
  });

  it('returns exhaustion message when all provocations are used', () => {
    const def = getHatDefinition('white');
    const allUsed = [...def.provocations];
    const result = selectProvocation('white', allUsed, false);
    expect(result).toBe(EXHAUSTION_MESSAGE);
  });

  it('selects from framing provocations for blue at first position', () => {
    const def = getHatDefinition('blue');
    const result = selectProvocation('blue', [], true);
    expect(def.framingProvocations!).toContain(result);
  });

  it('selects from standard provocations for blue at non-first position', () => {
    const def = getHatDefinition('blue');
    const result = selectProvocation('blue', [], false);
    expect(def.provocations).toContain(result);
  });

  it('handles exhaustion of framing provocations for blue', () => {
    const def = getHatDefinition('blue');
    const allUsed = [...def.framingProvocations!];
    const result = selectProvocation('blue', allUsed, true);
    expect(result).toBe(EXHAUSTION_MESSAGE);
  });

  it('non-blue hats ignore isFirstPosition', () => {
    const def = getHatDefinition('red');
    const result = selectProvocation('red', [], true);
    expect(def.provocations).toContain(result);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/engine/provocation.test.ts`
Expected: FAIL — module not found

- [ ] **Step 3: Write provocation engine implementation**

Create `src/engine/provocation.ts`:

```typescript
import type { Hat } from '../hats/types.js';
import { getHatDefinition } from '../hats/definitions.js';

export const EXHAUSTION_MESSAGE = "You've heard every prompt I have for this perspective. Try approaching it from a completely different angle than anything you've said so far.";

export function selectProvocation(hat: Hat, usedProvocations: string[], isFirstPosition: boolean): string {
  const def = getHatDefinition(hat);

  const bank = (hat === 'blue' && isFirstPosition && def.framingProvocations)
    ? def.framingProvocations
    : def.provocations;

  const usedSet = new Set(usedProvocations);
  const available = bank.filter(p => !usedSet.has(p));

  if (available.length === 0) {
    return EXHAUSTION_MESSAGE;
  }

  const index = Math.floor(Math.random() * available.length);
  return available[index];
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/engine/provocation.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/engine/provocation.ts src/engine/provocation.test.ts
git commit -m "feat: provocation selection engine with exhaustion handling"
```

---

### Task 6: Tension Mapping

**Files:**
- Create: `src/engine/tension.ts`
- Test: `src/engine/tension.test.ts`

**Interfaces:**
- Consumes: `Hat`, `TensionPair` from `src/hats/types.ts`
- Produces: `computeTensions(similarities: Map<string, number>): TensionPair[]`, `getSynthesisChallenge(tensions: TensionPair[]): string`

- [ ] **Step 1: Write the failing test**

Create `src/engine/tension.test.ts`:

```typescript
import { describe, it, expect } from 'vitest';
import { computeTensions, getSynthesisChallenge } from './tension.js';

describe('computeTensions', () => {
  it('returns top 3 most divergent pairs', () => {
    const similarities = new Map<string, number>([
      ['white:red', 0.10],
      ['white:black', 0.45],
      ['white:yellow', 0.30],
      ['white:green', 0.05],
      ['white:blue', 0.25],
      ['red:black', 0.40],
      ['red:yellow', 0.35],
      ['red:green', 0.15],
      ['red:blue', 0.20],
      ['black:yellow', 0.50],
      ['black:green', 0.08],
      ['black:blue', 0.38],
      ['yellow:green', 0.22],
      ['yellow:blue', 0.42],
      ['green:blue', 0.12],
    ]);

    const tensions = computeTensions(similarities);
    expect(tensions.length).toBe(3);
    // Most divergent = lowest similarity
    expect(tensions[0].similarity).toBeLessThanOrEqual(tensions[1].similarity);
    expect(tensions[1].similarity).toBeLessThanOrEqual(tensions[2].similarity);
    expect(tensions[0].similarity).toBe(0.05); // white:green
  });

  it('returns fewer than 3 if fewer pairs exist', () => {
    const similarities = new Map<string, number>([
      ['white:red', 0.20],
    ]);
    const tensions = computeTensions(similarities);
    expect(tensions.length).toBe(1);
  });

  it('each tension has a non-empty challenge string', () => {
    const similarities = new Map<string, number>([
      ['white:red', 0.10],
      ['white:black', 0.45],
      ['red:black', 0.30],
    ]);
    const tensions = computeTensions(similarities);
    for (const t of tensions) {
      expect(t.challenge.length).toBeGreaterThan(0);
      expect(t.challenge).toContain(t.hatA);
      expect(t.challenge).toContain(t.hatB);
    }
  });
});

describe('getSynthesisChallenge', () => {
  it('returns a challenge that references the tension pairs', () => {
    const tensions = [
      { hatA: 'white' as const, hatB: 'green' as const, similarity: 0.05, challenge: 'test' },
      { hatA: 'red' as const, hatB: 'black' as const, similarity: 0.10, challenge: 'test' },
    ];
    const result = getSynthesisChallenge(tensions);
    expect(result.length).toBeGreaterThan(0);
  });

  it('returns empty string for no tensions', () => {
    expect(getSynthesisChallenge([])).toBe('');
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/engine/tension.test.ts`
Expected: FAIL — module not found

- [ ] **Step 3: Write tension mapping implementation**

Create `src/engine/tension.ts`:

```typescript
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
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/engine/tension.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/engine/tension.ts src/engine/tension.test.ts
git commit -m "feat: tension mapping with top-3 divergent pair selection"
```

---

### Task 7: Session Manager

**Files:**
- Create: `src/session.ts`
- Test: `src/session.test.ts`

**Interfaces:**
- Consumes: `Hat`, `ProblemCategory`, `Session` from `src/hats/types.ts`
- Produces: `SessionManager` class with `create(problemStatement, category, hatOrder): Session`, `get(sessionId): Session | null`, `cleanup(): void`

- [ ] **Step 1: Write the failing test**

Create `src/session.test.ts`:

```typescript
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { SessionManager } from './session.js';
import type { Hat } from './hats/types.js';

describe('SessionManager', () => {
  let manager: SessionManager;
  const hatOrder: Hat[] = ['white', 'black', 'red', 'green', 'yellow', 'blue'];

  beforeEach(() => {
    manager = new SessionManager(3600000); // 1 hour TTL
  });

  it('creates a session with correct initial state', () => {
    const session = manager.create('test problem', 'analytical', hatOrder);
    expect(session.id).toBeTruthy();
    expect(session.problemStatement).toBe('test problem');
    expect(session.problemCategory).toBe('analytical');
    expect(session.hatOrder).toEqual(hatOrder);
    expect(session.currentHatIndex).toBe(0);
    expect(session.status).toBe('in_progress');
    expect(session.activeChallenge).toBeNull();
    expect(session.synthesis).toBeNull();
    expect(session.thoughts.size).toBe(0);
    expect(session.provocationsUsed.size).toBe(0);
    expect(session.wordSets.size).toBe(0);
    expect(session.similarities.size).toBe(0);
    expect(session.tensions.length).toBe(0);
  });

  it('retrieves a session by id', () => {
    const session = manager.create('test', 'default', hatOrder);
    const retrieved = manager.get(session.id);
    expect(retrieved).toBe(session);
  });

  it('returns null for unknown session id', () => {
    expect(manager.get('nonexistent')).toBeNull();
  });

  it('returns null for expired session', () => {
    const shortTtl = new SessionManager(0);
    const session = shortTtl.create('test', 'default', hatOrder);
    expect(shortTtl.get(session.id)).toBeNull();
  });

  it('cleanup removes expired sessions', () => {
    const shortTtl = new SessionManager(0);
    shortTtl.create('test1', 'default', hatOrder);
    shortTtl.create('test2', 'default', hatOrder);
    shortTtl.cleanup();
    // After cleanup, all sessions should be gone
    expect(shortTtl.get('any')).toBeNull();
  });

  it('generates unique ids for each session', () => {
    const s1 = manager.create('test1', 'default', hatOrder);
    const s2 = manager.create('test2', 'default', hatOrder);
    expect(s1.id).not.toBe(s2.id);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/session.test.ts`
Expected: FAIL — module not found

- [ ] **Step 3: Write session manager implementation**

Create `src/session.ts`:

```typescript
import { v4 as uuidv4 } from 'uuid';
import type { Hat, ProblemCategory, Session } from './hats/types.js';

export class SessionManager {
  private sessions = new Map<string, Session>();
  private ttlMs: number;

  constructor(ttlMs: number = 3600000) {
    this.ttlMs = ttlMs;
  }

  create(problemStatement: string, category: ProblemCategory, hatOrder: Hat[]): Session {
    const session: Session = {
      id: uuidv4(),
      problemStatement,
      problemCategory: category,
      hatOrder: [...hatOrder],
      currentHatIndex: 0,
      thoughts: new Map(),
      provocationsUsed: new Map(),
      activeChallenge: null,
      wordSets: new Map(),
      similarities: new Map(),
      tensions: [],
      synthesis: null,
      status: 'in_progress',
      createdAt: new Date(),
    };
    this.sessions.set(session.id, session);
    return session;
  }

  get(sessionId: string): Session | null {
    const session = this.sessions.get(sessionId);
    if (!session) return null;
    if (Date.now() - session.createdAt.getTime() > this.ttlMs) {
      this.sessions.delete(sessionId);
      return null;
    }
    return session;
  }

  cleanup(): void {
    const now = Date.now();
    for (const [id, session] of this.sessions) {
      if (now - session.createdAt.getTime() > this.ttlMs) {
        this.sessions.delete(id);
      }
    }
  }
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/session.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/session.ts src/session.test.ts
git commit -m "feat: session manager with TTL-based expiry"
```

---

### Task 8: Tool Handler — All 5 Actions

**Files:**
- Create: `src/tool.ts`
- Test: `src/tool.test.ts`

**Interfaces:**
- Consumes: all types from `src/hats/types.ts`, `categorizeProblem` and `getHatOrder` from `src/hats/ordering.ts`, `getHatDefinition` from `src/hats/definitions.ts`, `tokenize`, `jaccardSimilarity`, `getSimilarityThreshold`, `getPushbackTemplate` from `src/engine/contrast.ts`, `selectProvocation`, `EXHAUSTION_MESSAGE` from `src/engine/provocation.ts`, `computeTensions`, `getSynthesisChallenge` from `src/engine/tension.ts`, `SessionManager` from `src/session.ts`
- Produces: `handleToolCall(input: ToolInput, sessionManager: SessionManager): ToolResponse`

- [ ] **Step 1: Write failing tests for input validation**

Create `src/tool.test.ts`:

```typescript
import { describe, it, expect, beforeEach } from 'vitest';
import { handleToolCall } from './tool.js';
import { SessionManager } from './session.js';
import type { ToolInput, ErrorResponse, SuccessResponse } from './hats/types.js';

function isError(r: any): r is ErrorResponse { return r.error === true; }
function isSuccess(r: any): r is SuccessResponse { return !('error' in r); }

describe('handleToolCall', () => {
  let sm: SessionManager;

  beforeEach(() => {
    sm = new SessionManager();
  });

  describe('input validation', () => {
    it('rejects missing action', () => {
      const r = handleToolCall({} as ToolInput, sm);
      expect(isError(r)).toBe(true);
      if (isError(r)) expect(r.code).toBe('INVALID_ACTION');
    });

    it('rejects start with empty problemStatement', () => {
      const r = handleToolCall({ action: 'start', problemStatement: '  ' }, sm);
      expect(isError(r)).toBe(true);
      if (isError(r)) expect(r.code).toBe('INVALID_ACTION');
    });

    it('rejects think with missing sessionId', () => {
      const r = handleToolCall({ action: 'think', thought: 'hello' }, sm);
      expect(isError(r)).toBe(true);
      if (isError(r)) expect(r.code).toBe('INVALID_ACTION');
    });

    it('rejects unknown sessionId', () => {
      const r = handleToolCall({ action: 'think', sessionId: 'fake', thought: 'hello' }, sm);
      expect(isError(r)).toBe(true);
      if (isError(r)) expect(r.code).toBe('SESSION_NOT_FOUND');
    });
  });

  describe('start action', () => {
    it('creates a session and returns first hat', () => {
      const r = handleToolCall({ action: 'start', problemStatement: 'How do we optimize performance?' }, sm);
      expect(isSuccess(r)).toBe(true);
      if (isSuccess(r)) {
        expect(r.sessionId).toBeTruthy();
        expect(r.currentHat).toBeTruthy();
        expect(r.status).toBe('in_progress');
        expect(r.challenge).toBeTruthy();
        expect(r.pushback).toBe(false);
      }
    });
  });

  describe('think action', () => {
    function startSession(problem = 'How do we optimize performance?'): string {
      const r = handleToolCall({ action: 'start', problemStatement: problem }, sm);
      if (isSuccess(r)) return r.sessionId;
      throw new Error('start failed');
    }

    it('accepts a valid thought and advances to next hat', () => {
      const sessionId = startSession();
      const r = handleToolCall({
        action: 'think', sessionId,
        thought: 'The key facts are that our database queries are slow and we have no caching layer. We know the P95 latency is 800ms. We are assuming the bottleneck is the database but have not profiled the application layer.',
      }, sm);
      expect(isSuccess(r)).toBe(true);
      if (isSuccess(r)) {
        expect(r.pushback).toBe(false);
        expect(r.status).toBe('in_progress');
      }
    });

    it('pushes back on too-short response', () => {
      const sessionId = startSession();
      const r = handleToolCall({ action: 'think', sessionId, thought: 'yes' }, sm);
      expect(isSuccess(r)).toBe(true);
      if (isSuccess(r)) {
        expect(r.pushback).toBe(true);
      }
    });

    it('completes all hats and reaches ready_to_synthesize', () => {
      const sessionId = startSession();
      const longThought = 'This is a substantive response with enough unique words to pass both the minimum length check and the similarity check. Each hat response covers different ground with distinct vocabulary and different perspectives on the optimization challenge. ';
      for (let i = 0; i < 6; i++) {
        const suffix = ['facts and data analysis', 'gut feeling and instinct', 'risks and dangers', 'opportunities and upside', 'wild creative ideas', 'meta process reflection'][i];
        const r = handleToolCall({
          action: 'think', sessionId,
          thought: longThought + suffix + ' ' + `unique-token-hat-${i}-${Date.now()}`,
        }, sm);
        expect(isSuccess(r)).toBe(true);
      }
      const session = sm.get(sessionId);
      expect(session?.status).toBe('ready_to_synthesize');
    });
  });

  describe('revisit action', () => {
    function completeOneHat(): { sessionId: string; completedHat: string } {
      const r1 = handleToolCall({ action: 'start', problemStatement: 'optimize performance data analysis' }, sm);
      if (!isSuccess(r1)) throw new Error('start failed');
      const completedHat = r1.currentHat!;
      const r2 = handleToolCall({
        action: 'think', sessionId: r1.sessionId,
        thought: 'This is a substantive analysis with enough distinct words covering performance optimization bottlenecks and measurement strategies for the data pipeline.',
      }, sm);
      if (!isSuccess(r2)) throw new Error('think failed');
      return { sessionId: r1.sessionId, completedHat };
    }

    it('accepts revisit of a completed hat', () => {
      const { sessionId, completedHat } = completeOneHat();
      const r = handleToolCall({
        action: 'revisit', sessionId, hat: completedHat,
        newInsight: 'Actually I realized there is more to consider about caching.',
      }, sm);
      expect(isSuccess(r)).toBe(true);
      if (isSuccess(r)) expect(r.pushback).toBe(false);
    });

    it('rejects revisit of a hat that is not completed', () => {
      const r1 = handleToolCall({ action: 'start', problemStatement: 'test problem statement here' }, sm);
      if (!isSuccess(r1)) throw new Error('start failed');
      const r = handleToolCall({
        action: 'revisit', sessionId: r1.sessionId, hat: 'blue',
        newInsight: 'test',
      }, sm);
      expect(isError(r)).toBe(true);
      if (isError(r)) expect(r.code).toBe('INVALID_HAT');
    });
  });

  describe('synthesize action', () => {
    it('rejects synthesize when hats are not complete', () => {
      const r1 = handleToolCall({ action: 'start', problemStatement: 'test problem' }, sm);
      if (!isSuccess(r1)) throw new Error('start failed');
      const r = handleToolCall({ action: 'synthesize', sessionId: r1.sessionId }, sm);
      expect(isError(r)).toBe(true);
      if (isError(r)) expect(r.code).toBe('INVALID_ACTION');
    });
  });

  describe('complete action', () => {
    it('rejects complete before synthesize', () => {
      const r1 = handleToolCall({ action: 'start', problemStatement: 'test problem' }, sm);
      if (!isSuccess(r1)) throw new Error('start failed');
      const r = handleToolCall({
        action: 'complete', sessionId: r1.sessionId,
        synthesis: 'my synthesis',
      }, sm);
      expect(isError(r)).toBe(true);
      if (isError(r)) expect(r.code).toBe('INVALID_ACTION');
    });
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/tool.test.ts`
Expected: FAIL — module not found

- [ ] **Step 3: Write tool handler implementation**

Create `src/tool.ts`:

```typescript
import type {
  Hat, ToolInput, ToolResponse, SuccessResponse, ErrorResponse,
  HatStatus, SessionSummary, Session,
} from './hats/types.js';
import { ALL_HATS, isValidHat, isValidAction } from './hats/types.js';
import { getHatDefinition } from './hats/definitions.js';
import { categorizeProblem, getHatOrder } from './hats/ordering.js';
import { tokenize, jaccardSimilarity, getSimilarityThreshold, getPushbackTemplate } from './engine/contrast.js';
import { selectProvocation, EXHAUSTION_MESSAGE } from './engine/provocation.js';
import { computeTensions, getSynthesisChallenge } from './engine/tension.js';
import { SessionManager } from './session.js';

const TRANSITION_PROMPT = 'All perspectives explored. Call synthesize to see where they diverge.';

function makeError(code: ErrorResponse['code'], message: string): ErrorResponse {
  return { error: true, code, message };
}

function buildHatProgress(session: Session): Record<string, HatStatus> {
  const progress: Record<string, HatStatus> = {};
  for (const hat of ALL_HATS) {
    if (session.thoughts.has(hat)) {
      progress[hat] = 'completed';
    } else if (session.hatOrder[session.currentHatIndex] === hat && session.status === 'in_progress') {
      progress[hat] = 'in_progress';
    } else {
      progress[hat] = 'pending';
    }
  }
  return progress;
}

function buildSuccessResponse(session: Session, overrides: Partial<SuccessResponse> = {}): SuccessResponse {
  return {
    sessionId: session.id,
    currentHat: session.status === 'in_progress' ? session.hatOrder[session.currentHatIndex] : null,
    hatProgress: buildHatProgress(session),
    challenge: session.activeChallenge,
    pushback: false,
    status: session.status,
    ...overrides,
  };
}

function getDomainTerms(problemStatement: string): Set<string> {
  return tokenize(problemStatement, new Set());
}

function validateNonEmpty(value: string | undefined, fieldName: string): string | ErrorResponse {
  if (!value || value.trim().length === 0) {
    return makeError('INVALID_ACTION', `${fieldName} is required and must be non-empty.`);
  }
  return value.trim();
}

function handleStart(input: ToolInput, sm: SessionManager): ToolResponse {
  const ps = validateNonEmpty(input.problemStatement, 'problemStatement');
  if (typeof ps !== 'string') return ps;

  const category = categorizeProblem(ps);
  const hatOrder = getHatOrder(category);
  const session = sm.create(ps, category, hatOrder);

  const firstHat = hatOrder[0];
  const isFirstPosition = true;
  const provocation = selectProvocation(firstHat, [], firstHat === 'blue' && isFirstPosition);
  session.provocationsUsed.set(firstHat, [provocation]);
  session.activeChallenge = provocation;

  return buildSuccessResponse(session);
}

function handleThink(input: ToolInput, sm: SessionManager): ToolResponse {
  const sessionId = validateNonEmpty(input.sessionId, 'sessionId');
  if (typeof sessionId !== 'string') return sessionId;
  const thought = validateNonEmpty(input.thought, 'thought');
  if (typeof thought !== 'string') return thought;

  const session = sm.get(sessionId);
  if (!session) return makeError('SESSION_NOT_FOUND', 'Session not found or expired.');
  if (session.status !== 'in_progress') {
    return makeError('INVALID_ACTION', `Cannot think when status is ${session.status}.`);
  }

  const currentHat = session.hatOrder[session.currentHatIndex];
  const hatDef = getHatDefinition(currentHat);
  const domainTerms = getDomainTerms(session.problemStatement);
  const wordSet = tokenize(thought, domainTerms);

  // Length check
  if (wordSet.size < hatDef.minimumTokens) {
    session.activeChallenge = hatDef.lengthPushbackMessage;
    return buildSuccessResponse(session, { pushback: true });
  }

  // Similarity check against completed hats
  for (const [completedHat, completedWords] of session.wordSets) {
    const sim = jaccardSimilarity(wordSet, completedWords);
    const threshold = getSimilarityThreshold(currentHat, completedHat);
    if (sim > threshold) {
      const template = getPushbackTemplate(currentHat, completedHat);
      const used = session.provocationsUsed.get(currentHat) ?? [];
      const newProvocation = selectProvocation(currentHat, used, session.currentHatIndex === 0 && currentHat === 'blue');
      if (newProvocation !== EXHAUSTION_MESSAGE) {
        session.provocationsUsed.set(currentHat, [...used, newProvocation]);
      }
      const challenge = `${template}\n${newProvocation}`;
      session.activeChallenge = challenge;
      return buildSuccessResponse(session, { pushback: true });
    }
  }

  // Accepted — store everything
  const thoughts = session.thoughts.get(currentHat) ?? [];
  thoughts.push(thought);
  session.thoughts.set(currentHat, thoughts);
  session.wordSets.set(currentHat, wordSet);

  // Store pairwise similarities
  for (const [completedHat, completedWords] of session.wordSets) {
    if (completedHat === currentHat) continue;
    const key = [currentHat, completedHat].sort().join(':');
    const sim = jaccardSimilarity(wordSet, completedWords);
    session.similarities.set(key, sim);
  }

  // Advance
  session.currentHatIndex++;
  if (session.currentHatIndex >= session.hatOrder.length) {
    session.status = 'ready_to_synthesize';
    session.activeChallenge = TRANSITION_PROMPT;
    return buildSuccessResponse(session);
  }

  // Set up next hat
  const nextHat = session.hatOrder[session.currentHatIndex];
  const isFirst = session.currentHatIndex === 0;
  const provocation = selectProvocation(nextHat, [], nextHat === 'blue' && isFirst);
  const used = session.provocationsUsed.get(nextHat) ?? [];
  session.provocationsUsed.set(nextHat, [...used, provocation]);
  session.activeChallenge = provocation;

  return buildSuccessResponse(session);
}

function handleRevisit(input: ToolInput, sm: SessionManager): ToolResponse {
  const sessionId = validateNonEmpty(input.sessionId, 'sessionId');
  if (typeof sessionId !== 'string') return sessionId;
  const hatStr = validateNonEmpty(input.hat, 'hat');
  if (typeof hatStr !== 'string') return hatStr;
  const newInsight = validateNonEmpty(input.newInsight, 'newInsight');
  if (typeof newInsight !== 'string') return newInsight;

  if (!isValidHat(hatStr)) {
    return makeError('INVALID_HAT', `Unknown hat: ${hatStr}.`);
  }
  const hat: Hat = hatStr;

  const session = sm.get(sessionId);
  if (!session) return makeError('SESSION_NOT_FOUND', 'Session not found or expired.');

  if (session.status === 'synthesizing' || session.status === 'complete') {
    return makeError('INVALID_ACTION', `Cannot revisit when status is ${session.status}.`);
  }

  if (!session.thoughts.has(hat)) {
    return makeError('INVALID_HAT', `Hat ${hat} has not been completed yet.`);
  }

  // Append insight
  const thoughts = session.thoughts.get(hat)!;
  thoughts.push(newInsight);

  // Recompute word set as union of all thoughts for this hat
  const domainTerms = getDomainTerms(session.problemStatement);
  const combinedWords = new Set<string>();
  for (const t of thoughts) {
    for (const w of tokenize(t, domainTerms)) {
      combinedWords.add(w);
    }
  }
  session.wordSets.set(hat, combinedWords);

  // Recompute similarities involving this hat
  for (const [otherHat, otherWords] of session.wordSets) {
    if (otherHat === hat) continue;
    const key = [hat, otherHat].sort().join(':');
    session.similarities.set(key, jaccardSimilarity(combinedWords, otherWords));
  }

  // Replay activeChallenge — do NOT generate a new one
  return buildSuccessResponse(session);
}

function handleSynthesize(input: ToolInput, sm: SessionManager): ToolResponse {
  const sessionId = validateNonEmpty(input.sessionId, 'sessionId');
  if (typeof sessionId !== 'string') return sessionId;

  const session = sm.get(sessionId);
  if (!session) return makeError('SESSION_NOT_FOUND', 'Session not found or expired.');

  if (session.status !== 'ready_to_synthesize') {
    return makeError('INVALID_ACTION', `Cannot synthesize when status is ${session.status}.`);
  }

  const tensions = computeTensions(session.similarities);
  session.tensions = tensions;
  session.status = 'synthesizing';

  const challenge = getSynthesisChallenge(tensions);
  session.activeChallenge = challenge;

  return buildSuccessResponse(session, { tensions, challenge });
}

function handleComplete(input: ToolInput, sm: SessionManager): ToolResponse {
  const sessionId = validateNonEmpty(input.sessionId, 'sessionId');
  if (typeof sessionId !== 'string') return sessionId;
  const synthesis = validateNonEmpty(input.synthesis, 'synthesis');
  if (typeof synthesis !== 'string') return synthesis;

  const session = sm.get(sessionId);
  if (!session) return makeError('SESSION_NOT_FOUND', 'Session not found or expired.');

  if (session.status !== 'synthesizing') {
    return makeError('INVALID_ACTION', `Cannot complete when status is ${session.status}.`);
  }

  session.synthesis = synthesis;
  session.status = 'complete';
  session.activeChallenge = null;

  const thoughtsRecord: Record<string, string[]> = {};
  const provsRecord: Record<string, string[]> = {};
  for (const hat of ALL_HATS) {
    thoughtsRecord[hat] = session.thoughts.get(hat) ?? [];
    provsRecord[hat] = session.provocationsUsed.get(hat) ?? [];
  }

  const summary: SessionSummary = {
    problemStatement: session.problemStatement,
    problemCategory: session.problemCategory,
    hatOrder: session.hatOrder,
    thoughts: thoughtsRecord,
    provocationsUsed: provsRecord,
    tensions: session.tensions,
    synthesis,
  };

  return buildSuccessResponse(session, { summary, challenge: null });
}

export function handleToolCall(input: ToolInput, sm: SessionManager): ToolResponse {
  if (!input.action || !isValidAction(input.action)) {
    return makeError('INVALID_ACTION', `Invalid or missing action: ${input.action}.`);
  }

  switch (input.action) {
    case 'start': return handleStart(input, sm);
    case 'think': return handleThink(input, sm);
    case 'revisit': return handleRevisit(input, sm);
    case 'synthesize': return handleSynthesize(input, sm);
    case 'complete': return handleComplete(input, sm);
  }
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/tool.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/tool.ts src/tool.test.ts
git commit -m "feat: tool handler with all 5 actions and input validation"
```

---

### Task 9: MCP Server Entry Point + Integration

**Files:**
- Create: `src/index.ts`
- Test: `src/index.test.ts`

**Interfaces:**
- Consumes: `handleToolCall` from `src/tool.ts`, `SessionManager` from `src/session.ts`, `@modelcontextprotocol/sdk`
- Produces: runnable MCP server binary

- [ ] **Step 1: Write the failing integration test**

Create `src/index.test.ts`:

```typescript
import { describe, it, expect, beforeEach } from 'vitest';
import { handleToolCall } from './tool.js';
import { SessionManager } from './session.js';
import type { SuccessResponse, ErrorResponse } from './hats/types.js';

function isError(r: any): r is ErrorResponse { return r.error === true; }
function isSuccess(r: any): r is SuccessResponse { return !('error' in r); }

describe('full session lifecycle', () => {
  let sm: SessionManager;

  beforeEach(() => {
    sm = new SessionManager();
  });

  it('completes a full start → think×6 → synthesize → complete lifecycle', () => {
    // Start
    const r1 = handleToolCall({ action: 'start', problemStatement: 'How should we redesign the authentication system for better security and user experience?' }, sm);
    expect(isSuccess(r1)).toBe(true);
    if (!isSuccess(r1)) return;
    expect(r1.status).toBe('in_progress');
    expect(r1.currentHat).toBeTruthy();
    expect(r1.challenge).toBeTruthy();

    const sessionId = r1.sessionId;

    // Think through all 6 hats
    const hatThoughts = [
      'The current system uses session cookies with a 24-hour expiry. We have 50,000 daily active users. Multi-factor authentication is not implemented. OAuth2 is available but adoption is only 15%. Password reset flow averages 3 minutes completion time.',
      'Something feels fundamentally wrong about adding more complexity to authentication. Users already hate logging in. My gut says we should be removing steps not adding them. The whole approach feels backwards.',
      'If we implement biometric auth and the fingerprint reader fails, users are completely locked out. Social login dependency on third parties means their outage becomes our outage. Storing biometric templates creates a massive liability if breached.',
      'If we nail passwordless auth, we eliminate the entire category of credential stuffing attacks. Customer support tickets for password resets drop to zero. We could become a case study for modern auth done right.',
      'What if users authenticated through their behavior patterns instead of explicit credentials? Like a building that recognizes you by your walking gait. Or what if authentication was continuous rather than a single gate?',
      'Looking back at all perspectives, the strongest tension is between wanting simplicity and needing security. The creative idea about behavioral patterns actually addresses both. We have been framing this as security vs usability when it might be neither.',
    ];

    for (const thought of hatThoughts) {
      const r = handleToolCall({ action: 'think', sessionId, thought }, sm);
      expect(isSuccess(r)).toBe(true);
      if (isSuccess(r)) expect(r.pushback).toBe(false);
    }

    // Verify ready_to_synthesize
    const session = sm.get(sessionId);
    expect(session?.status).toBe('ready_to_synthesize');

    // Synthesize
    const rSynth = handleToolCall({ action: 'synthesize', sessionId }, sm);
    expect(isSuccess(rSynth)).toBe(true);
    if (isSuccess(rSynth)) {
      expect(rSynth.status).toBe('synthesizing');
      expect(rSynth.tensions).toBeDefined();
      expect(rSynth.tensions!.length).toBeGreaterThan(0);
      expect(rSynth.tensions!.length).toBeLessThanOrEqual(3);
      expect(rSynth.challenge).toBeTruthy();
    }

    // Complete
    const rComplete = handleToolCall({
      action: 'complete', sessionId,
      synthesis: 'The solution is a layered adaptive authentication system that uses behavioral biometrics as a continuous passive layer, with explicit multi-factor only triggered when behavior anomalies are detected. This resolves the security-simplicity tension by making strong security invisible in the common case.',
    }, sm);
    expect(isSuccess(rComplete)).toBe(true);
    if (isSuccess(rComplete)) {
      expect(rComplete.status).toBe('complete');
      expect(rComplete.challenge).toBeNull();
      expect(rComplete.summary).toBeDefined();
      expect(rComplete.summary!.synthesis).toBeTruthy();
      expect(rComplete.summary!.tensions.length).toBeGreaterThan(0);
      expect(Object.keys(rComplete.summary!.thoughts).length).toBe(6);
    }
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/index.test.ts`
Expected: FAIL (may pass if tool.ts works — this is the integration verification)

- [ ] **Step 3: Write MCP server entry point**

Create `src/index.ts`:

```typescript
#!/usr/bin/env node

import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { handleToolCall } from './tool.js';
import { SessionManager } from './session.js';
import type { ToolInput } from './hats/types.js';

const sessionManager = new SessionManager();

// Cleanup expired sessions every 10 minutes
setInterval(() => sessionManager.cleanup(), 600000);

const server = new McpServer({
  name: 'out-the-box-thinking',
  version: '0.1.0',
});

server.tool(
  'outOfTheBoxThinking',
  'Forces lateral/creative reasoning using Six Thinking Hats. Actions: start (submit problem), think (respond under current hat), revisit (re-examine completed hat), synthesize (get tension analysis), complete (submit final synthesis).',
  {
    action: z.enum(['start', 'think', 'revisit', 'synthesize', 'complete']),
    problemStatement: z.string().optional(),
    sessionId: z.string().optional(),
    thought: z.string().optional(),
    hat: z.string().optional(),
    newInsight: z.string().optional(),
    synthesis: z.string().optional(),
  },
  async (args) => {
    const input: ToolInput = {
      action: args.action,
      problemStatement: args.problemStatement,
      sessionId: args.sessionId,
      thought: args.thought,
      hat: args.hat,
      newInsight: args.newInsight,
      synthesis: args.synthesis,
    };

    const result = handleToolCall(input, sessionManager);

    return {
      content: [{ type: 'text' as const, text: JSON.stringify(result, null, 2) }],
    };
  },
);

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch(console.error);
```

Note: `@modelcontextprotocol/sdk` includes `zod` as a dependency, so no extra install needed for `z`.

- [ ] **Step 4: Run all tests**

Run: `npx vitest run`
Expected: ALL PASS

- [ ] **Step 5: Build and verify**

Run: `npx tsc`
Expected: No errors

Run: `node dist/index.js --help` (will hang on stdio — Ctrl+C to verify it starts)

- [ ] **Step 6: Commit**

```bash
git add src/index.ts src/index.test.ts
git commit -m "feat: MCP server entry point with full lifecycle integration test"
```

---

## Post-Implementation

After all tasks are complete:

1. Run the full test suite: `npx vitest run`
2. Build: `npx tsc`
3. Test locally in Claude Desktop by adding to MCP config:
```json
{
  "mcpServers": {
    "out-the-box-thinking": {
      "command": "node",
      "args": ["<absolute-path-to>/dist/index.js"]
    }
  }
}
```
4. Verify the tool appears and can be called with `action: 'start'`
