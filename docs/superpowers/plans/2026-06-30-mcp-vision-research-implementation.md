# MCP Vision Research Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implement the full MCP vision research roadmap while preserving the core guarantee that Out-of-the-Box Thinking is deterministic, auditable reasoning scaffolding with no internal LLM calls.

**Architecture:** Ship the research in independent phases: coverage templates, evidence linkage, optional argument maps, export formats, graph-aware revisits, persistence, temporal reopen, and cross-session resources. Each phase must leave the MCP usable and tested before the next phase begins.

**Tech Stack:** TypeScript 6, Vitest 4, Zod 4, `@modelcontextprotocol/sdk` 1.29, stdio MCP server, in-memory session manager upgraded behind a storage interface.

---

## Current Baseline

The current server has one public MCP tool named `outOfTheBoxThinking` in `src/mcp.ts`. The domain logic lives in `src/tool.ts`, sessions are managed by `src/session.ts`, shared types live in `src/hats/types.ts`, and deterministic engines live under `src/engine/`.

Current lifecycle:

```text
start -> think x6 -> synthesize -> premortem -> complete
```

Current guarantees to preserve:

- No internal LLM calls.
- No server claim that facts were independently verified.
- Every new feature must be deterministic or explicitly delegated to downstream tools/resources.
- Existing `start`, `think`, `revisit`, `synthesize`, `premortem`, and `complete` behavior must keep working unless a task explicitly updates the schema and tests.

---

## Target Lifecycle

After the whole plan, the server supports this expanded lifecycle:

```text
start
  -> think/revisit until all hats complete
  -> synthesize
  -> premortem
  -> complete with claims, evidence links, and optional argument map
  -> export completed reasoning as Argdown or JSON
  -> reopen completed session with new evidence
  -> inspect aggregate stats through MCP resources
```

---

## File Map

Create:

- `src/engine/coverage.ts` - deterministic coverage templates and coverage checking.
- `src/engine/coverage.test.ts` - coverage template and checker tests.
- `src/engine/arguments.ts` - argument map validation and graph traversal helpers.
- `src/engine/arguments.test.ts` - cycle, orphan, and balance validation tests.
- `src/engine/export.ts` - Argdown and JSON export formatting.
- `src/engine/export.test.ts` - export formatting tests.
- `src/storage.ts` - `SessionStore` interface plus in-memory implementation.
- `src/storage.test.ts` - storage behavior tests.
- `src/resources.ts` - MCP resource registration for aggregate session stats.
- `src/resources.test.ts` - resource output tests through direct helpers.
- `src/reopen.ts` - deterministic helpers for reopening completed sessions.
- `src/reopen.test.ts` - reopen helper tests.

Modify:

- `src/hats/types.ts` - add coverage, evidence, argument, export, persistence, and reopen types.
- `src/session.ts` - route session persistence through `SessionStore`.
- `src/tool.ts` - integrate coverage, evidence validation, argument validation, export action, and reopen action.
- `src/mcp.ts` - expand Zod schemas and register resources.
- `src/index.ts` - register MCP resources after registering the tool.
- `src/tool.test.ts` - lifecycle and action-level coverage.
- `src/mcp.test.ts` - MCP boundary coverage.
- `src/index.test.ts` - full lifecycle coverage.
- `docs/superpowers/specs/2026-06-29-out-the-box-thinking-mcp-design.md` - update public schema after implementation.
- `.superpowers/sdd/mcp-vision-research.md` - mark implemented phases as completed after implementation.

---

## Implementation Guardrails

- Do not add calls to any LLM API.
- Do not generate confidence scores server-side.
- Do not claim the MCP verified facts.
- Do not make argument maps required in the first argument-map task.
- Do not add database dependencies in this plan; implement persistence as an interface with in-memory storage first.
- Do not hide validation failures. Return `INVALID_ACTION` or `INVALID_HAT` with concrete messages.
- Keep every task shippable on its own.

---

### Task 1: Coverage Templates Engine

**Files:**
- Create: `src/engine/coverage.ts`
- Create: `src/engine/coverage.test.ts`
- Modify: `src/hats/types.ts`

- [ ] **Step 1: Add coverage types to `src/hats/types.ts`**

Add these exported types near the other shared interfaces:

```typescript
export interface CoverageTopic {
  id: string;
  label: string;
  keywords: string[];
}

export interface CoverageResult {
  hat: Hat;
  checkedTopicIds: string[];
  coveredTopicIds: string[];
  missingTopics: CoverageTopic[];
  score: number;
  passed: boolean;
}
```

- [ ] **Step 2: Write failing tests for coverage matching**

Create `src/engine/coverage.test.ts`:

```typescript
import { describe, it, expect } from 'vitest';
import { checkCoverage, getCoverageTopics } from './coverage.js';

describe('coverage templates', () => {
  it('returns category and hat specific topics', () => {
    const topics = getCoverageTopics('risk', 'black');
    expect(topics.map(t => t.id)).toEqual(['failure_modes', 'costs', 'dependencies']);
  });

  it('passes when enough topic keywords are present', () => {
    const result = checkCoverage(
      'risk',
      'black',
      'The launch could fail through payment outages, support costs, and vendor dependency problems.',
    );

    expect(result.passed).toBe(true);
    expect(result.coveredTopicIds).toEqual(['failure_modes', 'costs', 'dependencies']);
    expect(result.missingTopics).toEqual([]);
  });

  it('reports missing topics without using LLM interpretation', () => {
    const result = checkCoverage(
      'risk',
      'black',
      'The launch could fail through payment outages and rollback gaps.',
    );

    expect(result.passed).toBe(false);
    expect(result.coveredTopicIds).toEqual(['failure_modes']);
    expect(result.missingTopics.map(t => t.id)).toEqual(['costs', 'dependencies']);
  });

  it('falls back to default category topics for unknown coverage gaps', () => {
    const topics = getCoverageTopics('default', 'blue');
    expect(topics.map(t => t.id)).toEqual(['problem_framing', 'ignored_perspectives', 'decision_process']);
  });
});
```

- [ ] **Step 3: Run the coverage tests and verify they fail**

Run: `npm test -- src/engine/coverage.test.ts`

Expected: FAIL because `src/engine/coverage.ts` does not exist.

- [ ] **Step 4: Implement `src/engine/coverage.ts`**

Create `src/engine/coverage.ts`:

```typescript
import type { CoverageResult, CoverageTopic, Hat, ProblemCategory } from '../hats/types.js';
import { filteredTokens } from './contrast.js';

const TOPICS: Record<ProblemCategory, Partial<Record<Hat, CoverageTopic[]>>> = {
  risk: {
    black: [
      { id: 'failure_modes', label: 'failure modes', keywords: ['fail', 'failure', 'outage', 'break', 'incident', 'rollback'] },
      { id: 'costs', label: 'costs', keywords: ['cost', 'budget', 'expense', 'expensive', 'support'] },
      { id: 'dependencies', label: 'dependencies', keywords: ['dependency', 'vendor', 'integration', 'upstream', 'downstream'] },
    ],
    white: [
      { id: 'current_metrics', label: 'current metrics', keywords: ['metric', 'latency', 'rate', 'count', 'baseline', 'p95'] },
      { id: 'historical_data', label: 'historical data', keywords: ['history', 'historical', 'trend', 'previous', 'past'] },
      { id: 'constraints', label: 'constraints', keywords: ['constraint', 'limit', 'requirement', 'deadline', 'policy'] },
    ],
    yellow: [
      { id: 'risk_mitigation', label: 'risk mitigation', keywords: ['mitigate', 'reduce', 'buffer', 'fallback', 'guardrail'] },
      { id: 'upside_scenarios', label: 'upside scenarios', keywords: ['benefit', 'upside', 'opportunity', 'improve', 'advantage'] },
    ],
  },
  creative: {
    green: [
      { id: 'constraint_removal', label: 'constraint removal', keywords: ['remove', 'without', 'constraint', 'impossible', 'absurd'] },
      { id: 'unrelated_combination', label: 'unrelated combination', keywords: ['combine', 'unrelated', 'analogy', 'borrow', 'mashup'] },
      { id: 'wild_alternative', label: 'wild alternative', keywords: ['wild', 'radical', 'strange', 'novel', 'unconventional'] },
    ],
  },
  analytical: {
    white: [
      { id: 'baseline_data', label: 'baseline data', keywords: ['baseline', 'metric', 'measurement', 'profile', 'trace'] },
      { id: 'bottlenecks', label: 'bottlenecks', keywords: ['bottleneck', 'latency', 'throughput', 'queue', 'slow'] },
      { id: 'unknowns', label: 'unknowns', keywords: ['unknown', 'missing', 'unclear', 'instrumentation', 'measure'] },
    ],
  },
  interpersonal: {
    red: [
      { id: 'stakeholder_feelings', label: 'stakeholder feelings', keywords: ['angry', 'afraid', 'trust', 'frustrated', 'anxious'] },
      { id: 'unspoken_tensions', label: 'unspoken tensions', keywords: ['unspoken', 'resentment', 'politics', 'tension', 'morale'] },
    ],
  },
  default: {
    blue: [
      { id: 'problem_framing', label: 'problem framing', keywords: ['question', 'problem', 'frame', 'restate', 'scope'] },
      { id: 'ignored_perspectives', label: 'ignored perspectives', keywords: ['ignored', 'missing', 'perspective', 'blind', 'assumption'] },
      { id: 'decision_process', label: 'decision process', keywords: ['process', 'criteria', 'decide', 'tradeoff', 'priority'] },
    ],
  },
};

export function getCoverageTopics(category: ProblemCategory, hat: Hat): CoverageTopic[] {
  return TOPICS[category][hat] ?? TOPICS.default[hat] ?? [];
}

export function checkCoverage(category: ProblemCategory, hat: Hat, text: string): CoverageResult {
  const topics = getCoverageTopics(category, hat);
  const tokenSet = new Set(filteredTokens(text, new Set()));
  const coveredTopicIds = topics
    .filter(topic => topic.keywords.some(keyword => tokenSet.has(keyword)))
    .map(topic => topic.id);
  const missingTopics = topics.filter(topic => !coveredTopicIds.includes(topic.id));
  const score = topics.length === 0 ? 1 : coveredTopicIds.length / topics.length;

  return {
    hat,
    checkedTopicIds: topics.map(topic => topic.id),
    coveredTopicIds,
    missingTopics,
    score,
    passed: topics.length === 0 || score >= 0.67,
  };
}

export function buildCoveragePushback(result: CoverageResult): string {
  const labels = result.missingTopics.map(topic => topic.label).join(', ');
  return `You covered part of this perspective, but missed: ${labels}. Address those before moving on.`;
}
```

- [ ] **Step 5: Run coverage tests and verify they pass**

Run: `npm test -- src/engine/coverage.test.ts`

Expected: PASS.

- [ ] **Step 6: Commit Task 1**

```bash
git add src/hats/types.ts src/engine/coverage.ts src/engine/coverage.test.ts
git commit -m "feat: add deterministic coverage templates"
```

---

### Task 2: Coverage Pushback Integration

**Files:**
- Modify: `src/hats/types.ts`
- Modify: `src/session.ts`
- Modify: `src/tool.ts`
- Modify: `src/tool.test.ts`
- Modify: `src/mcp.test.ts`

- [ ] **Step 1: Extend `Session` and `SessionSummary` in `src/hats/types.ts`**

Add these fields:

```typescript
export interface SessionSummary {
  problemStatement: string;
  problemCategory: ProblemCategory;
  hatOrder: Hat[];
  thoughts: Record<Hat, string[]>;
  provocationsUsed: Record<Hat, string[]>;
  coverageWarnings: CoverageResult[];
  tensions: TensionPair[];
  synthesis: string;
  failureAnalysis: string;
  verificationManifest: Claim[];
  epistemicNotice: string;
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
  coverageWarnings: CoverageResult[];
  coveragePushbacks: Map<Hat, string[]>;
  tensions: TensionPair[];
  synthesis: string | null;
  failureAnalysis: string | null;
  claims: Claim[];
  status: SessionStatus;
  createdAt: Date;
}
```

- [ ] **Step 2: Initialize coverage state in `src/session.ts`**

Add these properties to the `session` object inside `create()`:

```typescript
coverageWarnings: [],
coveragePushbacks: new Map(),
```

- [ ] **Step 3: Write failing integration tests in `src/tool.test.ts`**

Add tests under `describe('think action', ...)`:

```typescript
it('pushes back once when a coverage template misses required topics', () => {
  const start = handleToolCall({ action: 'start', problemStatement: 'risk compliance breach safety launch' }, sm);
  if (!isSuccess(start)) throw new Error('start failed');

  const first = handleToolCall({
    action: 'think',
    sessionId: start.sessionId,
    thought: 'The launch can fail through outage rollback incident breach escalation failure response monitoring alerting containment recovery.',
  }, sm);

  expect(isSuccess(first)).toBe(true);
  if (isSuccess(first)) {
    expect(first.pushback).toBe(true);
    expect(first.challenge).toContain('missed: costs, dependencies');
  }

  const second = handleToolCall({
    action: 'think',
    sessionId: start.sessionId,
    thought: 'The launch can fail through outage rollback incident breach escalation failure response monitoring alerting containment recovery.',
  }, sm);

  expect(isSuccess(second)).toBe(true);
  if (isSuccess(second)) {
    expect(second.pushback).toBe(false);
    expect(second.status).toBe('in_progress');
  }

  const session = sm.get(start.sessionId);
  expect(session?.coverageWarnings).toHaveLength(1);
});
```

- [ ] **Step 4: Run the targeted test and verify it fails**

Run: `npm test -- src/tool.test.ts -t "coverage template"`

Expected: FAIL because coverage is not integrated.

- [ ] **Step 5: Integrate coverage into `handleThink` in `src/tool.ts`**

Import coverage helpers:

```typescript
import { buildCoveragePushback, checkCoverage } from './engine/coverage.js';
```

After similarity checks and before storing the accepted thought, insert:

```typescript
  const coverage = checkCoverage(session.problemCategory, currentHat, thought);
  if (!coverage.passed) {
    const prompted = session.coveragePushbacks.get(currentHat) ?? [];
    const missingIds = coverage.missingTopics.map(topic => topic.id);
    const newMissingIds = missingIds.filter(id => !prompted.includes(id));
    if (newMissingIds.length > 0) {
      session.coveragePushbacks.set(currentHat, [...prompted, ...newMissingIds]);
      session.activeChallenge = buildCoveragePushback(coverage);
      return buildSuccessResponse(session, { pushback: true });
    }
    session.coverageWarnings.push(coverage);
  }
```

In `handleComplete`, include `coverageWarnings` in the summary object:

```typescript
coverageWarnings: session.coverageWarnings,
```

- [ ] **Step 6: Update MCP lifecycle tests to tolerate coverage pushback**

In `src/mcp.test.ts`, update full lifecycle hat thoughts so risk and analytical template topics are covered. Ensure any Black Hat risk response includes words matching `failure`, `cost`, and `dependency`.

Use this Black Hat sentence in lifecycle tests:

```typescript
'Failure modes include outage rollback incident breach escalation. Support cost and budget pressure rise during recovery. Vendor dependency and downstream integration fragility can amplify the incident.'
```

- [ ] **Step 7: Run targeted tests**

Run: `npm test -- src/tool.test.ts src/mcp.test.ts`

Expected: PASS.

- [ ] **Step 8: Run full verification**

Run: `npm test`

Expected: PASS.

- [ ] **Step 9: Commit Task 2**

```bash
git add src/hats/types.ts src/session.ts src/tool.ts src/tool.test.ts src/mcp.test.ts
git commit -m "feat: enforce deterministic coverage pushback"
```

---

### Task 3: Evidence Linkage Schema

**Files:**
- Modify: `src/hats/types.ts`
- Modify: `src/tool.ts`
- Modify: `src/mcp.ts`
- Modify: `src/tool.test.ts`
- Modify: `src/mcp.test.ts`

- [ ] **Step 1: Extend claim types**

In `src/hats/types.ts`, add:

```typescript
export type EvidenceLinkageType = 'url' | 'file' | 'mcp_resource' | 'api_response';

export interface EvidenceLinkage {
  type: EvidenceLinkageType;
  uri: string;
  accessedAt: string;
  snapshotHash?: string;
}
```

Update `Claim`:

```typescript
export interface Claim {
  id?: string;
  claim: string;
  sourceHat: Hat;
  falsifiable: boolean;
  status: ClaimStatus;
  evidence?: string;
  evidenceLinks?: EvidenceLinkage[];
  method?: string;
  confidence?: ClaimConfidence;
}
```

- [ ] **Step 2: Write failing tool tests for evidence links**

Add under complete-action tests in `src/tool.test.ts`:

```typescript
it('accepts evidence links on externally sourced claims', () => {
  const { sessionId } = completeAllHats();
  const synthesize = handleToolCall({ action: 'synthesize', sessionId }, sm);
  expect(isSuccess(synthesize)).toBe(true);
  const premortem = handleToolCall({
    action: 'premortem',
    sessionId,
    failureAnalysis: 'This could fail if evidence is stale metrics are incomplete operators ignore rollout risk dependencies change hidden costs grow and users reject the migration during production traffic.',
  }, sm);
  expect(isSuccess(premortem)).toBe(true);

  const complete = handleToolCall({
    action: 'complete',
    sessionId,
    synthesis: 'Use a staged rollout with measured evidence checks.',
    claims: [{
      claim: 'P95 latency is 800ms.',
      sourceHat: 'white',
      falsifiable: true,
      status: 'externally_sourced',
      evidence: 'Performance report',
      evidenceLinks: [{ type: 'file', uri: 'file:///reports/perf.md', accessedAt: '2026-06-30T00:00:00.000Z' }],
    }],
  });

  expect(isSuccess(complete)).toBe(true);
  if (isSuccess(complete)) {
    expect(complete.summary?.verificationManifest[0].evidenceLinks?.[0].uri).toBe('file:///reports/perf.md');
  }
});

it('rejects malformed evidence links', () => {
  const { sessionId } = completeAllHats();
  expect(isSuccess(handleToolCall({ action: 'synthesize', sessionId }, sm))).toBe(true);
  expect(isSuccess(handleToolCall({
    action: 'premortem',
    sessionId,
    failureAnalysis: 'This could fail if evidence is stale metrics are incomplete operators ignore rollout risk dependencies change hidden costs grow and users reject the migration during production traffic.',
  }, sm))).toBe(true);

  const complete = handleToolCall({
    action: 'complete',
    sessionId,
    synthesis: 'Use a staged rollout.',
    claims: [{
      claim: 'P95 latency is 800ms.',
      sourceHat: 'white',
      falsifiable: true,
      status: 'externally_sourced',
      evidence: 'Performance report',
      evidenceLinks: [{ type: 'file', uri: '', accessedAt: 'not-a-date' }],
    }],
  });

  expect(isError(complete)).toBe(true);
  if (isError(complete)) expect(complete.message).toContain('evidenceLinks');
});
```

- [ ] **Step 3: Run tests and verify failure**

Run: `npm test -- src/tool.test.ts -t "evidence links"`

Expected: FAIL because validation and schema are not implemented.

- [ ] **Step 4: Add evidence-link validation in `src/tool.ts`**

Import type if needed and add helpers near validation helpers:

```typescript
const VALID_EVIDENCE_LINK_TYPES = new Set(['url', 'file', 'mcp_resource', 'api_response']);

function isIsoDate(value: string): boolean {
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) && new Date(parsed).toISOString() === value;
}
```

Inside the claim validation loop in `handleComplete`, add:

```typescript
    if (c.evidenceLinks !== undefined) {
      if (!Array.isArray(c.evidenceLinks)) {
        return makeError('INVALID_ACTION', 'evidenceLinks must be an array when provided.');
      }
      for (const link of c.evidenceLinks) {
        if (!VALID_EVIDENCE_LINK_TYPES.has(link.type)) {
          return makeError('INVALID_ACTION', `Invalid evidenceLinks type: ${link.type}.`);
        }
        if (!link.uri || link.uri.trim().length === 0) {
          return makeError('INVALID_ACTION', 'Each evidenceLinks entry requires a non-empty uri.');
        }
        if (!link.accessedAt || !isIsoDate(link.accessedAt)) {
          return makeError('INVALID_ACTION', 'Each evidenceLinks entry requires accessedAt as an ISO timestamp.');
        }
      }
    }
```

- [ ] **Step 5: Update Zod schema in `src/mcp.ts`**

Add:

```typescript
const evidenceLinkSchema = z.object({
  type: z.enum(['url', 'file', 'mcp_resource', 'api_response']),
  uri: z.string(),
  accessedAt: z.string(),
  snapshotHash: z.string().optional(),
});
```

Update `claimSchema`:

```typescript
const claimSchema = z.object({
  id: z.string().optional(),
  claim: z.string(),
  sourceHat: hatSchema,
  falsifiable: z.boolean(),
  status: claimStatusSchema,
  evidence: z.string().optional(),
  evidenceLinks: z.array(evidenceLinkSchema).optional(),
  method: z.string().optional(),
  confidence: claimConfidenceSchema.optional(),
});
```

