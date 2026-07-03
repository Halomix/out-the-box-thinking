# Upgraded Implementation Plan — out-the-box-thinking MCP

> **Superseded (2026-07-02).** The embedding-gate architecture this plan
> proposed was built, measured, and found to impose a severe usefulness cost
> with no diversity gain over plain hat prompts. See `docs/REDESIGN.md` for
> the diagnosis, the replacement design (advisory gates, convergence-first
> synthesis, premortem→revision), and the before/after eval results. This
> document is kept as a record of the research that informed the eval harness.

## Premise

The current design's biggest ideas are right — externality, structure, mechanical honesty. Its three scientific weaknesses are: (1) Jaccard word overlap is a weak, gameable proxy for perspective shift; (2) Six Thinking Hats has thinner evidence than the techniques it ignores; (3) there is no empirical exit gate — tests verify the mechanism, not the design.

This plan addresses all three. The exit gate is a measured, statistically meaningful lift over baselines on held-out problems — not a spec checklist. Every design claim becomes an experiment.

## What the research changed (verified, not asserted)

1. **DSI is word-level, not sentence-level.** The 72%-variance figure (Johnson et al. 2022, *Behavior Research Methods*) is for *word-pair* cosine distance inside a finished narrative predicting human creativity ratings on the Short Story Task. Sentence-level mean cosine distance is a derivative measure, not the validated one. Both are defensible — they need different framing. We use "DSI-inspired," not "DSI-validated."

2. **Persona prompting is volatile for quality, supported for diversity.** Multiple 2025-26 papers show personas can *hurt* quality ("You are a brilliant mathematician" — −6.1% with Gemini in math; negated personas often match positive ones). But persona-conditioned multi-agent Sparks produce **+4.1/10 diversity gain** (Doudkin et al. 2025, "Spark Effect"). Personas-as-diversity-instruments survive; personas-as-expertise do not.

3. **LLM-judge is worse than assumed.** LitBench: best zero-shot judge (Claude 3.7 Sonnet) hits only 73% human agreement on creative writing; style bias (0.10–0.76) dominates position bias. LLM-judge is demoted to optional sanity check. Objective scorers are primary.

4. **Random stimulus has the strongest direct LLM evidence.** Mehrotra & Parab 2024: ~40% originality lift from associative thinking, with a usefulness cost. The "one-hop" variant recovers usefulness. This is the highest-evidence upgrade.

5. **DAT (Divergent Association Task)** is the validated objective creativity measure — generate unrelated words, compute mean pairwise semantic distance. More directly applicable to the tool's purpose than DSI.

