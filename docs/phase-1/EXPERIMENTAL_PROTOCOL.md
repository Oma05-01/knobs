# Knobs Phase 1.3 — Experimental Protocol

**Protocol version:** 0.1.0  
**Status:** Draft for pilot design  
**Purpose:** Define how Knobs will measure the effect of inference configuration on task performance and operating cost.

## 1. Research question

For a specified provider, exact model identifier, API surface, task set and evaluation harness, what changes when one supported inference configuration factor is changed while other factors are held constant?

Knobs must not treat a provider setting as a direct change to the model's underlying trained capability. Results describe a tested model-and-configuration system under a specified evaluation setup.

## 2. First study design

Use a paired, single-factor design for the first controlled study:

- Use the same task IDs in every condition.
- Keep the exact model ID, provider API surface, system prompt, task prompt template, tools, retrieval corpus, output cap and scorer fixed unless one of these is the factor under study.
- Change one provider-supported factor between control and treatment conditions.
- Randomize condition order per task and interleave conditions during execution.
- Record the requested model ID and the provider-resolved model ID where available.
- Run at low concurrency for the first pilot to reduce rate-limit and queueing confounds.
- Repeat stochastic conditions, but retain task ID as the unit of analysis. Repeated attempts on one task are not independent new tasks.

The first example in `controlled-config-protocol.json` compares two reasoning-effort values. The labels are placeholders: the selected provider's actual supported values and request mapping must be verified in the model registry before execution. Do not assume that a provider's `medium` is equivalent to another provider's `medium`.

## 3. Factor isolation

### Reasoning effort / thinking budget

Record the exact API field, requested value, provider and model. Keep task prompts, context, tools and other generation parameters fixed. Capture provider-reported reasoning-token usage when exposed. A requested effort level is not itself a measured token budget.

### Temperature and top-p

Vary one sampling parameter at a time. Keep the other sampling settings fixed where the provider permits it. Some model/API combinations reject one or both controls; consult the registry and provider documentation before running. Measure task success and output variability separately. Do not label greater variability as greater intelligence.

### Context load

Keep the task question and answer criterion fixed while varying a versioned context fixture. Record the exact token count and position of required evidence. A context-window limit is not the same as the amount of context supplied. Include evidence-position slices where relevant because long-context performance may depend on where information appears.

### Retrieval

Compare retrieval off/on with the same query, fixed source corpus, frozen index/chunking configuration and documented retrieval settings. Measure answer correctness, evidence support and retrieval quality separately. Log retrieved document IDs and corpus version; do not mix changing source freshness with a retrieval-on/off comparison.

### Tool access

Treat each tool as an explicit system affordance. Keep tool definitions, permissions, sandbox, timeouts and execution budget fixed. Record tool calls, success/failure, errors and total task completion. Tool access changes the evaluated system, not the base model's intrinsic capability.

### Repeated attempts / pass@k

Record the sampling and selection strategy. The pass@k estimator measures whether at least one of k sampled completions passes a scorer; it does not imply that a deployed system can identify the successful completion without a verifier or selection mechanism. Count the cost of all generated attempts. Do not approximate pass@k with `1 - (1 - pass@1)^k` when reporting the unbiased HumanEval-style estimator.

### Model tier

Changing the model is a between-model comparison, not a within-model knob intervention. Keep the task set and harness constant, but report model-specific differences and the exact model versions. Never attribute the difference to a reasoning or sampling parameter.

## 4. Task set construction

The initial task set should contain original tasks or tasks whose license and terms explicitly permit the planned use. Organize tasks into declared capability strata (initially reasoning, mathematics, coding and knowledge/retrieval). Record task ID, stratum, difficulty, prompt-template version, scorer ID/version and a content hash.

Do not copy restricted benchmark prompts into the repository. The manifest template contains metadata only. Before including a public benchmark, record the benchmark version, license/terms, publication status, known contamination findings and any deviations from its official harness.

A pilot is for checking task clarity, scorer correctness, API behaviour, cost and execution variance. It is not automatically enough to support a public performance claim. After the pilot, select task counts using a predeclared target effect/precision or power analysis. Do not treat multiple generations from one task as independent tasks when estimating uncertainty.

## 5. Scoring hierarchy

Prefer, in order of suitability:

1. Deterministic exact-match or structured-answer checks for tasks with unambiguous targets.
2. Unit tests or executable acceptance tests for code and tool tasks, using a safe isolated environment.
3. Versioned rule-based scorers for structured criteria.
4. Blind human review with a rubric and adjudication for ambiguous outputs.
5. LLM-judge assistance as a secondary signal, with judge model/version, rubric and calibration examples recorded.

An LLM judge must not be the sole primary scorer for the initial Knobs experiments. If used, it must not know which configuration produced the answer during grading. Preserve the judge prompt/rubric hash and sample human-audited judgments.

## 6. Metrics