- [ ] **Step 6: Run targeted tests**

Run: `npm test -- src/tool.test.ts src/mcp.test.ts`

Expected: PASS.

- [ ] **Step 7: Commit Task 3**

```bash
git add src/hats/types.ts src/tool.ts src/mcp.ts src/tool.test.ts src/mcp.test.ts
git commit -m "feat: add evidence linkage to claims"
```

---

### Task 4: Optional Argument Map Validation

**Files:**
- Create: `src/engine/arguments.ts`
- Create: `src/engine/arguments.test.ts`
- Modify: `src/hats/types.ts`
- Modify: `src/tool.ts`
- Modify: `src/mcp.ts`
- Modify: `src/tool.test.ts`

- [ ] **Step 1: Add argument types**

In `src/hats/types.ts`, add:

```typescript
export interface ArgumentNode {
  id: string;
  claimId: string;
  supports?: string[];
  attacks?: string[];
  children?: string[];
}

export interface ArgumentValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
}
```

Add `argumentMap?: ArgumentNode[];` to `ToolInput` and `argumentMap: ArgumentNode[];` to `SessionSummary`.

- [ ] **Step 2: Write failing argument engine tests**

Create `src/engine/arguments.test.ts`:

```typescript
import { describe, it, expect } from 'vitest';
import { validateArgumentMap } from './arguments.js';
import type { Claim } from '../hats/types.js';

const claims: Claim[] = [
  { id: 'claim_1', claim: 'Caching reduces latency.', sourceHat: 'white', falsifiable: true, status: 'unchecked' },
  { id: 'claim_2', claim: 'Caching adds operational complexity.', sourceHat: 'black', falsifiable: true, status: 'unchecked' },
  { id: 'claim_3', claim: 'A staged rollout limits risk.', sourceHat: 'yellow', falsifiable: true, status: 'unchecked' },
];

describe('argument map validation', () => {
  it('accepts an acyclic map referencing existing claims', () => {
    const result = validateArgumentMap(claims, [
      { id: 'arg_1', claimId: 'claim_1', supports: ['arg_3'], attacks: ['arg_2'] },
      { id: 'arg_2', claimId: 'claim_2' },
      { id: 'arg_3', claimId: 'claim_3' },
    ]);

    expect(result.valid).toBe(true);
    expect(result.errors).toEqual([]);
  });

  it('rejects orphan claim references', () => {
    const result = validateArgumentMap(claims, [{ id: 'arg_1', claimId: 'missing_claim' }]);
    expect(result.valid).toBe(false);
    expect(result.errors[0]).toContain('missing claim');
  });

  it('rejects cycles in support relations', () => {
    const result = validateArgumentMap(claims, [
      { id: 'arg_1', claimId: 'claim_1', supports: ['arg_2'] },
      { id: 'arg_2', claimId: 'claim_2', supports: ['arg_1'] },
    ]);

    expect(result.valid).toBe(false);
    expect(result.errors[0]).toContain('cycle');
  });

  it('warns when a node has supports but no attacks', () => {
    const result = validateArgumentMap(claims, [
      { id: 'arg_1', claimId: 'claim_1', supports: ['arg_3'] },
      { id: 'arg_3', claimId: 'claim_3' },
    ]);

    expect(result.valid).toBe(true);
    expect(result.warnings[0]).toContain('no attacks');
  });
});
```

- [ ] **Step 3: Run tests and verify failure**

Run: `npm test -- src/engine/arguments.test.ts`

Expected: FAIL because `arguments.ts` does not exist.

- [ ] **Step 4: Implement argument validation**

Create `src/engine/arguments.ts`:

```typescript
import type { ArgumentNode, ArgumentValidationResult, Claim } from '../hats/types.js';

function collectEdges(node: ArgumentNode): string[] {
  return [...(node.supports ?? []), ...(node.attacks ?? []), ...(node.children ?? [])];
}

function hasCycle(nodes: ArgumentNode[]): boolean {
  const byId = new Map(nodes.map(node => [node.id, node]));
  const visiting = new Set<string>();
  const visited = new Set<string>();

  function visit(id: string): boolean {
    if (visiting.has(id)) return true;
    if (visited.has(id)) return false;
    const node = byId.get(id);
    if (!node) return false;
    visiting.add(id);
    for (const next of collectEdges(node)) {
      if (visit(next)) return true;
    }
    visiting.delete(id);
    visited.add(id);
    return false;
  }

  return nodes.some(node => visit(node.id));
}

export function validateArgumentMap(claims: Claim[], nodes: ArgumentNode[]): ArgumentValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const claimIds = new Set(claims.map((claim, index) => claim.id ?? `claim_${index + 1}`));
  const nodeIds = new Set(nodes.map(node => node.id));

  for (const node of nodes) {
    if (!node.id || node.id.trim().length === 0) errors.push('Every argument node requires a non-empty id.');
    if (!claimIds.has(node.claimId)) errors.push(`Argument node ${node.id} references missing claim ${node.claimId}.`);
    for (const edgeId of collectEdges(node)) {
      if (!nodeIds.has(edgeId)) errors.push(`Argument node ${node.id} references missing argument node ${edgeId}.`);
    }
    if ((node.supports?.length ?? 0) > 0 && (node.attacks?.length ?? 0) === 0) {
      warnings.push(`Argument node ${node.id} has supports but no attacks.`);
    }
  }

  if (hasCycle(nodes)) errors.push('Argument map contains a cycle.');

  return { valid: errors.length === 0, errors, warnings };
}
```

- [ ] **Step 5: Integrate optional argument maps in `handleComplete`**

In `src/tool.ts`, import `validateArgumentMap` and add after claims are normalized:

```typescript
  const claimsWithIds: Claim[] = normalizedClaims.map((claim, index) => ({
    ...claim,
    id: claim.id ?? `claim_${index + 1}`,
  }));
  const argumentMap = input.argumentMap ?? [];
  const argumentValidation = validateArgumentMap(claimsWithIds, argumentMap);
  if (!argumentValidation.valid) {
    return makeError('INVALID_ACTION', `Invalid argumentMap: ${argumentValidation.errors.join(' ')}`);
  }
```

Update assignment and summary to use `claimsWithIds` and `argumentMap`:

```typescript
  session.claims = claimsWithIds;
```

```typescript
verificationManifest: claimsWithIds,
argumentMap,
```

- [ ] **Step 6: Update MCP schema**

In `src/mcp.ts`, add:

```typescript
const argumentNodeSchema = z.object({
  id: z.string(),
  claimId: z.string(),
  supports: z.array(z.string()).optional(),
  attacks: z.array(z.string()).optional(),
  children: z.array(z.string()).optional(),
});
```

Add `argumentMap: z.array(argumentNodeSchema).optional()` to `toolListInputSchema`, `premortem`, and `complete` schemas.

- [ ] **Step 7: Add tool-level complete test**

Add a test that completes with two claims and an argument map:

```typescript
it('stores an optional argument map on completion', () => {
  const { sessionId } = completeAllHats();
  expect(isSuccess(handleToolCall({ action: 'synthesize', sessionId }, sm))).toBe(true);
  expect(isSuccess(handleToolCall({
    action: 'premortem',
    sessionId,
    failureAnalysis: 'This could fail if evidence is stale metrics are incomplete operators ignore rollout risk dependencies change hidden costs grow and users reject the migration during production traffic.',
  }, sm))).toBe(true);

  const complete = handleToolCall({
    action: 'complete',
    sessionId,
    synthesis: 'Use staged caching.',
    claims: [
      { id: 'claim_1', claim: 'Caching reduces latency.', sourceHat: 'white', falsifiable: true, status: 'unchecked' },
      { id: 'claim_2', claim: 'Caching adds operational complexity.', sourceHat: 'black', falsifiable: true, status: 'unchecked' },
    ],
    argumentMap: [
      { id: 'arg_1', claimId: 'claim_1', attacks: ['arg_2'] },
      { id: 'arg_2', claimId: 'claim_2' },
    ],
  });

  expect(isSuccess(complete)).toBe(true);
  if (isSuccess(complete)) expect(complete.summary?.argumentMap).toHaveLength(2);
});
```

- [ ] **Step 8: Run tests**

Run: `npm test -- src/engine/arguments.test.ts src/tool.test.ts src/mcp.test.ts`

Expected: PASS.

- [ ] **Step 9: Commit Task 4**

```bash
git add src/hats/types.ts src/tool.ts src/mcp.ts src/tool.test.ts src/engine/arguments.ts src/engine/arguments.test.ts
git commit -m "feat: add optional argument map validation"
```

---

### Task 5: Export Completed Sessions

**Files:**
- Create: `src/engine/export.ts`
- Create: `src/engine/export.test.ts`
- Modify: `src/hats/types.ts`
- Modify: `src/tool.ts`
- Modify: `src/mcp.ts`
- Modify: `src/tool.test.ts`

- [ ] **Step 1: Add export types**

In `src/hats/types.ts`, add:

```typescript
export type ExportFormat = 'json' | 'argdown';
```

Add `exportFormat?: ExportFormat;` to `ToolInput`.

Add optional fields to `SuccessResponse`:

```typescript
exportContent?: string;
exportFormat?: ExportFormat;
```

Expand `ToolInput['action']` and `VALID_ACTIONS` to include `'export'`.

- [ ] **Step 2: Write failing export tests**

Create `src/engine/export.test.ts`:

```typescript
import { describe, it, expect } from 'vitest';
import { exportArgdown, exportJson } from './export.js';
import type { SessionSummary } from '../hats/types.js';

const summary: SessionSummary = {
  problemStatement: 'How should we reduce latency?',
  problemCategory: 'analytical',
  hatOrder: ['white', 'black', 'red', 'green', 'yellow', 'blue'],
  thoughts: { white: ['Metrics show latency.'], black: [], red: [], green: [], yellow: [], blue: [] },
  provocationsUsed: { white: [], black: [], red: [], green: [], yellow: [], blue: [] },
  coverageWarnings: [],
  tensions: [{ hatA: 'white', hatB: 'black', similarity: 0.1, challenge: 'Integrate facts and risks.' }],
  synthesis: 'Use staged caching.',
  failureAnalysis: 'The rollout could fail if assumptions are wrong.',
  verificationManifest: [
    { id: 'claim_1', claim: 'Caching reduces latency.', sourceHat: 'white', falsifiable: true, status: 'unchecked' },
    { id: 'claim_2', claim: 'Caching adds complexity.', sourceHat: 'black', falsifiable: true, status: 'unchecked' },
  ],
  argumentMap: [
    { id: 'arg_1', claimId: 'claim_1', attacks: ['arg_2'] },
    { id: 'arg_2', claimId: 'claim_2' },
  ],
  epistemicNotice: '0 claims independently verified by this tool.',
};

describe('session exports', () => {
  it('exports stable JSON', () => {
    const text = exportJson(summary);
    expect(JSON.parse(text).synthesis).toBe('Use staged caching.');
  });

  it('exports Argdown with claims and attacks', () => {
    const text = exportArgdown(summary);
    expect(text).toContain('# How should we reduce latency?');
    expect(text).toContain('<claim_1> Caching reduces latency.');
    expect(text).toContain('<claim_1> attacks <claim_2>');
  });
});
```

- [ ] **Step 3: Run tests and verify failure**

Run: `npm test -- src/engine/export.test.ts`

Expected: FAIL because export helpers do not exist.

- [ ] **Step 4: Implement `src/engine/export.ts`**

