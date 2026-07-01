# Epistemic Honesty Upgrade Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add pre-mortem gate, claim decomposition, and verification manifest to the Out-of-the-Box Thinking MCP server so the tool makes its epistemic limitations visible rather than creating false confidence.

**Architecture:** Insert a `premortem` status and action between `synthesizing` and `complete` in the session state machine. Modify the `complete` action to require a structured claims array. Emit a `verificationManifest` and auto-generated `epistemicNotice` in the `SessionSummary`.

**Tech Stack:** TypeScript (strict mode, ESM), vitest, `@modelcontextprotocol/sdk`, `uuid`, `zod`

## Global Constraints

- TypeScript strict mode, ESM modules with `.js` extensions in all imports
- No runtime dependencies beyond `@modelcontextprotocol/sdk`, `uuid`, and `zod`
- vitest for testing, TDD approach
- Existing actions (`start`, `think`, `revisit`, `synthesize`) must remain unchanged — all existing tests must continue to pass
- New `premortem` status is a hard gate: `complete` rejects unless status is `premortem`
- The `epistemicNotice` string is computed deterministically by the server, not model-generated
- Minimum token count for `failureAnalysis`: 20 (same as most hats)

## File Structure

- Modify: `src/hats/types.ts` — add `Claim` interface, update `SessionStatus`, `SessionSummary`, `Session`, `ToolInput`
- Modify: `src/session.ts` — initialize new session fields (`failureAnalysis`, `claims`)
- Modify: `src/tool.ts` — add `handlePremortem`, modify `handleComplete`, add to switch
- Modify: `src/mcp.ts` — update Zod schemas and tool description
- Modify: `src/tool.test.ts` — add premortem tests, update complete tests
- Modify: `src/mcp.test.ts` — update schema validation tests if needed
- Modify: `src/index.test.ts` — update integration test lifecycle

---

### Task 1: Update Types

**Files:**
- Modify: `src/hats/types.ts`

**Interfaces:**
- Consumes: nothing new
- Produces: `Claim` interface, updated `SessionStatus` (adds `'premortem'`), updated `SessionSummary` (adds `failureAnalysis`, `verificationManifest`, `epistemicNotice`), updated `Session` (adds `failureAnalysis`, `claims`), updated `ToolInput` (adds `failureAnalysis`, `claims`, `'premortem'` action)

- [ ] **Step 1: Write the failing test**

Add to `src/hats/types.test.ts` (or the existing type-checking test):

```typescript
import { describe, it, expect } from 'vitest';
import { isValidAction } from './types.js';

describe('isValidAction with premortem', () => {
  it('accepts premortem as a valid action', () => {
    expect(isValidAction('premortem')).toBe(true);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/hats/types.test.ts`
Expected: FAIL — `isValidAction('premortem')` returns false

- [ ] **Step 3: Update types**

In `src/hats/types.ts`, make these changes:

1. Add `Claim` interface after `TensionPair`:

```typescript
export interface Claim {
  claim: string;
  sourceHat: Hat;
  falsifiable: boolean;
}
```

2. Update `SessionStatus`:

```typescript
export type SessionStatus = 'in_progress' | 'ready_to_synthesize' | 'synthesizing' | 'premortem' | 'complete';
```

3. Update `SessionSummary` — add three fields after `synthesis`:

```typescript
  failureAnalysis: string;
  verificationManifest: Claim[];
  epistemicNotice: string;
```

4. Update `ToolInput` — add `'premortem'` to action union, add two optional fields:

```typescript
export interface ToolInput {
  action: 'start' | 'think' | 'revisit' | 'synthesize' | 'premortem' | 'complete';
  problemStatement?: string;
  sessionId?: string;
  thought?: string;
  hat?: Hat;
  newInsight?: string;
  synthesis?: string;
  failureAnalysis?: string;
  claims?: Claim[];
}
```

5. Update `Session` — add two fields after `synthesis`:

```typescript
  failureAnalysis: string | null;
  claims: Claim[];
```

6. Update `VALID_ACTIONS` set:

```typescript
const VALID_ACTIONS = new Set<string>(['start', 'think', 'revisit', 'synthesize', 'premortem', 'complete']);
```

