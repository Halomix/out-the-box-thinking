# Out-the-Box Thinking MCP Server — Design Spec

## Overview

An MCP server that forces AI models into lateral/creative reasoning using a **Provocation Engine** built on De Bono's Six Thinking Hats framework. Unlike Sequential Thinking MCP (which tracks linear thought chains), this server acts as a **conductor** — it controls the process, injects provocations the model wouldn't generate itself, detects when the model fails to shift perspective, and maps tensions between perspectives for creative synthesis.

## Core Principle

The server uses what it *actually is* (structured, external, random, mechanical) rather than pretending to be intelligent. Every mechanism is grounded in real capability:
- **Structure** → enforces hat coverage and ordering
- **Externality** → injects provocations the model can't self-generate
- **Randomness** → prevents predictable thinking patterns
- **Mechanical comparison** → detects perspective failure via text similarity

## Tool Interface

Single tool: `outOfTheBoxThinking`

### Shared Types

```typescript
type Hat = 'white' | 'red' | 'black' | 'yellow' | 'green' | 'blue';
type ProblemCategory = 'risk' | 'creative' | 'analytical' | 'interpersonal' | 'default';
```

These are the exact JSON string values used in all inputs and outputs — `hat`, `currentHat`, `hatProgress` keys, `hatOrder` elements, and `SessionSummary.problemCategory`.

### MCP Tool Input Schema

```typescript
{
  action: 'start' | 'think' | 'revisit' | 'synthesize' | 'complete';
  problemStatement?: string;   // required for 'start', ignored otherwise
  sessionId?: string;          // required for all actions except 'start'
  thought?: string;            // required for 'think'
  hat?: Hat;                   // required for 'revisit' — must be a completed hat
  newInsight?: string;         // required for 'revisit'
  synthesis?: string;          // required for 'complete'
}
```

The `action` field is the discriminator. The server validates that required fields for each action are present and returns `INVALID_ACTION` with a descriptive message if not.

**Empty string rejection:** All string fields are validated for non-empty content after trimming. A field that is present but empty (e.g., `problemStatement: ""` or `thought: "  "`) is treated as missing and returns `INVALID_ACTION`.

### Actions

| Action | Parameters | Behavior |
|---|---|---|
| `start` | `problemStatement: string` | Opens session. Categorizes problem. Selects hat order. Returns first hat assignment + provocation. |
| `think` | `sessionId: string`, `thought: string` | Submits thinking under current hat. Server runs contrast detection → advances to next hat OR pushes back. When the last hat passes, status moves to `ready_to_synthesize`; the response has `currentHat: null`, `challenge` set to a transition prompt ("All perspectives explored. Call synthesize to see where they diverge."), and `pushback: false`. |
| `revisit` | `sessionId: string`, `hat: Hat`, `newInsight: string` | Re-opens a previously completed hat with fresh perspective. See **Revisit State Management** below. When `currentHat` is null (`ready_to_synthesize`), the response replays the transition prompt as `challenge` instead of a hat provocation. |
| `synthesize` | `sessionId: string` | Only available when status is `ready_to_synthesize`. Returns tensions (hat pairs with highest lexical divergence) and a synthesis challenge prompt. Status moves to `synthesizing`. |
| `complete` | `sessionId: string`, `synthesis: string` | Submits the model's final synthesis. Server stores it, marks status `complete`, and returns the full session summary (all hat thoughts, tensions, and final synthesis). |

### Return Schema

**Success response:**
```typescript
{
  sessionId: string;
  currentHat: Hat | null;    // null when status is 'ready_to_synthesize', 'synthesizing', or 'complete'
  hatProgress: Record<Hat, 'pending' | 'in_progress' | 'completed'>;
  challenge: string | null;  // the provocation, pushback, or synthesis prompt. Null only on `complete`.
  pushback: boolean;         // true if server rejected the `think` response (minimum length failure OR similarity threshold exceeded). False for all non-`think` success responses.
  tensions?: TensionPair[];  // only on synthesize — see Tension Mapping
  summary?: SessionSummary;  // only on complete — see below
  status: 'in_progress' | 'ready_to_synthesize' | 'synthesizing' | 'complete';
}

interface SessionSummary {
  problemStatement: string;
  problemCategory: ProblemCategory;
  hatOrder: Hat[];
  thoughts: Record<Hat, string[]>;       // all thoughts per hat (including revisits)
  provocationsUsed: Record<Hat, string[]>;
  tensions: TensionPair[];               // the top 3 divergent pairs
  synthesis: string;                     // the model's final synthesis
}
```