```typescript
import type { SessionSummary } from '../hats/types.js';

export function exportJson(summary: SessionSummary): string {
  return JSON.stringify(summary, null, 2);
}

export function exportArgdown(summary: SessionSummary): string {
  const lines: string[] = [];
  lines.push(`# ${summary.problemStatement}`);
  lines.push('');
  lines.push('## Synthesis');
  lines.push(summary.synthesis);
  lines.push('');
  lines.push('## Claims');
  for (const claim of summary.verificationManifest) {
    const id = claim.id ?? claim.claim.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
    lines.push(`<${id}> ${claim.claim}`);
    lines.push(`  Source: ${claim.sourceHat}; Status: ${claim.status}; Falsifiable: ${claim.falsifiable}`);
  }
  lines.push('');
  lines.push('## Relations');
  for (const node of summary.argumentMap) {
    for (const target of node.supports ?? []) lines.push(`<${node.claimId}> supports <${target}>`);
    for (const target of node.attacks ?? []) lines.push(`<${node.claimId}> attacks <${target}>`);
    for (const target of node.children ?? []) lines.push(`<${node.claimId}> decomposes into <${target}>`);
  }
  lines.push('');
  lines.push('## Epistemic Notice');
  lines.push(summary.epistemicNotice);
  return lines.join('\n');
}
```

- [ ] **Step 5: Add export action to `handleToolCall`**

In `src/tool.ts`, import export helpers. Add `handleExport` that accepts only completed sessions:

```typescript
function handleExport(input: ToolInput, sm: SessionManager): ToolResponse {
  const sessionId = validateNonEmpty(input.sessionId, 'sessionId');
  if (typeof sessionId !== 'string') return sessionId;
  const format = input.exportFormat ?? 'json';
  if (format !== 'json' && format !== 'argdown') {
    return makeError('INVALID_ACTION', `Unsupported exportFormat: ${format}.`);
  }
  const session = getSession(sm, sessionId);
  if ('error' in session) return session;
  if (session.status !== 'complete') {
    return makeError('INVALID_ACTION', `Cannot export when status is ${session.status}.`);
  }
  const summary = buildSessionSummary(session);
  const exportContent = format === 'json' ? exportJson(summary) : exportArgdown(summary);
  return buildSuccessResponse(session, { summary, challenge: null, exportContent, exportFormat: format });
}
```

Extract the existing summary-building code from `handleComplete` into `buildSessionSummary(session: Session): SessionSummary` so `complete` and `export` share one implementation.

- [ ] **Step 6: Update Zod schema**

In `src/mcp.ts`, add `exportFormat: z.enum(['json', 'argdown']).optional()` to `toolListInputSchema` and add an `export` discriminated object requiring `sessionId`.

- [ ] **Step 7: Add tool export tests**

Add:

```typescript
it('exports a completed session as Argdown', () => {
  const complete = completeSessionWithClaimsAndArgumentMap();
  const exported = handleToolCall({ action: 'export', sessionId: complete.sessionId, exportFormat: 'argdown' }, sm);
  expect(isSuccess(exported)).toBe(true);
  if (isSuccess(exported)) {
    expect(exported.exportFormat).toBe('argdown');
    expect(exported.exportContent).toContain('## Claims');
  }
});
```

Create `completeSessionWithClaimsAndArgumentMap()` in `src/tool.test.ts` using the same lifecycle helper pattern already in the file.

- [ ] **Step 8: Run tests**

Run: `npm test -- src/engine/export.test.ts src/tool.test.ts src/mcp.test.ts`

Expected: PASS.

- [ ] **Step 9: Commit Task 5**

```bash
git add src/hats/types.ts src/tool.ts src/mcp.ts src/tool.test.ts src/engine/export.ts src/engine/export.test.ts
git commit -m "feat: export completed reasoning sessions"
```

---

### Task 6: Graph-Aware Revisit State

**Files:**
- Modify: `src/hats/types.ts`
- Modify: `src/session.ts`
- Modify: `src/tool.ts`
- Modify: `src/tool.test.ts`

- [ ] **Step 1: Add revisit graph types**

In `src/hats/types.ts`, add:

```typescript
export interface RevisitEdge {
  fromHat: Hat;
  toHat: Hat;
  reason: string;
  createdAt: string;
}
```

Add `revisitReason?: string;` to `ToolInput`, `revisitEdges: RevisitEdge[];` to `Session`, and `revisitEdges: RevisitEdge[];` to `SessionSummary`.

- [ ] **Step 2: Initialize revisit graph state**

In `src/session.ts`, add:

```typescript
revisitEdges: [],
```

- [ ] **Step 3: Write failing revisit graph test**

Add to `src/tool.test.ts`:

```typescript
it('records mid-sequence revisit reasons without changing the current hat', () => {
  const r1 = handleToolCall({ action: 'start', problemStatement: 'How do we optimize performance?' }, sm);
  if (!isSuccess(r1)) throw new Error('start failed');
  const completedHat = r1.currentHat!;
  const r2 = handleToolCall({
    action: 'think',
    sessionId: r1.sessionId,
    thought: 'Database queries execute slowly P95 latency measured 800ms baseline metric profile trace bottleneck queue unknown instrumentation missing across application tier.',
  }, sm);
  expect(isSuccess(r2)).toBe(true);
  if (!isSuccess(r2)) throw new Error('think failed');
  const currentHatBefore = r2.currentHat;

  const revisit = handleToolCall({
    action: 'revisit',
    sessionId: r1.sessionId,
    hat: completedHat,
    newInsight: 'A new baseline metric changes how I interpret the first perspective.',
    revisitReason: 'black critique exposed a missing baseline assumption',
  }, sm);

  expect(isSuccess(revisit)).toBe(true);
  if (isSuccess(revisit)) expect(revisit.currentHat).toBe(currentHatBefore);
  const session = sm.get(r1.sessionId);
  expect(session?.revisitEdges[0].reason).toBe('black critique exposed a missing baseline assumption');
});
```

- [ ] **Step 4: Run targeted test and verify failure**

Run: `npm test -- src/tool.test.ts -t "mid-sequence revisit reasons"`

Expected: FAIL because `revisitReason` is not recorded.

- [ ] **Step 5: Update `handleRevisit`**

In `src/tool.ts`, after validating `newInsight`, add:

```typescript
  const revisitReason = input.revisitReason?.trim() || 'unspecified revisit reason';
```

Before returning success, add:

```typescript
  const currentHat = session.status === 'in_progress' ? session.hatOrder[session.currentHatIndex] : hat;
  session.revisitEdges.push({
    fromHat: currentHat,
    toHat: hat,
    reason: revisitReason,
    createdAt: new Date().toISOString(),
  });
```

Include `revisitEdges` in the session summary builder.

- [ ] **Step 6: Update MCP schema**

In `src/mcp.ts`, add `revisitReason: optionalString` to `toolListInputSchema` and to the `revisit` object.

- [ ] **Step 7: Run tests**

Run: `npm test -- src/tool.test.ts src/mcp.test.ts`

Expected: PASS.

- [ ] **Step 8: Commit Task 6**

```bash
git add src/hats/types.ts src/session.ts src/tool.ts src/mcp.ts src/tool.test.ts
git commit -m "feat: record graph-aware revisits"
```

---

### Task 7: Persistence Foundation

**Files:**
- Create: `src/storage.ts`
- Create: `src/storage.test.ts`
- Modify: `src/session.ts`
- Modify: `src/session.test.ts`

- [ ] **Step 1: Write failing storage tests**

Create `src/storage.test.ts`:

```typescript
import { describe, it, expect } from 'vitest';
import { InMemorySessionStore } from './storage.js';
import type { Session } from './hats/types.js';

function makeSession(id: string): Session {
  return {
    id,
    problemStatement: 'test problem',
    problemCategory: 'default',
    hatOrder: ['blue', 'white', 'red', 'green', 'black', 'yellow'],
    currentHatIndex: 0,
    thoughts: new Map(),
    provocationsUsed: new Map(),
    activeChallenge: null,
    wordSets: new Map(),
    similarities: new Map(),
    coverageWarnings: [],
    coveragePushbacks: new Map(),
    revisitEdges: [],
    tensions: [],
    synthesis: null,
    failureAnalysis: null,
    claims: [],
    status: 'in_progress',
    createdAt: new Date('2026-06-30T00:00:00.000Z'),
  };
}

describe('InMemorySessionStore', () => {
  it('saves, retrieves, lists, and deletes sessions', () => {
    const store = new InMemorySessionStore();
    const session = makeSession('session_1');
    store.set(session);

    expect(store.get('session_1')?.id).toBe('session_1');
    expect(store.list().map(s => s.id)).toEqual(['session_1']);
    store.delete('session_1');
    expect(store.get('session_1')).toBeNull();
  });
});
```

- [ ] **Step 2: Run test and verify failure**

Run: `npm test -- src/storage.test.ts`

Expected: FAIL because storage does not exist.

- [ ] **Step 3: Implement storage interface**

Create `src/storage.ts`:

```typescript
import type { Session } from './hats/types.js';

export interface SessionStore {
  get(sessionId: string): Session | null;
  set(session: Session): void;
  delete(sessionId: string): void;
  list(): Session[];
}

export class InMemorySessionStore implements SessionStore {
  private sessions = new Map<string, Session>();

  get(sessionId: string): Session | null {
    return this.sessions.get(sessionId) ?? null;
  }

  set(session: Session): void {
    this.sessions.set(session.id, session);
  }

  delete(sessionId: string): void {
    this.sessions.delete(sessionId);
  }