- [ ] **Step 4: Run tests**

Run: `npx vitest run src/hats/types.test.ts`
Expected: PASS

- [ ] **Step 5: Run full suite to check for compilation errors**

Run: `npx vitest run`
Expected: Some tests may fail due to `Session` interface changes (missing `failureAnalysis`, `claims` in session creation). This is expected and fixed in Task 2.

- [ ] **Step 6: Commit**

```bash
git add src/hats/types.ts src/hats/types.test.ts
git commit -m "feat: add Claim type, premortem status, and updated interfaces for epistemic honesty"
```

---

### Task 2: Update Session Manager + Premortem Handler + Complete Handler

**Files:**
- Modify: `src/session.ts`
- Modify: `src/tool.ts`
- Modify: `src/tool.test.ts`

**Interfaces:**
- Consumes: `Claim`, updated `Session`, `SessionSummary`, `ToolInput` from Task 1
- Produces: `handlePremortem(input, sm)` function, updated `handleComplete(input, sm)` function

- [ ] **Step 1: Update SessionManager to initialize new fields**

In `src/session.ts`, add the two new fields to the session object in `create()`:

```typescript
      synthesis: null,
      failureAnalysis: null,
      claims: [],
```

- [ ] **Step 2: Write failing tests for premortem action**

Add to `src/tool.test.ts`:

```typescript
describe('premortem action', () => {
  it('rejects when status is not synthesizing', () => {
    const sm = new SessionManager();
    const start = handleToolCall({ action: 'start', problemStatement: 'How do we optimize performance?' }, sm) as SuccessResponse;
    const result = handleToolCall({ action: 'premortem', sessionId: start.sessionId, failureAnalysis: 'The optimization approach failed because we targeted the wrong bottleneck and measured the wrong metrics throughout the entire process' }, sm);
    expect('error' in result).toBe(true);
  });

  it('rejects empty failureAnalysis', () => {
    const sm = new SessionManager();
    const start = handleToolCall({ action: 'start', problemStatement: 'How do we optimize performance?' }, sm) as SuccessResponse;
    const result = handleToolCall({ action: 'premortem', sessionId: start.sessionId, failureAnalysis: '' }, sm);
    expect('error' in result).toBe(true);
  });

  it('rejects too-short failureAnalysis', () => {
    const sm = new SessionManager();
    // Drive session to synthesizing status
    const start = handleToolCall({ action: 'start', problemStatement: 'How do we optimize performance?' }, sm) as SuccessResponse;
    const sid = start.sessionId;
    const thoughts = [
      'Database query latency measured at 450ms p99 with 12 percent cache miss rate across three primary shards during peak hours',
      'Frustrated exhausted overwhelmed angry anxious drained burned discouraged hopeless defeated stressed',
      'Cascading timeout failures destroy upstream service availability and eliminate graceful degradation paths entirely catastrophically',
      'Radical architecture migration toward event sourcing CQRS topology enables horizontal partitioning and eliminates coordination bottlenecks',
      'Vendor lock-in probability increases with proprietary connector adoption multiplying switching costs exponentially over contract duration',
      'Revenue uplift from reduced latency drives quarterly valuation growth and strengthens competitive ecosystem positioning substantially',
    ];
    for (const thought of thoughts) {
      handleToolCall({ action: 'think', sessionId: sid, thought }, sm);
    }
    handleToolCall({ action: 'synthesize', sessionId: sid }, sm);
    const result = handleToolCall({ action: 'premortem', sessionId: sid, failureAnalysis: 'it failed' }, sm);
    expect('error' in result).toBe(true);
    if ('error' in result) expect(result.message).toContain('too short');
  });

  it('succeeds and transitions to premortem status', () => {
    const sm = new SessionManager();
    const start = handleToolCall({ action: 'start', problemStatement: 'How do we optimize performance?' }, sm) as SuccessResponse;
    const sid = start.sessionId;
    const thoughts = [
      'Database query latency measured at 450ms p99 with 12 percent cache miss rate across three primary shards during peak hours',
      'Frustrated exhausted overwhelmed angry anxious drained burned discouraged hopeless defeated stressed',
      'Cascading timeout failures destroy upstream service availability and eliminate graceful degradation paths entirely catastrophically',
      'Radical architecture migration toward event sourcing CQRS topology enables horizontal partitioning and eliminates coordination bottlenecks',
      'Vendor lock-in probability increases with proprietary connector adoption multiplying switching costs exponentially over contract duration',
      'Revenue uplift from reduced latency drives quarterly valuation growth and strengthens competitive ecosystem positioning substantially',
    ];
    for (const thought of thoughts) {
      handleToolCall({ action: 'think', sessionId: sid, thought }, sm);
    }
    handleToolCall({ action: 'synthesize', sessionId: sid }, sm);
    const result = handleToolCall({
      action: 'premortem',
      sessionId: sid,
      failureAnalysis: 'The optimization failed because we focused exclusively on database latency without profiling the application layer serialization overhead which consumed seventy percent of total response time'
    }, sm) as SuccessResponse;
    expect(result.status).toBe('premortem');
    expect(result.challenge).toContain('atomic claims');
    expect(result.challenge).toContain('verified 0 factual claims');
  });
});
```

