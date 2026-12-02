# Phase 2.1 — Capability evidence engine

## Goal

Build a trustworthy capability profile from published benchmark observations without manufacturing a universal intelligence score or implying that inference settings change published benchmark results.

## Evidence classes

- **Dimension-specific:** a result from a model-level benchmark with a resolvable metric and a direct mapping to the benchmark catalogue's capability dimensions.
- **Contextual composite:** a composite index, suite-level record without a named scenario/metric, or a model-and-harness observation that should not be split into component dimensions.
- **Agent system:** a result whose evaluation target is an agent system. It is kept separate from base-model evidence.
- **Supplementary:** evidence from a catalogue entry explicitly marked supplementary.
- **Historical only:** evidence retained for historical context, not current ranking.

## No universal score

The engine returns a list of evidence records for each dimension. It never averages different benchmark scores, converts their units, or collapses them to a single intelligence value. Benchmark-specific scales and task distributions are not interchangeable.

A dimension with no matching record returns `not_measured`. That means Knobs has no qualifying linked observation for the exact model ID; it does not mean the model lacks the capability.

## Configuration effects

`configurationEffects.status` remains `not_measured` until paired, controlled Knobs experiments have been ingested and analyzed. Published benchmark observations are not causal evidence about the effect of turning a runtime parameter.

## Model identity

Observation matching uses exact model IDs. The engine does not transfer results between model generations based on similar display names. For example, an observation for `gpt-6-astra` is not assigned to `gpt-6.2-astra`.

## Explicit benchmark ID normalization

The initial published observation file uses `artificial-analysis-intelligence-index-v5`, while the benchmark catalogue uses the canonical internal ID `artificial-analysis-intelligence-index-v5-0-2`. The engine contains one explicit alias for that known mapping. It retains the publisher-reported benchmark version (`v5`) and the catalogue version (`v5.0.2`) separately, and adds a comparability note when they differ. Do not add aliases unless their equivalence has been reviewed and documented.

## Adding future observations

For multi-metric benchmark suites, include `metricId` and `scenarioId`. For tool-using evaluations, include `evaluationTarget: "agent_system"` and `agentHarness`. Preserve the exact model ID, evaluation configuration, publication date, score unit and source URL.

## Current snapshot

The current published observation snapshot contains four Artificial Analysis composite-index observations. Those are contextual evidence only. They do not populate individual capability dimensions. Consequently, current model profiles are expected to show `not_measured` for dimension-specific evidence until suitable benchmark observations are added.