  list(): Session[] {
    return Array.from(this.sessions.values());
  }
}
```

- [ ] **Step 4: Refactor `SessionManager` to use `SessionStore`**

In `src/session.ts`, replace the private map with:

```typescript
import { InMemorySessionStore, type SessionStore } from './storage.js';
```

```typescript
private store: SessionStore;
private ttlMs: number;

constructor(ttlMs: number = 3600000, store: SessionStore = new InMemorySessionStore()) {
  this.ttlMs = ttlMs;
  this.store = store;
}
```

Update `create`, `getWithStatus`, and `cleanup` to call `this.store.set`, `this.store.get`, `this.store.delete`, and `this.store.list`.

- [ ] **Step 5: Run session and storage tests**

Run: `npm test -- src/storage.test.ts src/session.test.ts`

Expected: PASS.

- [ ] **Step 6: Run full test suite**

Run: `npm test`

Expected: PASS.

- [ ] **Step 7: Commit Task 7**

```bash
git add src/storage.ts src/storage.test.ts src/session.ts src/session.test.ts
git commit -m "refactor: add session storage interface"
```

---

### Task 8: Temporal Reopen Action

**Files:**
- Create: `src/reopen.ts`
- Create: `src/reopen.test.ts`
- Modify: `src/hats/types.ts`
- Modify: `src/session.ts`
- Modify: `src/tool.ts`
- Modify: `src/mcp.ts`
- Modify: `src/tool.test.ts`

- [ ] **Step 1: Add reopen types**

In `src/hats/types.ts`, add:

```typescript
export interface ReopenContext {
  parentSessionId: string;
  newEvidence: string;
  reopenedAt: string;
}
```

Add `parentSessionId?: string; newEvidence?: string;` to `ToolInput`.

Add `reopenContext: ReopenContext | null;` to `Session` and `reopenContext: ReopenContext | null;` to `SessionSummary`.

Expand action union and valid actions with `'reopen'`.

- [ ] **Step 2: Write failing reopen helper tests**

Create `src/reopen.test.ts`:

```typescript
import { describe, it, expect } from 'vitest';
import { buildReopenedProblemStatement } from './reopen.js';

describe('reopen helpers', () => {
  it('combines the original problem with new evidence without rewriting either', () => {
    const text = buildReopenedProblemStatement('How should we reduce latency?', 'New report says cache hit rate is 20%.');
    expect(text).toContain('Original problem: How should we reduce latency?');
    expect(text).toContain('New evidence: New report says cache hit rate is 20%.');
  });
});
```

- [ ] **Step 3: Implement reopen helper**

Create `src/reopen.ts`:

```typescript
export function buildReopenedProblemStatement(originalProblem: string, newEvidence: string): string {
  return `Original problem: ${originalProblem}\n\nNew evidence: ${newEvidence}\n\nRe-evaluate the original reasoning in light of the new evidence.`;
}
```

- [ ] **Step 4: Initialize reopen state**

In `src/session.ts`, add `reopenContext: null,` to newly created sessions.

- [ ] **Step 5: Add `handleReopen` to `src/tool.ts`**

Implement:

```typescript
function handleReopen(input: ToolInput, sm: SessionManager): ToolResponse {
  const parentSessionId = validateNonEmpty(input.parentSessionId, 'parentSessionId');
  if (typeof parentSessionId !== 'string') return parentSessionId;
  const newEvidence = validateNonEmpty(input.newEvidence, 'newEvidence');
  if (typeof newEvidence !== 'string') return newEvidence;

  const parent = getSession(sm, parentSessionId);
  if ('error' in parent) return parent;
  if (parent.status !== 'complete') {
    return makeError('INVALID_ACTION', `Cannot reopen parent session when status is ${parent.status}.`);
  }

  const reopenedProblem = buildReopenedProblemStatement(parent.problemStatement, newEvidence);
  const session = sm.create(reopenedProblem, parent.problemCategory, parent.hatOrder);
  session.reopenContext = {
    parentSessionId,
    newEvidence,
    reopenedAt: new Date().toISOString(),
  };
  session.activeChallenge = `Reopened from ${parentSessionId}. Re-run the hats against the new evidence.`;
  return buildSuccessResponse(session);
}
```

Add `case 'reopen': return handleReopen(input, sm);`.

- [ ] **Step 6: Update MCP schema**

In `src/mcp.ts`, add an action object:

```typescript
z.object({
  action: z.literal('reopen'),
  parentSessionId: nonEmptyString,
  newEvidence: nonEmptyString,
  problemStatement: optionalString,
  sessionId: optionalString,
  thought: optionalString,
  hat: optionalHatSchema,
  newInsight: optionalString,
  synthesis: optionalString,
})
```

Add `parentSessionId` and `newEvidence` to `toolListInputSchema`.

- [ ] **Step 7: Write tool-level reopen test**

Add:

```typescript
it('reopens a completed session with new evidence', () => {
  const complete = completeSessionWithClaimsAndArgumentMap();
  const reopened = handleToolCall({
    action: 'reopen',
    parentSessionId: complete.sessionId,
    newEvidence: 'New production telemetry shows cache hit rate is only 20 percent.',
  }, sm);

  expect(isSuccess(reopened)).toBe(true);
  if (isSuccess(reopened)) {
    expect(reopened.status).toBe('in_progress');
    const child = sm.get(reopened.sessionId);
    expect(child?.reopenContext?.parentSessionId).toBe(complete.sessionId);
    expect(child?.problemStatement).toContain('New production telemetry');
  }
});
```

- [ ] **Step 8: Run tests**

Run: `npm test -- src/reopen.test.ts src/tool.test.ts src/mcp.test.ts`

Expected: PASS.

- [ ] **Step 9: Commit Task 8**

```bash
git add src/hats/types.ts src/session.ts src/tool.ts src/mcp.ts src/tool.test.ts src/reopen.ts src/reopen.test.ts
git commit -m "feat: reopen completed sessions with new evidence"
```

---

### Task 9: Cross-Session MCP Resources

**Files:**
- Create: `src/resources.ts`
- Create: `src/resources.test.ts`
- Modify: `src/index.ts`
- Modify: `src/mcp.ts`

- [ ] **Step 1: Write resource helper tests**

Create `src/resources.test.ts`:

```typescript
import { describe, it, expect } from 'vitest';
import { buildSessionStats } from './resources.js';
import { SessionManager } from './session.js';

describe('session stats resources', () => {
  it('returns deterministic aggregate counts', () => {
    const sm = new SessionManager();
    sm.create('risk launch problem', 'risk', ['black', 'white', 'red', 'yellow', 'green', 'blue']);
    sm.create('creative design problem', 'creative', ['green', 'red', 'yellow', 'white', 'black', 'blue']);

    const stats = buildSessionStats(sm);

    expect(stats.totalSessions).toBe(2);
    expect(stats.byCategory.risk).toBe(1);
    expect(stats.byCategory.creative).toBe(1);
  });
});
```

- [ ] **Step 2: Expose session listing from `SessionManager`**

In `src/session.ts`, add:

```typescript
list(): Session[] {
  this.cleanup();
  return this.store.list();
}
```

- [ ] **Step 3: Implement resource helpers and registration**

Create `src/resources.ts`:

```typescript
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { ProblemCategory } from './hats/types.js';
import { ALL_CATEGORIES } from './hats/types.js';
import type { SessionManager } from './session.js';