`SessionSummary` is the complete session record — everything the model submitted plus the server's structural analysis. It lets the model (or a downstream tool) reference the full reasoning arc.

**Error response:**
```typescript
{
  error: true;
  code: 'SESSION_NOT_FOUND' | 'SESSION_EXPIRED' | 'INVALID_ACTION' | 'INVALID_HAT';
  message: string;          // human-readable explanation
}
```

**Error behavior:**
- `SESSION_NOT_FOUND` / `SESSION_EXPIRED`: returned when sessionId doesn't match an active session or TTL has elapsed. Client must call `start` again.
- `INVALID_ACTION`: returned when action is not valid for current status (e.g., `synthesize` called when hats are incomplete, `complete` called before `synthesize`).
- `INVALID_HAT`: returned when `revisit` names a hat that hasn't been completed yet.

## Six Thinking Hats — Definitions & Provocations

### White Hat — Analyst
**Purpose:** Separate known facts from assumptions. Identify missing data.
**Provocations (sample):**
- "What would change if the opposite of your core assumption were true?"
- "List only what you can prove. Everything else is a guess — label it as one."
- "What data would make this problem disappear? Does that data exist?"
- "Name one thing you're treating as a constraint. Who decided it was one?"
- "What would a skeptical auditor ask you to source?"

### Red Hat — Gut/Intuition
**Purpose:** Emotional reactions, hunches, discomfort. No justification allowed.
**Provocations (sample):**
- "Ignore logic. What does this problem *smell* like?"
- "What's the thing you're not saying because it sounds irrational?"
- "If you had to bet your reputation on one approach *right now*, which and why?"
- "What part of this makes you uncomfortable? Don't explain it — just name it."
- "First instinct, no editing: what's the real problem here?"

### Black Hat — Devil's Advocate
**Purpose:** Risks, failure modes, unspoken fears, embarrassing scenarios.
**Provocations (sample):**
- "What's the failure mode nobody talks about because it's embarrassing?"
- "Assume this ships and fails. Write the post-mortem headline."
- "Who gets hurt by this solution? Not 'nobody' — think harder."
- "What's the laziest version of this that would still get approved?"
- "In what world does this make the problem worse?"

### Yellow Hat — Optimist
**Purpose:** Hidden opportunities, unexpected upsides, reframing problems as assets.
**Provocations (sample):**
- "What if this 'problem' is actually the solution to something else?"
- "What's the most exciting version of this that's still realistic?"
- "Who would celebrate this change? Why? What do they see that you don't?"
- "What becomes possible if this works that wasn't possible before?"
- "What adjacent opportunity does this unlock that nobody's mentioned?"

### Green Hat — Provocateur
**Purpose:** Wild alternatives, impossible ideas, constraint removal.
**Provocations (sample):**
- "How would this be solved if technology didn't exist?"
- "Combine this problem with something completely unrelated. What happens?"
- "What's the most absurd solution you can think of? Now find the kernel of truth in it."
- "Remove the biggest constraint. What do you build now?"
- "How would a 5-year-old solve this? A comedian? A civil engineer?"

### Blue Hat — Meta/Process
**Purpose:** Step back from content. Which perspective is being ignored? What's the real question?
**Provocations (sample):**
- "Which hat's thinking are you most tempted to ignore? That's the one that matters."
- "Restate the original problem. Has it changed? Should it?"
- "State what problem you've been solving. Now ask: is that the right problem?"
- "What question hasn't been asked yet?"
- "If you had to throw away everything so far and keep one insight, which?"

## Dynamic Hat Ordering

### Problem Categorization

The server categorizes the problem statement by scanning for keyword sets. Keywords are matched case-insensitively against the `problemStatement`.

| Category | `ProblemCategory` value | Keywords |
|---|---|---|
| Risk/safety | `'risk'` | risk, danger, fail, break, secure, vulnerability, compliance, safety, threat, downtime, breach |
| Creative/open-ended | `'creative'` | create, design, invent, brainstorm, explore, imagine, new, novel, idea, innovate, reimagine |
| Analytical/technical | `'analytical'` | optimize, debug, analyze, measure, performance, architecture, scale, migrate, refactor, data |
| Interpersonal/political | `'interpersonal'` | team, stakeholder, conflict, negotiate, convince, adoption, culture, trust, politics, morale |

