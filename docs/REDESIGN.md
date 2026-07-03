# Redesign: convergence-first Six Hats (2026-07-01)

## Diagnosis of the previous design

Evidence: 409-record baseline (deepseek-chat), reproduced on deepseek-v4-flash
(`eval/results/quick-baseline-v4flash.json`), plus code reading.

| Finding | Evidence |
|---|---|
| The gate machinery added **no diversity** | within-session diversity 0.489 (tool) vs 0.488 (plain six-hats prompts) |
| …while **halving usefulness** | 4.99 vs 7.81 LLM-judged usefulness (bare model: 8.58), d = −2.06 |
| Novelty gain was modest | 8.41 vs 7.49 — mostly attributable to prompts, not gates |
| Workflow cost was high | 11–15 LLM calls per session, up to 5+ pushback rejections |

Root causes identified in the code:

1. **Hard content rejection.** Jaccard and embedding-distance gates rejected
   accepted-quality work for *overlapping* with another hat, forcing re-rolls
   that drifted away from the problem. Divergence was optimized for its own
   sake (Goodhart on the diversity metric).
2. **Anti-convergent synthesis prompt.** "Don't pick a winner — find the
   solution that couldn't exist without the tension" optimizes for
   tension-integration, not for answering the user's question.
3. **Fake-measured tensions.** "Most divergent pairs" came from Jaccard
   dissimilarity between hats that use disjoint vocabularies by design —
   noise presented as signal, then used as the organizing structure of the
   synthesis.
4. **Forced random stimulus.** Mandatory connection to a random noun
   (a known usefulness cost in the literature) polluted the Green Hat content
   that fed the synthesis.
5. **Premortem that couldn't change the answer.** The failure analysis was
   stored but the prompts never told the model to revise its synthesis in
   response.
6. **Heavyweight server.** An optional ONNX embedding model, async gate
   logic, and uncalibrated thresholds ("TODO: calibrate") lived in the
   serving path while demonstrably adding nothing.

## Design principle: force process, suggest content

The tool keeps hard control over the *shape* of the reasoning and gives up
hard control over its *content*:

**Forced (blocking):**
- The six-perspective sequence, ordered by problem category (unchanged).
- Length/substance floor per hat (unchanged).
- Green Hat fluency: at least 3 enumerated ideas in one response — checked
  structurally (numbered/bulleted lines), never semantically.
- Premortem before completion (unchanged), now feeding a revision.
- Claim manifest with evidence/method requirements (unchanged).

**Suggested (advisory):**
- Cross-hat overlap: detected with the same Jaccard machinery, but reported
  as a "Note: …" attached to the next challenge instead of a rejection.
- Random stimulus: offered as an "optional spark — ignore it otherwise".
- Personas: unchanged (cheap diversity, framed as perspective not expertise).

**Removed:**
- All embedding machinery from the serving path (still used by eval scorers).
  The server is again fully deterministic and synchronous.
- The 3-turn Green Hat fluency gate with embedding-distance rejection
  (threshold was never calibrated; a distinct-but-related idea could not
  reliably pass it).
- Jaccard-ranked "most divergent pair" tensions.

**Rewritten:**
- **Synthesis challenge** anchors to the original problem verbatim, demands a
  concrete actionable recommendation, tells the model to *discard* hat
  content that doesn't serve the answer, and requires stating assumptions.
- **Tensions** are the two canonical Six Hats oppositions — risk↔upside
  (black↔yellow) and invention↔fact (green↔white) — each phrased as a
  concrete integration job. Deterministic, honest, always applicable.
- **Premortem → revision.** The post-premortem challenge instructs the model
  to revise the draft so it survives the named failure modes, then submit the
  revised synthesis with claims. The final answer now benefits from the
  stress test.

## Evaluation method

- Arms: `this-tool` vs `manual-six-hats` (same prompts, no mechanism) — the
  causal control for the architecture.
- Phases: baseline (pre-redesign code) vs upgraded, same model
  (`deepseek/deepseek-v4-flash` via OpenRouter), same 10 problems
  (train+heldout, one per category), n=2.
- Scores per record: DAT-style distance-to-problem, within-session diversity
  (embedding-based, objective), absolute LLM-judge usefulness/novelty
  (secondary), LLM calls, pushback count.
- Primary comparison: **pairwise, position-swapped LLM judging**
  (`eval/judge-pairs.ts`) of matched syntheses — baseline-tool vs
  upgraded-tool, and tool vs manual within each phase. Win rates with
  bootstrap CIs; split verdicts count 0.5 (position-bias-robust).

## Results (2026-07-02)

See README for the full tables. Summary: the redesign moved the tool's
pairwise usefulness win rate against the plain-prompts control from 18% to
80%, won 19/20 head-to-head usefulness pairs against the old server, kept a
significant novelty edge over the control (65% pairwise; +0.90 [0.50, 1.30]
absolute), kept significant diversity/divergence gains, and cut workflow cost
(10.0 vs 12.7 LLM calls, zero pushbacks vs 2.2 per session). The old server
retains higher judged novelty head-to-head (67% for baseline) — that is the
forced-stimulus weirdness deliberately traded away because it came bundled
with the usefulness collapse.

Known limitations: single judge model (same family as the generator), n=20
pairs per comparison, proxy outcomes (no real-world decision quality), style
bias only partially mitigated by the pairwise+swap protocol, and the
green-hat structural gate went unexercised in the eval (the model always
complied first try — it fired only in unit tests and the debug script).
