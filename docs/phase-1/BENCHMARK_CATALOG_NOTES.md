# Knobs Phase 1.2 — Benchmark Catalogue and Evidence Mapping

**Research snapshot:** 2026-12-01  
**Schema version:** 1

## Purpose

The benchmark catalogue defines what a benchmark measures, which capability dimensions it can inform, what kind of system it evaluates, how its scores should be read, and which source material supports the definition. It does not assert that a registered model has a score on every listed benchmark.

## Capability dimensions

- General knowledge
- Scientific reasoning
- Mathematical reasoning
- Coding
- Software engineering
- Terminal agent work
- Computer use
- Long-context use
- Knowledge work
- Broad capability (only when the source defines a composite or broad suite)

These are descriptive dimensions, not weights in a universal intelligence formula. A future Studio capability profile should show coverage and evidence per dimension rather than inventing an aggregate score.

## Catalogue roles

- `core`: a useful direct benchmark for one or more capability dimensions.
- `core_suite`: a reproducible collection of scenarios; report its named scenario and metric.
- `core_protocol`: a reusable evaluation protocol; report the specific configuration and score curve.
- `contextual_composite`: a publisher-defined composite that offers a broad view but hides constituent differences.
- `contextual_measure`: a capability measure that adds context but is not a general model score.
- `supplementary`: informative but requires additional caution or independent validation.
- `historical_context_only`: retained to explain old results; excluded from current benchmark selection.

## Selected benchmarks and why

| Benchmark | What it contributes | How to report it |
|---|---|---|
| Artificial Analysis Intelligence Index v5.0.2 | Publisher-defined broad composite across nine evaluations | Preserve index release, constituent methodology, model configuration, and system/harness context |
| HELM Capabilities v1.10.0 | Transparent scenario-based general capability evaluation | Report exact scenario and metric, not an unqualified suite mean |
| GPQA Diamond | Expert-authored graduate-level science questions | Accuracy with task revision, prompt/parser, repeat count, and tools |
| MMLU-Pro | Broad academic knowledge with harder reasoning-oriented multiple-choice questions | Overall and subject-level accuracy; separate direct-answer and reasoning prompts |
| FrontierMath corrected release | Advanced mathematics at several difficulty tiers | Keep June 2026 corrected release and tiers separate; report tools and reasoning setup |
| Terminal-Bench 4.1 | Terminal-based agent task completion | Treat as model + agent harness; retain 95% intervals, cost, tokens, and budgets |
| SWE-Bench Pro V2 | Repository-level software engineering | Supplementary only; preserve exact V2 split, harness, network policy, and grading mode |
| OSWorld 2.0 | Long-horizon computer-use tasks in real OS/web environments | Keep binary full-task success distinct from partial checkpoint score |
| METR Time Horizon 1.1 | Task-duration horizon at specified reliability | Report 50% and 80% horizons separately; label software-heavy/system-level and stale page status |
| RULER | Long-context retrieval, tracing, and aggregation across context lengths | Plot score by task family and input length; synthetic protocol, not realistic-work replacement |
| SWE-bench Verified | Historical context only | Never use for current frontier coding rankings |

## Important research notes

### Composite indexes are not universal intelligence scores

Artificial Analysis Intelligence Index v5.0.2 combines nine evaluations. Treat its score as an index-specific number. Keep underlying benchmark rows where possible and never imply that turning a Knobs control changes an already-published index score.

### Model-only and system-level results must stay separate

GPQA Diamond and MMLU-Pro are model-oriented question-answering evaluations. Terminal-Bench, SWE-Bench Pro V2, OSWorld 2.0, and METR time horizons evaluate a model operating within an agent/system setup. Their results depend on tools, harnesses, budgets, environments, and retries. The benchmark observation schema should capture these fields before any comparison is shown.

### Version and split are first-class fields

- FrontierMath's June 12, 2026 corrected release addressed errors in 42% of problems. Scores from before and after the correction are not directly comparable.
- SWE-Bench Pro V2 is not interchangeable with earlier SWE-Bench Pro results or SWE-bench Verified.
- Terminal-Bench 4.1 is not interchangeable with Terminal-Bench 2.0.
- HELM observations should retain the release and scenario.
- RULER results should retain task family and context length.

### Known caution flags

- GPQA Diamond grades selected answers, not the soundness of reasoning; answer-format parsing can affect results.
- MMLU-Pro remains multiple-choice and publicly available data can be exposed to training.
- FrontierMath has access asymmetries for portions of the private evaluation set and needs tier-specific reporting.
- SWE-Bench Pro V2 has a newer locked protocol and removed tasks found invalid; a separate Pro Verified audit reported reward-hacking/task-quality concerns for that variant. Do not conflate the exact datasets, but preserve an independent-validation warning.
- SWE-bench Verified is historical-only because of contamination and test-quality concerns.
- METR's public Time Horizon page is no longer actively updated (last updated September 8, 2026).
- RULER is synthetic and should be complemented with realistic long-document retrieval tasks.

## How this informs Knobs

The catalogue supports evidence panels and capability-dimension navigation. It does not yet calculate a capability score. Before a configuration knob can change a capability estimate, Knobs must have matched experiments that isolate that parameter while holding the model snapshot, task set, prompt, tools, budgets, and scoring constant.

Suggested later observation fields include:

- `modelId` and exact provider model snapshot
- `benchmarkId`, benchmark version, task split, and scenario
- `metricId`, score, unit, and direction
- inference configuration (reasoning mode/effort, sampling, context, output budget)
- agent harness, tool set, retries, step/time/token budget (where applicable)
- repeat count and confidence interval
- evaluation date, source URL, and evidence label

## Primary source register

The machine-readable source register is `src/data/sources/benchmark-sources.json`. URLs were checked on 2026-12-01. The catalogue stores one or more source IDs per benchmark so that a later UI can expose citations and methodology without putting source URLs in components.