**Precedence:** Count keyword matches per category. Highest count wins. On tie, fall through to `default`. If no keywords match, use `default`.

### Full Hat Sequences

Each category defines a complete 6-hat order, not just a starting hat:

| `ProblemCategory` | Full Sequence | Rationale |
|---|---|---|
| `'risk'` | Black → White → Red → Yellow → Green → Blue | Surface fears, ground in facts, check gut, find upside, get creative, integrate |
| `'creative'` | Green → Red → Yellow → White → Black → Blue | Diverge first, feel it out, find opportunity, reality-check, stress-test, integrate |
| `'analytical'` | White → Black → Red → Green → Yellow → Blue | Facts first, find flaws, gut-check, break out of the box, find upside, integrate |
| `'interpersonal'` | Red → White → Black → Yellow → Green → Blue | Emotions first, then facts, then risks, then upside, then creativity, integrate |
| `'default'` | Blue → White → Red → Green → Black → Yellow | Meta-first ("what's the real question?"), then full cycle ending on opportunity |

**Blue Hat as integrator:** Blue always appears last *except* in the `default` category where it starts (because the problem needs framing). When Blue starts, it acts as a framing hat ("What's the real question?"). When Blue ends, it acts as an integrator ("Which perspective are you ignoring?"). Same hat, different provocation bank selected by position.

## Contrast Detection

### Tokenization

1. Lowercase the response
2. Split on whitespace and punctuation into tokens
3. Remove English stop words (the, is, a, an, etc. — ~150 words)
4. Remove **problem-domain terms**: words that also appear in the `problemStatement` (tokenized the same way). These are shared vocabulary, not evidence of perspective repetition.
5. Store the resulting word set per hat

### Minimum Response Length

Hat-specific minimum token counts (non-stop-word tokens after filtering):

| Hat | Minimum Tokens | Rationale |
|---|---|---|
| Red | **5** | Red Hat is explicitly terse — gut reactions, not essays. "Don't explain it — just name it." |
| Blue | 10 | Meta-observations can be concise |
| White, Black, Yellow, Green | 20 | These hats require substantive exploration |

If a response falls below its hat's minimum, the server issues a length pushback instead of running similarity. Pushback message varies by hat:
- Red Hat: "Even a gut reaction needs more than a word. Name the feeling and what triggered it."
- All others: "That's too brief to be a real perspective shift. Go deeper — give this hat a full response."

**Length pushback and provocation tracking:** Length pushbacks do not consume a provocation from the hat's bank and do not append to `provocationsUsed`. The static length message is stored in `activeChallenge` (for revisit replay). If the model submits repeated short responses, it will receive the same length pushback each time — this is intentional, as the issue is response length, not perspective.

### Similarity Computation

After each hat response (that passes minimum length):

1. Compute pairwise Jaccard similarity against all completed hats: `|A ∩ B| / |A ∪ B|`
2. Apply **hat-pair-specific thresholds** (some pairs are naturally more similar):

| Hat Pair | Threshold | Rationale |
|---|---|---|
| White ↔ Black | 0.50 | Both deal in analysis — higher bar before flagging |
| Red ↔ Black | 0.50 | Both deal in negativity — higher bar |
| White ↔ Red | 0.35 | Should be very different — lower bar |
| Green ↔ any | 0.30 | Creative hat should diverge sharply — lowest bar |
| All other pairs | 0.40 | Default threshold |

3. If similarity exceeds the pair-specific threshold → pushback
4. If no threshold is exceeded, accept the response and persist its pairwise scores for tension mapping

### `think` Response State Transitions

`think` responses are either rejected as pushbacks or accepted as completed hat thinking:

1. **Length pushback:** If the response fails the current hat's minimum token count, the server returns `pushback: true`, sets `challenge` and `activeChallenge` to the hat-specific length message, and does **not** append the thought, update `wordSets`, store similarity scores, advance `currentHatIndex`, or change `hatProgress`.
2. **Similarity pushback:** If the response passes length validation but exceeds a pair-specific similarity threshold, the server returns `pushback: true`, sets `challenge` and `activeChallenge` to the composed pushback challenge, and does **not** append the thought, replace the prior `wordSet`, advance `currentHatIndex`, or mark the hat completed. Pairwise scores from the rejected response may be computed for deciding the pushback, but they are not persisted in `similarities`.
3. **Accepted response:** If the response passes length and similarity validation, the server appends it to `thoughts[currentHat]`, stores the filtered word set in `wordSets[currentHat]`, persists pairwise scores against completed hats in `similarities`, marks the current hat `completed`, and advances to the next hat.
4. **Next hat available:** If another hat remains, the server marks that hat `in_progress`, sets `currentHat` to it, selects its initial provocation, stores that provocation in `activeChallenge`, and returns it as `challenge` with `pushback: false`.
5. **No hats remain:** If the accepted response completed the final hat, the server sets `status: 'ready_to_synthesize'`, `currentHat: null`, `challenge` and `activeChallenge` to the transition prompt, and `pushback: false`.

### Pushback Templates

Selected based on which hat pair triggered the pushback:
- White ≈ Red: "Your emotional response reads like a facts list. Stop analyzing. What *feels* wrong?"
- Green ≈ White: "That's not creative — it's a logical extension. Break something. Be unreasonable."
- Green ≈ Black: "You're listing risks, not ideas. Forget what could go wrong — what could go impossibly right?"
- Black ≈ Red: "You're dressing up fear as analysis. Separate the emotion from the risk."
- Yellow ≈ White: "You're listing features, not opportunities. What does this *unlock* that nobody's thinking about?"
- Any unlisted pair: "Your {currentHat} response overlaps too much with your {previousHat} thinking. These are supposed to be different lenses — push further."

## Tension Mapping

The server does NOT extract claims or detect semantic contradictions — that would require LLM calls, which is a non-goal. Instead, it uses lexical divergence as a *proxy* for perspective difference and delegates the actual synthesis to the model.

After all hats complete, the server:

1. Ranks all hat pairs by Jaccard similarity (ascending — lowest similarity = most divergent)
2. Selects the **top 3 most divergent pairs** as tension candidates
3. For each pair, constructs a template-based challenge that names the two hats and asks the model to reconcile them:
   - "Your {hatA} and {hatB} perspectives diverged the most. Re-read both. Where do they pull in opposite directions? The solution lives in that friction."
   - "Your {hatA} thinking and your {hatB} thinking barely overlap. That means they saw different things. What would a solution that honors both look like?"
4. Returns these as `TensionPair[]`:

```typescript
interface TensionPair {
  hatA: Hat;
  hatB: Hat;
  similarity: number;     // the Jaccard score (low = high divergence)
  challenge: string;       // template-based prompt, no claim extraction
}
```

The model does the hard work of synthesis — the server just points it at the right friction points.

## Session State

```typescript
interface Session {
  id: string;
  problemStatement: string;
  problemCategory: ProblemCategory;
  hatOrder: Hat[];
  currentHatIndex: number;
  thoughts: Map<Hat, string[]>;
  provocationsUsed: Map<Hat, string[]>; // hat provocation bank entries served for this hat (initial + pushback re-prompts). Does NOT include pushback templates or length rejection messages — only bank provocations, for no-repeat tracking and exhaustion.
  activeChallenge: string | null;      // the last challenge string returned to the model (whatever was in the `challenge` field). Updated only on non-`complete` SUCCESS responses. Error responses never mutate session state. Set to null on `complete`. Used by revisit replay.
  wordSets: Map<Hat, Set<string>>;
  similarities: Map<string, number>; // "white:red" → 0.23
  tensions: TensionPair[];
  synthesis: string | null;  // model's final synthesis, set by `complete` action
  status: 'in_progress' | 'ready_to_synthesize' | 'synthesizing' | 'complete';
  createdAt: Date;
}
```

Sessions are in-memory with TTL-based cleanup (default: 1 hour). No persistence needed.

### Provocation Selection & Exhaustion

Provocations are tracked per hat, per session. The selection rules:

1. **Initial provocation:** When a hat becomes active, the server randomly selects one provocation from that hat's bank that has not been used in this session for this hat. The selection is appended to `provocationsUsed[hat]`.
2. **Pushback challenge composition:** When contrast detection triggers a pushback, the returned `challenge` string is the **pair-specific pushback template** (from Contrast Detection section) followed by a newline and a different unused provocation from the current hat's bank as a concrete re-prompt. Only the **provocation** is appended to `provocationsUsed[hat]` (the template is not a bank entry and is not tracked for no-repeat purposes).
3. **No repeats within a hat:** A provocation is never served twice for the same hat in the same session.
4. **Exhaustion:** When the server needs a provocation (initial or pushback re-prompt) and the hat's bank is fully used, it substitutes the generic exhaustion message: "You've heard every prompt I have for this perspective. Try approaching it from a completely different angle than anything you've said so far." For similarity pushbacks, this means: pair-specific template + newline + generic exhaustion message. Nothing is appended to `provocationsUsed`. No error — the session continues.
5. **Cross-hat independence:** Provocation tracking is per-hat. Using a White Hat provocation doesn't affect the Red Hat pool.
6. **Revisit provocations:** When `revisit` is called, no new provocation is served — the model is bringing its own new insight. The server replays `activeChallenge` (the last actionable challenge sent for the session), not the revisited hat's. See Revisit State Management for details.

Each hat bank should contain at least **8 provocations** to support the initial selection plus several pushback rounds without exhaustion.

### Revisit State Management

When `revisit` is called with a completed hat:

1. **Validation:** The named hat must have status `completed`. If not → `INVALID_HAT` error.
2. **`thoughts`:** The `newInsight` is appended to the hat's thought array (previous thoughts are preserved, not overwritten).
3. **`wordSets`:** The hat's word set is recomputed as the union of all its thoughts (original + new insight). This means the revisited hat's similarity profile changes.
4. **`similarities`:** All pairwise scores involving the revisited hat are recomputed against the updated word set.
5. **`currentHatIndex`:** Not changed. The revisit is a side-step, not a sequence change. After processing the revisit, the server replays `activeChallenge`. When `currentHat` is non-null (`in_progress`), this is the last provocation or pushback for that hat. When `currentHat` is null (`ready_to_synthesize`), this is the transition prompt. The server does not generate a new provocation as a result of a revisit.
6. **`hatProgress`:** The revisited hat stays `completed`. It doesn't reopen — the model already committed a full response; the revisit adds to it.
7. **`status`:**
   - `in_progress` → remains `in_progress`
   - `ready_to_synthesize` → remains `ready_to_synthesize` (revisiting doesn't un-complete hats)
   - `synthesizing` → returns `INVALID_ACTION`. Once tensions are generated, the session is committed to synthesis. Revisiting would invalidate the tension pairs already delivered to the model. To explore further, start a new session.
   - `complete` → returns `INVALID_ACTION`. The session is closed.

## Project Structure

```
out-the-box-thinking/
├── src/
│   ├── index.ts              # MCP server entry, stdio transport
│   ├── tool.ts               # tool definition and request routing
│   ├── session.ts            # session manager (create, get, cleanup, TTL)
│   ├── hats/
│   │   ├── types.ts          # Hat enum, HatDefinition, ProblemCategory
│   │   ├── definitions.ts    # 6 hat definitions + provocation banks
│   │   └── ordering.ts       # problem categorization + hat ordering
│   ├── engine/
│   │   ├── contrast.ts       # tokenization, Jaccard similarity, pushback
│   │   ├── tension.ts        # tension detection + synthesis challenge gen
│   │   └── provocation.ts    # random provocation selection (no repeats)
│   └── prompts/
│       └── synthesis.ts      # synthesis challenge templates
├── package.json
├── tsconfig.json
└── README.md
```

## Dependencies

- `@modelcontextprotocol/sdk` — MCP server SDK
- `uuid` — session ID generation
- No other runtime dependencies. Contrast detection and tokenization are hand-rolled (simple word splitting + stop word list — no NLP library needed).

## Distribution

- Published to npm as `out-the-box-thinking`
- Configured in Claude Desktop / any MCP client via:
```json
{
  "mcpServers": {
    "out-the-box-thinking": {
      "command": "npx",
      "args": ["-y", "out-the-box-thinking"]
    }
  }
}
```

## Non-Goals

- No LLM calls from the server — all analysis is mechanical (tokenization, Jaccard similarity, template selection). The server identifies *where* perspectives diverge; the model does the semantic work of understanding *what* they mean and synthesizing them.
- No persistence — sessions are ephemeral
- No multi-user — single process, in-memory
- No web UI — it's a tool, not an app