export interface SessionStats {
  totalSessions: number;
  completedSessions: number;
  byCategory: Record<ProblemCategory, number>;
  uncheckedClaims: number;
  falsifiableClaims: number;
}

export function buildSessionStats(sm: SessionManager): SessionStats {
  const sessions = sm.list();
  const byCategory = Object.fromEntries(ALL_CATEGORIES.map(category => [category, 0])) as Record<ProblemCategory, number>;
  let uncheckedClaims = 0;
  let falsifiableClaims = 0;

  for (const session of sessions) {
    byCategory[session.problemCategory] += 1;
    for (const claim of session.claims) {
      if (claim.status === 'unchecked' || claim.status === 'needs_evidence') uncheckedClaims += 1;
      if (claim.falsifiable) falsifiableClaims += 1;
    }
  }

  return {
    totalSessions: sessions.length,
    completedSessions: sessions.filter(session => session.status === 'complete').length,
    byCategory,
    uncheckedClaims,
    falsifiableClaims,
  };
}

export function registerOutOfTheBoxResources(server: McpServer, sm: SessionManager): void {
  server.registerResource(
    'out-of-the-box-session-stats',
    'outthebox://stats/sessions',
    {
      title: 'Out-of-the-Box Thinking Session Stats',
      description: 'Deterministic aggregate counts across live sessions.',
      mimeType: 'application/json',
    },
    async uri => ({
      contents: [{ uri: uri.href, text: JSON.stringify(buildSessionStats(sm), null, 2) }],
    }),
  );
}
```

- [ ] **Step 4: Register resources in `src/index.ts`**

Import and call after tool registration:

```typescript
import { registerOutOfTheBoxResources } from './resources.js';
```

```typescript
registerOutOfTheBoxTool(server, sessionManager);
registerOutOfTheBoxResources(server, sessionManager);
```

- [ ] **Step 5: Run resource tests**

Run: `npm test -- src/resources.test.ts src/index.test.ts`

Expected: PASS.

- [ ] **Step 6: Commit Task 9**

```bash
git add src/resources.ts src/resources.test.ts src/session.ts src/index.ts
git commit -m "feat: expose deterministic session stats resource"
```

---

### Task 10: Documentation and End-to-End Verification

**Files:**
- Modify: `docs/superpowers/specs/2026-06-29-out-the-box-thinking-mcp-design.md`
- Modify: `.superpowers/sdd/mcp-vision-research.md`
- Modify: `src/index.test.ts`
- Modify: `src/mcp.test.ts`

- [ ] **Step 1: Add end-to-end MCP boundary test**

In `src/mcp.test.ts`, add a full lifecycle that covers:

```text
start -> think with one coverage pushback -> think accepted -> finish hats -> synthesize -> premortem -> complete with evidenceLinks and argumentMap -> export -> reopen
```

The test must assert:

```typescript
expect(complete.summary.coverageWarnings.length).toBeGreaterThanOrEqual(1);
expect(complete.summary.verificationManifest[0].evidenceLinks?.[0].uri).toBeTruthy();
expect(complete.summary.argumentMap.length).toBeGreaterThan(0);
expect(exported.exportContent).toContain('## Claims');
expect(reopened.status).toBe('in_progress');
```

- [ ] **Step 2: Run the MCP boundary test**

Run: `npm test -- src/mcp.test.ts -t "full vision lifecycle"`

Expected: PASS.

- [ ] **Step 3: Update the design spec**

In `docs/superpowers/specs/2026-06-29-out-the-box-thinking-mcp-design.md`, update these sections:

```text
Tool Interface
Return Schema
SessionSummary
Actions
Error behavior
```

The updated action list must include:

```typescript
type Action = 'start' | 'think' | 'revisit' | 'synthesize' | 'premortem' | 'complete' | 'export' | 'reopen';
```

The updated summary must include:

```typescript
coverageWarnings: CoverageResult[];
verificationManifest: Claim[];
argumentMap: ArgumentNode[];
revisitEdges: RevisitEdge[];
reopenContext: ReopenContext | null;
```

- [ ] **Step 4: Update the research doc status**

In `.superpowers/sdd/mcp-vision-research.md`, add an implementation status section near the top:

```markdown
## Implementation Status

- Gap templates: implemented
- Argument trees: implemented as optional argument maps
- Evidence linkage: implemented
- Argdown export: implemented
- Non-linear flow: implemented as graph-aware revisits
- Persistence foundation: implemented as a storage interface with in-memory storage
- Temporal revisit: implemented as reopen action
- Cross-session pattern analysis: implemented as deterministic aggregate MCP resource
- Internal LLM verification: intentionally not implemented
```

- [ ] **Step 5: Run full verification**

Run: `npm test`

Expected: PASS with all tests passing.

Run: `npm run build`

Expected: PASS with TypeScript compiling successfully.

- [ ] **Step 6: Commit Task 10**

```bash
git add src/index.test.ts src/mcp.test.ts docs/superpowers/specs/2026-06-29-out-the-box-thinking-mcp-design.md .superpowers/sdd/mcp-vision-research.md
git commit -m "docs: document implemented MCP vision roadmap"
```

---

## Final Acceptance Checklist

- [ ] `npm test` passes.
- [ ] `npm run build` passes.
- [ ] Full MCP boundary lifecycle covers coverage pushback, evidence links, argument map, export, and reopen.
- [ ] No internal LLM calls were added.
- [ ] `epistemicNotice` still states that the tool independently verified 0 claims.
- [ ] Argument maps are optional, not mandatory.
- [ ] Storage is behind `SessionStore` and still defaults to in-memory behavior.
- [ ] MCP resource stats are deterministic aggregate counts only.
- [ ] Documentation matches the shipped schema.

---

## Suggested Execution Order

Run tasks strictly in order. Do not start argument maps before coverage templates are merged. Do not start temporal reopen before persistence exists. Do not update the public spec until behavior is implemented and tested.

Recommended commit sequence:

```text
feat: add deterministic coverage templates
feat: enforce deterministic coverage pushback
feat: add evidence linkage to claims
feat: add optional argument map validation
feat: export completed reasoning sessions
feat: record graph-aware revisits
refactor: add session storage interface
feat: reopen completed sessions with new evidence
feat: expose deterministic session stats resource
docs: document implemented MCP vision roadmap
```

---

## Residual Risks

- Coverage templates are lexical. They will miss synonyms and may produce false pushbacks. The one-pushback-per-missing-topic rule prevents infinite blocking.
- Argument maps increase user burden. They are optional in this plan to preserve usability.
- In-memory persistence does not survive process restart. The storage interface makes durable storage possible later without blocking this roadmap.
- Cross-session stats only cover live sessions until durable storage is added.
- Reopen does not automatically decide which claims changed. It creates a structured child session so the model/user can re-evaluate honestly.