### Primary

- **Task success rate:** successful task outcomes divided by eligible task outcomes.
- **Mean task score:** only when the scorer produces a documented continuous score with a fixed scale.

### Secondary

- **Pass@k:** use the unbiased estimator from Chen et al. for n sampled completions and c passing completions per task; report k and n.
- **Input/output/reasoning tokens:** distinguish provider-reported usage fields and mark unavailable fields as unavailable, not zero.
- **Latency:** time to first token and total request/task time. Report p50 and p95 with sample count and timing boundary.
- **Cost:** retain estimated cost and provider-reported billed cost separately; reference the exact pricing snapshot. Include retries, all attempts, tools and retrieval charges where applicable.
- **Cost per successful task:** total experiment cost divided by successful tasks. Return “not estimable” when there are no successes, not infinity or zero.
- **Tool metrics:** calls, successful calls, failure classes and completion rate.

Do not combine these into one intelligence score. Present a profile and make trade-offs visible.

## 7. Uncertainty and comparisons

- For a binary success proportion, use a Wilson score interval rather than the simple Wald interval.
- For two configurations evaluated on the same tasks, compare paired task-level outcomes. Use a paired bootstrap over task IDs for a difference interval, or a suitable exact paired test when sample sizes/design make that preferable.
- Resample task IDs as the atomic unit; do not resample individual repeated generations as though they were unrelated tasks.
- Predeclare the confidence level and bootstrap seed/resample count. The protocol default is 95% and 10,000 bootstrap resamples.
- Avoid declaring a winner solely because marginal confidence intervals overlap or do not overlap. Report the paired difference and its uncertainty.
- Small pilots should be labelled exploratory. A narrow-looking interval cannot compensate for an unrepresentative task set or flawed scorer.

## 8. Operational controls and logging

Every run should record:

- experiment/protocol/task-set versions;
- task and condition IDs, randomized execution order and attempt index;
- provider, requested model ID, resolved model ID and API surface/version;
- exact request-parameter fingerprint and prompt-template hash;
- scorer ID/version, status, success and score;
- input, output, reasoning, cached and cache-write token counts when available;
- time to first token and total latency;
- estimated cost, provider-reported cost and pricing snapshot ID;
- provider request ID and output artifact hash where available;
- tool-call counts and outcomes when tools are enabled.

Use provider request IDs for debugging, not as a substitute for a reproducible request fingerprint. Record provider errors and timeouts. Retry provider/transport errors only under a declared policy; do not silently retry failed task answers, because that changes the treatment. Every retry/attempt must contribute to usage and cost accounting.

## 9. Cost and safety guardrails

- Set an explicit spend cap before any paid run; stop when it is reached.
- Run a small dry run to validate request parameters and scorers before a full batch.
- Keep provider keys server-side in a future serverless execution layer; never expose keys in browser code or committed files.
- Do not send sensitive personal data in evaluation prompts.
- Use only tasks, datasets and model outputs that may be stored and redistributed under their applicable terms.
- Store hashes and metadata in the public repository. Keep raw prompts/outputs out of the registry; if retained for adjudication, use a private, access-controlled store with a retention policy.

## 10. Interpretation rules

A result is specific to the model version, provider/API surface, configuration, task set, scorer, date and execution environment recorded in its run manifest. It is not a universal statement about intelligence.

A configuration effect may vary by task stratum. Show category-level effects and uncertainty where sample sizes permit. If the evidence is insufficient, show “not measured” or “inconclusive” rather than inventing a curve or a single capability number.

## 11. Framework references

HELM entered maintenance mode on June 1, 2026, so use its multi-metric design as a methodology reference rather than assuming its benchmark suite is receiving ongoing updates. METR’s public time-horizon page states that it is no longer actively updated; preserve the exact snapshot date and methodology version when importing its observations. Inspect is a practical candidate for a future evaluation harness because it separates datasets, solvers and scorers and supports task-level run logs.

- UK AI Security Institute, Inspect tasks: https://inspect.aisi.org.uk/tasks
- UK AI Security Institute, Inspect scorers: https://inspect.aisi.org.uk/scorers
- METR, Task-Completion Time Horizons: https://metr.org/time-horizons/
- METR, Impact of modelling assumptions on time-horizon results: https://metr.org/notes/2026-03-20-impact-of-modelling-assumptions-on-time-horizon-results/
- METR, Q4 2026 capability update and evaluation setup: https://metr.org/blog/2026-11-20-q4-2026-capability-update/
- Stanford CRFM, HELM multi-metric evaluation: https://crfm.stanford.edu/2022/11/17/helm
- Chen et al. (2021), Evaluating Large Language Models Trained on Code: https://arxiv.org/abs/2107.03374
- Nourbakhsh et al. (2026), Are LLM Benchmarks Already Contaminated?: https://aclanthology.org/2026.gem-main.50/
