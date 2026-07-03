# out-the-box-thinking

MCP server for structured lateral thinking using Six Thinking Hats, ending in a
convergent, actionable answer.

The tool is intentionally mechanical: it manages state, prompts, structural
gates, tension prompts, a pre-mortem/revision step, and a claim manifest. It
never calls an LLM itself — the calling model supplies all content.

## Design principle: force process, suggest content

Hard gates exist only for the *shape* of the reasoning; the *content* is
nudged, never rejected:

**Forced (blocking):**
- Six perspectives in sequence — White (facts), Red (gut), Black (risks),
  Yellow (upside), Green (invention), Blue (meta) — ordered by problem
  category.
- A substance floor per hat (token minimums; rejects one-liners).
- Green Hat fluency: at least 3 distinct ideas as a numbered list in one
  response, checked structurally.
- A pre-mortem before completion, followed by a **revision** of the draft
  synthesis so the final answer survives the failure modes it surfaced.
- A claim manifest: atomic claims with falsifiability, verification status,
  and evidence/method where claimed — plus an epistemic notice that the tool
  verified nothing itself.

**Suggested (advisory):**
- Cross-hat overlap (Jaccard) produces a "Note: …" on the next challenge
  instead of rejecting the response.
- Green Hat random stimulus is an "optional spark — ignore it otherwise".
- Concrete personas rotate per hat as diversity instruments, not expertise
  claims.

**The synthesis stage converges.** The challenge restates the original
problem verbatim, demands a recommendation someone could act on, instructs the
model to discard hat content that doesn't improve the answer, requires stating
assumptions, and poses the two canonical tensions to resolve: risk↔upside
(Black↔Yellow) and invention↔fact (Green↔White).

See `docs/REDESIGN.md` for the full diagnosis of the previous design and the
rationale for each change. Headline: hard similarity gates and forced stimuli
added no measurable diversity over plain six-hats prompts while roughly
halving LLM-judged usefulness — so they were demoted to advisories.

## Workflow

1. `start { problemStatement }` → session, first hat, challenge
2. `think { sessionId, thought }` × 6 — one per hat (Green needs a numbered
   list of 3+ ideas)
3. `revisit { sessionId, hat, newInsight }` — optional, adds to a completed hat
4. `synthesize { sessionId }` → tensions + convergence challenge; draft your
   answer
5. `premortem { sessionId, failureAnalysis }` — how does the draft fail?
6. `complete { sessionId, synthesis, claims }` — revised synthesis + claim
   manifest → full session summary

## Commands

```bash
npm test               # unit/behavior tests (vitest)
npm run build          # compile to dist/
npm run eval:quick     # paired eval: this-tool vs manual-six-hats
npm run eval:judge     # judge eval/results/quick-upgraded.json with default arms
```

The eval harness reads provider keys from `.env.local` or the environment
(`OPENROUTER_API_KEY` > `DEEPSEEK_API_KEY` > local Ollama). Results are
written to `eval/results/`, which is gitignored. Keep keys out of committed
files.

Typical eval flow:

```bash
npx tsx eval/quick.ts --split=both --n=2 --out=my-run.json --resume
npx tsx eval/judge-pairs.ts --a=my-run.json --armA=this-tool --armB=manual-six-hats
# before/after across code versions (same arm, matched problems/runs):
npx tsx eval/judge-pairs.ts --a=baseline.json --b=my-run.json --arm=this-tool
```

## Evaluation results (2026-07-02)

Setup: 10 problems (one train + one held-out per category), 2 runs each,
`deepseek/deepseek-v4-flash` via OpenRouter for both generation and judging.
Baseline = the pre-redesign server (hard gates, forced stimulus, 3-turn green
fluency, tension-integration synthesis). Control = `manual-six-hats` (same hat
prompts, no mechanism). Quick eval records include full transcripts for offline
judging (`eval/results/`, gitignored). Full battery records are slim summaries
unless the harness is changed to retain transcripts.

**Paired diffs, this-tool minus manual-six-hats (absolute 1–10 judge, n=20):**

| Measure | Baseline server | Redesigned server |
|---|---:|---:|
| Usefulness | **−3.85** [−4.65, −3.05] | **−0.20** [−0.75, +0.40] |
| Novelty | +1.30 [0.95, 1.65] | +0.90 [0.50, 1.30] |
| Within-session diversity | +0.109 [0.082, 0.137] | +0.077 [0.045, 0.116] |
| DAT distance-to-problem | +0.115 [0.089, 0.141] | +0.080 [0.058, 0.104] |
| LLM calls / session | 12.7 (2.2 pushbacks) | 10.0 (0 pushbacks) |

**Pairwise position-swapped judging (win rates, 20 matched pairs each):**

| Comparison | Usefulness | Novelty |
|---|---:|---:|
| Baseline tool vs manual | 18% [10, 28] | 93% [85, 98] |
| **Redesigned tool vs manual** | **80% [68, 93]** | **65% [50, 78]** |
| Redesigned vs baseline tool (head-to-head) | **98% [93, 100]** | 33% [23, 43] |

Reading: the old architecture made answers dramatically less useful than
plain six-hats prompting (18% win rate) in exchange for judged novelty. The
redesign eliminates the usefulness cost entirely — it now *beats* plain
prompting on usefulness (80%, likely the premortem→revision stage, which the
control lacks) while keeping a real novelty and diversity edge. Head-to-head,
the redesigned tool's answers are more useful than the old tool's in 19/20
pairs. The old tool retains higher judged "novelty" — that is the forced
random-stimulus weirdness the redesign deliberately traded away. Held-out
problems show the same pattern as train (usefulness diff +0.10, novelty
+1.20), so this is not prompt overfitting.

## Known limitations

- Judged usefulness/novelty are proxies; no real-world decision outcomes.
- Pairwise judging uses a single judge model; position bias is controlled by
  swapping, style bias only partially.
- Sessions are in-memory; a stdio server restart loses state.
- Claim verification is self-reported by the calling model; the tool does not
  independently verify claims and says so in its epistemic notice.