- [ ] **Step 3: Run tests to verify they fail**

Run: `npx vitest run src/tool.test.ts`
Expected: FAIL — `handlePremortem` does not exist

- [ ] **Step 4: Implement handlePremortem in tool.ts**

Add the `PREMORTEM_MINIMUM_TOKENS` constant and `CLAIM_DECOMPOSITION_PROMPT` near the top of `src/tool.ts`:

```typescript
const PREMORTEM_MINIMUM_TOKENS = 20;
const CLAIM_DECOMPOSITION_PROMPT = 'Now submit your final synthesis along with a list of atomic claims. For each claim, identify which hat produced it and whether it could be checked against evidence (falsifiable). This session explored 6 perspectives but verified 0 factual claims.';
```

Add `handlePremortem` function before `handleComplete`:

```typescript
function handlePremortem(input: ToolInput, sm: SessionManager): ToolResponse {
  const sessionId = validateNonEmpty(input.sessionId, 'sessionId');
  if (typeof sessionId !== 'string') return sessionId;
  const failureAnalysis = validateNonEmpty(input.failureAnalysis, 'failureAnalysis');
  if (typeof failureAnalysis !== 'string') return failureAnalysis;

  const session = getSession(sm, sessionId);
  if ('error' in session) return session;

  if (session.status !== 'synthesizing') {
    return makeError('INVALID_ACTION', `Cannot run premortem when status is ${session.status}.`);
  }

  const domainTerms = getDomainTerms(session.problemStatement);
  const tokenCount = filteredTokens(failureAnalysis, domainTerms).length;
  if (tokenCount < PREMORTEM_MINIMUM_TOKENS) {
    return makeError('INVALID_ACTION', `Failure analysis is too short. Provide at least ${PREMORTEM_MINIMUM_TOKENS} substantive tokens.`);
  }

  session.failureAnalysis = failureAnalysis;
  session.status = 'premortem';
  session.activeChallenge = CLAIM_DECOMPOSITION_PROMPT;

  return buildSuccessResponse(session);
}
```

Add `'premortem'` case to the switch in `handleToolCall`:

```typescript
    case 'premortem': return handlePremortem(input, sm);
```

- [ ] **Step 5: Run premortem tests**

Run: `npx vitest run src/tool.test.ts`
Expected: Premortem tests PASS

- [ ] **Step 6: Write failing tests for updated complete action**

Add to `src/tool.test.ts`:

```typescript
describe('complete action with claims', () => {
  function driveToPremortem(sm: SessionManager): string {
    const start = handleToolCall({ action: 'start', problemStatement: 'How do we optimize performance?' }, sm) as SuccessResponse;
    const sid = start.sessionId;
    const thoughts = [
      'Database query latency measured at 450ms p99 with 12 percent cache miss rate across three primary shards during peak hours',
      'Frustrated exhausted overwhelmed angry anxious drained burned discouraged hopeless defeated stressed',
      'Cascading timeout failures destroy upstream service availability and eliminate graceful degradation paths entirely catastrophically',
      'Radical architecture migration toward event sourcing CQRS topology enables horizontal partitioning and eliminates coordination bottlenecks',
      'Vendor lock-in probability increases with proprietary connector adoption multiplying switching costs exponentially over contract duration',
      'Revenue uplift from reduced latency drives quarterly valuation growth and strengthens competitive ecosystem positioning substantially',
    ];
    for (const thought of thoughts) {
      handleToolCall({ action: 'think', sessionId: sid, thought }, sm);
    }
    handleToolCall({ action: 'synthesize', sessionId: sid }, sm);
    handleToolCall({
      action: 'premortem',
      sessionId: sid,
      failureAnalysis: 'The optimization failed because we focused exclusively on database latency without profiling the application layer serialization overhead which consumed seventy percent of total response time'
    }, sm);
    return sid;
  }

  it('rejects complete when status is synthesizing (must go through premortem)', () => {
    const sm = new SessionManager();
    const start = handleToolCall({ action: 'start', problemStatement: 'How do we optimize performance?' }, sm) as SuccessResponse;
    const sid = start.sessionId;
    const thoughts = [
      'Database query latency measured at 450ms p99 with 12 percent cache miss rate across three primary shards during peak hours',
      'Frustrated exhausted overwhelmed angry anxious drained burned discouraged hopeless defeated stressed',
      'Cascading timeout failures destroy upstream service availability and eliminate graceful degradation paths entirely catastrophically',
      'Radical architecture migration toward event sourcing CQRS topology enables horizontal partitioning and eliminates coordination bottlenecks',
      'Vendor lock-in probability increases with proprietary connector adoption multiplying switching costs exponentially over contract duration',
      'Revenue uplift from reduced latency drives quarterly valuation growth and strengthens competitive ecosystem positioning substantially',
    ];
    for (const thought of thoughts) {
      handleToolCall({ action: 'think', sessionId: sid, thought }, sm);
    }
    handleToolCall({ action: 'synthesize', sessionId: sid }, sm);
    const result = handleToolCall({
      action: 'complete',
      sessionId: sid,
      synthesis: 'Final synthesis text',
      claims: [{ claim: 'test claim', sourceHat: 'white' as const, falsifiable: true }],
    }, sm);
    expect('error' in result).toBe(true);
  });

  it('rejects complete with empty claims array', () => {
    const sm = new SessionManager();
    const sid = driveToPremortem(sm);
    const result = handleToolCall({
      action: 'complete',
      sessionId: sid,
      synthesis: 'Final synthesis text',
      claims: [],
    }, sm);
    expect('error' in result).toBe(true);
  });

  it('rejects complete with invalid sourceHat in claim', () => {
    const sm = new SessionManager();
    const sid = driveToPremortem(sm);
    const result = handleToolCall({
      action: 'complete',
      sessionId: sid,
      synthesis: 'Final synthesis text',
      claims: [{ claim: 'test', sourceHat: 'purple' as any, falsifiable: true }],
    }, sm);
    expect('error' in result).toBe(true);
  });

  it('succeeds with valid claims and produces correct summary', () => {
    const sm = new SessionManager();
    const sid = driveToPremortem(sm);
    const claims = [
      { claim: 'Database latency is the primary bottleneck', sourceHat: 'white' as const, falsifiable: true },
      { claim: 'Event sourcing will improve throughput', sourceHat: 'green' as const, falsifiable: true },
      { claim: 'Team morale is suffering from performance issues', sourceHat: 'red' as const, falsifiable: false },
    ];
    const result = handleToolCall({
      action: 'complete',
      sessionId: sid,
      synthesis: 'Migrate to event sourcing architecture with phased rollout',
      claims,
    }, sm) as SuccessResponse;
    expect(result.status).toBe('complete');
    expect(result.summary).toBeDefined();
    expect(result.summary!.failureAnalysis).toContain('serialization overhead');
    expect(result.summary!.verificationManifest).toHaveLength(3);
    expect(result.summary!.epistemicNotice).toContain('verified 0 factual claims');
    expect(result.summary!.epistemicNotice).toContain('2 of 3');
  });
});
```

- [ ] **Step 7: Run tests to verify they fail**