6. **Embedding stack is viable in Node.** `@huggingface/transformers` v3.7.1, `onnx-community/all-MiniLM-L6-v2-ONNX`, q8 dtype (q4f16 has a known ONNX runtime graph-fusion bug on Node — transformers.js issue #1567). 384-dim, ~23MB, caches at `~/.cache/huggingface`.

## The four flaws this plan fixes (from self-critique)

- **The provocations-only control arm** — without it, a positive result is uninterpretable (can't attribute lift to mechanism vs. prompts).
- **N=30 was a folklore number** — replaced with pilot-then-power-analysis adaptive design.
- **Proxy vs. outcome** — the harness measures divergence, not real-world problem-solving. Named as a limitation; usefulness scorer added.
- **Cut-on-no-lift is unconditional** — any upgrade that doesn't produce a significant lift on primary measures is cut, full stop.

---

## Phase 0 — Shared scorer module

Built first. The harness (Phase 1) and the server (Phase 2b) both depend on it.

### Pin the embedding stack
- `@huggingface/transformers` v3.7.1
- `onnx-community/all-MiniLM-L6-v2-ONNX`, **q8** dtype
- 384-dim, ~23MB, caches at `~/.cache/huggingface`

### New file: `src/engine/embeddings.ts`
- `embed(text): Promise<Float32Array>` — lazy-loads model on first call
- `cosine(a, b): number`
- `datScore(texts): number` — mean pairwise cosine distance (DAT-style, primary objective scorer)
- `meanCosineDistance(texts): number` — across-hat sentence-level diversity (DSI-inspired, primary objective scorer)
- `isReady(): boolean` — model load status

### Graceful degradation
If model load fails, `embed()` returns a sentinel; callers fall back to Jaccard with a logged warning. The tool must still work offline / on minimal installs. No "light mode / full mode" framing — one install, optional peer dep, `try/catch` fallback.

---

## Phase 1 — Eval harness (runs against the current Jaccard server first)

### Problem battery
30 problems, 5 categories × 6, split **20 train / 10 held-out**. Held-out is the generalization check (acknowledged as a smoke test at this size — 10 problems can't provide confident generalization, but can catch gross overfitting).

### Four arms
1. **Bare model** — same prompt, no tool
2. **`sequential-thinking` MCP**
3. **This tool — current Jaccard version** (the pre-embedding baseline every upgrade must beat)
4. **Manual six-hats (provocations-only)** — the harness acts as the state machine but skips the contrast engine, length gates, and pushback. Provocations fed in sequence, responses collected, no pushback ever issued. **This is the causal test: does the contrast/pushback mechanism add value over structured prompting alone?** Without it, a positive result could be entirely explained by "good prompts" and the clever mechanism is unvalidated.

### Scorers (primary → optional)
- **DAT-style distance-to-problem** (primary) — semantic distance between each hat response and the problem statement. Higher = more divergent reframing.
- **Within-session sentence-mean-cosine-distance** across hats (primary) — the diversity measure
- **LLM-judge** (optional sanity check only) — pairwise with position permutation and style-controlled prompt. Demoted per LitBench. If used, pin the judge model version and record it in results (results have a shelf life).
- **Word-level DSI** — optional validation check; not a shipped scorer.

### Usefulness dimension
Random-stimulus research shows originality gains come with usefulness costs. Add a usefulness score (either an LLM-judge dimension with bias controls, or a cheap objective proxy like constraint-satisfaction rate). Report novelty AND usefulness. A tool that trades usefulness for novelty is not a win.

### Adaptive sample sizing (replaces N=30)
1. **Pilot:** 5 problems across all 4 arms, N=10 each.
2. Estimate variance from pilot.
3. Compute required N for Cohen's d=0.4 at 80% power, alpha=0.05.
4. Run the full battery at that N.

Report **effect sizes + 95% CIs**, not means.

### The baseline number
The Jaccard baseline (arm 3) from this phase is the number every later upgrade has to beat. This is the exit gate's reference point.

---

## Phase 2 — Server upgrades, each gated by a harness re-run

Ordered by evidence strength, strongest first. **Unconditional rule: any upgrade that doesn't produce a significant lift on primary measures is cut, full stop.**

### 2a — Random-stimulus injection (highest evidence: ~40% originality lift)
- New `src/engine/stimulus.ts`: ~200 curated concrete nouns across categories, no-repeat per session
- Inject into Green Hat provocations and Green Hat pushback: *"Connect your problem to: lighthouse."*
- Include the **one-hop variant** — skip first-level associations to recover usefulness
- Re-run harness. Expect the biggest lift here. Watch the usefulness score.

### 2b — Two-axis contrast engine (embeddings primary, Jaccard pre-filter)
- Refactor `src/engine/contrast.ts`: Jaccard stays as fast pre-filter; embedding cosine becomes primary
- **Axis-specific pushback**: lexical overlap → *"you're reusing the same words"*; semantic overlap → *"you're making the same argument in different words"*. This is the fix for the false-positive-on-shared-vocabulary problem.
- Per-pair thresholds become **percentile-calibrated from eval data**, stored in config, not hardcoded. Make thresholds user-overridable so downstream users can recalibrate. Don't treat eval-calibrated values as universal constants.
- Re-run harness. **If no lift over the 2a number, do not ship — investigate why before proceeding.**

### 2c — Layered concrete personas (diversity instruments, not expertise claims)
- New `src/engine/personas.ts`: 3–5 concrete instantiations per hat, scoped *within* the hat's defined purpose (preserves coverage)
- e.g. Black Hat: "a civil engineer who's seen three bridge collapses" / "a postmortem author who's never been allowed to name the real cause"
- Rotatable on revisit
- **Framing**: personas force different vocabulary/angle → diversity. NOT "the model becomes smarter." Research is clear personas don't reliably do that.
- Re-run harness. Cut if no lift.

### 2d — Green Hat fluency gate (architectural state-machine change, scoped to Green)
- Green Hat requires **N=3 distinct ideas** before depth
- Scored by pairwise embedding distance among the 3 (must exceed threshold or pushback)
- Other hats keep one-response-and-advance
- **Honest uncertainty:** evidence is for divergent-phase fluency generally (CreativeDC), not within-hat fluency specifically. Keep as experiment, cut if no lift.
- Re-run harness.

---

## Phase 3 — The manifest experiment

**Manifest-vs-no-manifest arm.** Run full sessions with and without the verification manifest. Score claim quality by an LLM-judge rubric (falsifiability, evidence specificity, status accuracy) with position permutation.

**If no measurable lift → the manifest is ceremony.** Cut it or redesign. The existing `epistemicNotice` ("0 claims independently verified by this tool") is honest about the self-report problem, but honesty isn't evidence of value.

This is a nice-to-have within the harness, not the highest-value experiment. The provocations-only arm (Phase 1) is the highest-value addition.

---

## Phase 4 — Ship

### Packaging
One install. Embeddings via optional peer dep (`@huggingface/transformers`). `try/catch` on model load, fall back to Jaccard with a logged warning. Eval harness requires the peer dep installed.

### README ships with an eval results table
Per-arm, per-measure, effect size + 95% CI. Held-out results reported separately and prominently. This *is* the evidence — the tool's value proposition becomes falsifiable by the reader.

### Stated limitations (honest, not buried)
- **The harness measures proxy divergence, not real-world problem-solving outcomes.** DSI/DAT validate against creativity ratings, not utility. An RCT is out of scope for an MCP server; the usefulness scorer is a partial mitigation, not a substitute.
- **In-memory sessions** — stdio restart loses state. Optional snapshot-to-disk as a future fix, not v1.
- **Manifest self-report honesty** — unverifiable from the schema (pending Phase 3 result).
- **Embedding model language coverage** — DSI is English-validated.
- **Cold-start latency** — ~hundreds of ms first call, then cached.
- **Held-out set is a smoke test** — 10 problems can't provide confident generalization, only catch gross overfitting.
- **LLM-judge (if used) has a shelf life** — pin and record the judge model version; results calibrated against a deprecated model go stale.

---

## Minimum viable path (if time/budget is constrained)

The full plan is deferrable. The minimum version that is still scientifically honest:

> **Phase 0** (scorer) → **Phase 1** (harness with 4 arms, pilot-sized N, objective scorers only, usefulness dimension) → **Phase 2a** (random stimulus) → **ship with results table and stated limitations.**

This has the exit gate, the causal control arm (provocations-only), the usefulness check, and the single highest-evidence upgrade. Embeddings, personas, fluency gate, manifest experiment, threshold recalibration — all deferrable. Stop at "honest and useful" if needed.

---

## What survives from the existing code

| File | Verdict |
|---|---|
| `session.ts` | Survives verbatim (TTL/LRU/cap is solid) |
| `hats/types.ts`, `mcp.ts` zod schema | Survives (action set + discriminated union are right) |
| `hats/ordering.ts` | Survives (categorization is weak but non-load-bearing) |
| `engine/provocation.ts` | Survives (no-repeat/exhaustion logic); the *banks* expand |
| `engine/tension.ts` | Survives; similarity input changes from Jaccard to cosine, ranking logic stays |
| `startup.ts`, `tool.ts` action dispatch | Survives |
| `engine/contrast.ts` | **Refactored** — two-axis scorer, axis-specific pushback, calibrated thresholds |
| `hats/definitions.ts` | **Refactored** — expanded provocation banks (stimulus + personas) |
| `tool.ts` `handleThink` | **Refactored** — two-axis pushback + Green Hat fluency sub-state (if 2d ships) |
| Claim manifest / epistemic notice | **Conditional** — pending Phase 3 result |

**New files:** `embeddings.ts`, `stimulus.ts`, `personas.ts`, and the `eval/` directory (not shipped in the npm package).

---

## The structural principle

Every design argument is an experiment, not an opinion. The embedding swap is not a Week 0 decision — it's a Phase 2b hypothesis tested against a Phase 1 Jaccard-baseline number. If the harness shows embeddings don't beat Jaccard on the objective measures, the swap doesn't ship. The provocations-only arm tests whether the architecture matters at all. The cut-on-no-lift rule is unconditional. The minimum-viable path prevents the harness from eating the project.

The exit gate is a measured, statistically meaningful lift over baselines on held-out problems, with novelty AND usefulness reported. Not a spec checklist.