Run: `npx vitest run src/tool.test.ts`
Expected: FAIL — `complete` still gates on `synthesizing` and doesn't accept `claims`

- [ ] **Step 8: Update handleComplete in tool.ts**

Modify `handleComplete`:

1. Change the gate from `synthesizing` to `premortem`:

```typescript
  if (session.status !== 'premortem') {
    return makeError('INVALID_ACTION', `Cannot complete when status is ${session.status}.`);
  }
```

2. After synthesis validation, add claims validation:

```typescript
  if (!input.claims || input.claims.length === 0) {
    return makeError('INVALID_ACTION', 'claims array is required and must be non-empty.');
  }
  for (const c of input.claims) {
    if (!c.claim || c.claim.trim().length === 0) {
      return makeError('INVALID_ACTION', 'Each claim must have a non-empty claim field.');
    }
    if (!isValidHat(c.sourceHat)) {
      return makeError('INVALID_HAT', `Invalid sourceHat in claim: ${c.sourceHat}.`);
    }
    if (typeof c.falsifiable !== 'boolean') {
      return makeError('INVALID_ACTION', 'Each claim must have a boolean falsifiable field.');
    }
  }
```

3. Store claims on session and build updated summary:

```typescript
  session.claims = input.claims;
```

4. Update the `SessionSummary` construction to include the three new fields:

```typescript
  const falsifiableCount = input.claims.filter(c => c.falsifiable).length;
  const epistemicNotice = `This session explored ${session.hatOrder.length} perspectives but verified 0 factual claims. ${falsifiableCount} of ${input.claims.length} claims are marked as falsifiable but unchecked.`;

  const summary: SessionSummary = {
    problemStatement: session.problemStatement,
    problemCategory: session.problemCategory,
    hatOrder: session.hatOrder,
    thoughts: thoughtsRecord,
    provocationsUsed: provsRecord,
    tensions: session.tensions,
    synthesis,
    failureAnalysis: session.failureAnalysis!,
    verificationManifest: input.claims,
    epistemicNotice,
  };
```

- [ ] **Step 9: Run all tool tests**

Run: `npx vitest run src/tool.test.ts`
Expected: ALL PASS (premortem tests + updated complete tests + all existing tests)

- [ ] **Step 10: Commit**

```bash
git add src/session.ts src/tool.ts src/tool.test.ts
git commit -m "feat: premortem gate and claim decomposition in complete action"
```

---

### Task 3: Update MCP Schema + Integration Test

**Files:**
- Modify: `src/mcp.ts`
- Modify: `src/mcp.test.ts` (if schema tests exist)
- Modify: `src/index.test.ts`

**Interfaces:**
- Consumes: Updated `ToolInput` and `Claim` from Task 1, `handlePremortem` and updated `handleComplete` from Task 2
- Produces: Updated Zod schemas accepting `premortem` action, `failureAnalysis`, and `claims`; updated tool description; passing integration test with full `start → think×6 → synthesize → premortem → complete` lifecycle

- [ ] **Step 1: Update Zod schemas in mcp.ts**

1. Add `'premortem'` to the action enum in `toolListInputSchema`:

```typescript
  action: z.enum(['start', 'think', 'revisit', 'synthesize', 'premortem', 'complete']),
```

2. Add `failureAnalysis` and `claims` optional fields to `toolListInputSchema`:

```typescript
  failureAnalysis: optionalString,
  claims: z.array(z.object({
    claim: z.string(),
    sourceHat: hatSchema,
    falsifiable: z.boolean(),
  })).optional(),
```

3. Add premortem variant to `toolInputSchema` discriminated union (before the complete variant):

```typescript
  z.object({
    action: z.literal('premortem'),
    sessionId: nonEmptyString,
    failureAnalysis: nonEmptyString,
    problemStatement: optionalString,
    thought: optionalString,
    hat: optionalHatSchema,
    newInsight: optionalString,
    synthesis: optionalString,
    claims: z.array(z.object({
      claim: z.string(),
      sourceHat: hatSchema,
      falsifiable: z.boolean(),
    })).optional(),
  }),
```

4. Update the complete variant to include `claims`:

```typescript
  z.object({
    action: z.literal('complete'),
    sessionId: nonEmptyString,
    synthesis: nonEmptyString,
    claims: z.array(z.object({
      claim: z.string(),
      sourceHat: hatSchema,
      falsifiable: z.boolean(),
    })).min(1),
    problemStatement: optionalString,
    thought: optionalString,
    hat: optionalHatSchema,
    newInsight: optionalString,
    failureAnalysis: optionalString,
  }),
```

5. Update tool description:

```typescript
  description: 'Forces lateral/creative reasoning using Six Thinking Hats. Actions: start (submit problem), think (respond under current hat), revisit (re-examine completed hat), synthesize (get tension analysis), premortem (assume failure — required before completing), complete (submit synthesis with atomic claims).',
```

- [ ] **Step 2: Update the integration test in src/index.test.ts**

Update the lifecycle test to include premortem and claims:

After the `synthesize` call and its assertions, add:

```typescript
    // Pre-mortem
    const rPre = handleToolCall({
      action: 'premortem',
      sessionId,
      failureAnalysis: 'The synthesis failed because we assumed database optimization would solve application layer serialization bottlenecks without measuring where time was actually spent in the request lifecycle'
    }, sm) as SuccessResponse;
    expect(rPre.status).toBe('premortem');
    expect(rPre.challenge).toContain('atomic claims');
```

Update the `complete` call to include claims and change the gate from `synthesizing` to `premortem`:

```typescript
    // Complete
    const rComplete = handleToolCall({
      action: 'complete',
      sessionId,
      synthesis: 'Migrate to event sourcing with phased rollout targeting serialization bottlenecks first',
      claims: [
        { claim: 'Database latency is 450ms p99', sourceHat: 'white' as const, falsifiable: true },
        { claim: 'Event sourcing eliminates coordination bottlenecks', sourceHat: 'green' as const, falsifiable: true },
        { claim: 'Team is frustrated with current performance', sourceHat: 'red' as const, falsifiable: false },
      ],
    }, sm) as SuccessResponse;
    expect(rComplete.status).toBe('complete');
    expect(rComplete.summary).toBeDefined();
    expect(rComplete.summary!.failureAnalysis).toBeTruthy();
    expect(rComplete.summary!.verificationManifest).toHaveLength(3);
    expect(rComplete.summary!.epistemicNotice).toContain('verified 0');
    expect(Object.keys(rComplete.summary!.thoughts).length).toBe(6);
```

- [ ] **Step 3: Run full test suite**

Run: `npx vitest run`
Expected: ALL PASS — all existing tests + new premortem tests + updated complete tests + updated integration test

- [ ] **Step 4: Build TypeScript**

Run: `npx tsc --noEmit`
Expected: Zero errors

- [ ] **Step 5: Commit**

```bash
git add src/mcp.ts src/mcp.test.ts src/index.test.ts
git commit -m "feat: MCP schema and integration test for epistemic honesty upgrade"
```

---

## Self-Review Checklist

**Spec coverage:**
- ✅ State machine: `synthesizing → premortem → complete` — Task 1 (types), Task 2 (handlers)
- ✅ `premortem` action with validation and 20-token minimum — Task 2
- ✅ `complete` gates on `premortem` not `synthesizing` — Task 2
- ✅ `Claim` type with `{claim, sourceHat, falsifiable}` — Task 1
- ✅ `claims` array required and validated in complete — Task 2
- ✅ `SessionSummary` has `failureAnalysis`, `verificationManifest`, `epistemicNotice` — Task 1 (types), Task 2 (construction)
- ✅ `epistemicNotice` auto-generated by server with correct format — Task 2
- ✅ Zod schema updated with premortem action + claims — Task 3
- ✅ Tool description updated — Task 3
- ✅ Integration test covers full lifecycle including premortem — Task 3
- ✅ Visual state handling for premortem status — Task 2 (buildVisualState is data-driven from status, handles new status automatically via existing `else` fallback; explicit handling can be added if needed)
- ✅ Existing tests unchanged — all tasks preserve backwards compatibility

**Placeholder scan:** No TBD, TODO, or vague steps found.

**Type consistency:** `Claim`, `SessionSummary`, `ToolInput`, `Session` — same names and shapes across all three tasks.
