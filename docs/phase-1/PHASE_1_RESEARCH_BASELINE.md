# Knobs — Phase 1 Research Baseline

**Research snapshot:** 1 December 2026  
**Status:** Initial baseline; re-verify provider prices and model lifecycle before each public release.

## 1. Product thesis

Knobs explains the relationship between (a) a model's measured base capabilities, (b) request-time configuration, and (c) system-level augmentation. It is not an IQ test and must not turn every configuration change into a fabricated intelligence score.

Every displayed result must carry one of these evidence labels:

- **Published benchmark:** reported by a benchmark owner or research source under its stated evaluation setup.
- **Knobs experiment:** measured by Knobs on a named task set, prompt version, harness, model snapshot and configuration.
- **Estimate:** modelled from observed data with a documented method and uncertainty range.
- **Qualitative:** a grounded explanation where no defensible numeric effect is available.
- **Unknown:** insufficient evidence; display no score.

Do not interpolate benchmark performance across reasoning settings, temperatures, tools or retrieval settings until Knobs has data for those settings. A published base-model benchmark score remains a separate fixed observation.

## 2. Recommended capability taxonomy

| Capability family | What it should measure | Candidate evidence |
|---|---|---|
| Knowledge and factual reliability | Correct answers, calibrated abstention, hallucination rate | Artificial Analysis Intelligence Index general component; HELM scenarios; private factuality tests |
| Mathematical / scientific reasoning | Correctness on difficult, verifiable problems | GPQA Diamond; FrontierMath; HLE-Diamond; CritPt subsets |
| Software engineering | Correct, maintainable changes in real repositories | FrontierCode 2.0; Terminal-Bench; SWE-bench Pro (with methodology disclosure) |
| Knowledge work / office tasks | Completion quality on realistic multi-step work | AA-Briefcase; GDPval; AutomationBench-AA |
| Long-context use | Retrieval and reasoning over relevant information at varying context lengths and positions | RULER; position-controlled retrieval and multi-document QA tasks |
| Agentic task completion | End-to-end success with a specified scaffold and tool set | Terminal-Bench; METR time horizons; Knobs tool-use task suite |
| Human preference | Pairwise human preference on defined prompts | LMArena-style preference ratings; never equate directly with factual accuracy |
| Reliability / calibration | Pass rate, error bars, refusal and uncertainty calibration | Repeated Knobs runs and task-specific graders |

Do not combine these into a single Knobs Intelligence Score in v1. Show a capability profile by category and preserve the underlying metric, benchmark version, run date, harness and sample size.

## 3. Benchmark source decisions

### Primary sources to integrate first

1. **Artificial Analysis Intelligence Index v5** — useful high-level, real-world-oriented composite and an example of how to weight separate categories. Its October 27, 2026 announcement says 60% of v5 uses private test sets or held-out answers. It is proprietary/composite, so display its official score as a sourced external index, not as Knobs' own score.
2. **Epoch AI Benchmarks / Epoch Capabilities Index** — strong central repository for results, models and benchmark metadata. Its current methodology describes a Bayesian ECI update with uncertainty estimates and cautions that prompts, settings and contamination affect interpretation. Prefer the underlying benchmark rows whenever possible over relying only on an aggregate.
3. **Stanford HELM / HELM Capabilities** — valuable for transparent scenarios, prompt-level transparency and reproducibility. Use it as a methodology and evaluation dataset, not a claim that a single HELM mean captures all capability.
4. **METR time horizons** — a distinct agent/system-level measure: human expert task duration at which an agent is predicted to succeed at a stated reliability. It is not a pure model-only intelligence metric. The cited public page says it was last updated September 8, 2026 and is no longer actively updated.
5. **Terminal-Bench 4.0** — useful agent-work benchmark with run-level cost/token data; always retain the agent harness and model effort in the record.

### Benchmark caution

Do not use SWE-bench Verified as the flagship coding metric. Epoch AI's September 3, 2026 review labels it Flawed, citing contamination and scoring issues; OpenAI's February 23, 2026 audit reported that 59.4% of its audited subset had flawed tests that rejected functionally correct submissions. If shown at all, show a visible warning and label it historical.

The 2024 TACL paper *Lost in the Middle* documents that relevant information placement within long inputs changes model performance. Therefore, a large context-window specification is not evidence that the model reliably uses all of that context.

## 4. Provider parameter compatibility matrix

Treat parameters as provider- and model-specific capabilities. The UI may present a common conceptual control, but the API adapter must map it only when the selected model supports it.

| Conceptual control | OpenAI Responses API | Anthropic Messages API | Gemini Developer API | Knobs treatment |
|---|---|---|---|---|
| Model selection | Select model ID; model changes context, tools and price | Select Claude model ID | Select Gemini model ID | Always available; refresh all constraints and price on change |
| Reasoning effort | `reasoning.effort`; GPT-6.2 Astra/Sol list low, medium, high, xhigh, max; `none` is rejected | Adaptive thinking with `output_config.effort`; model-specific levels/defaults | Gemini 4 / Gemini 3 use `thinking_level`; supported values vary by model | Primary control, but render the provider's native choices and semantics |
| Fixed thinking-token budget | Not the general GPT-6.2 user control; inspect per model/API | Legacy `thinking.budget_tokens`; deprecated/unsupported on Claude 4.7+ models; use adaptive effort for newer models | `thinking_budget` is a Gemini 2.5-era control; deprecated on Gemini 3 and later and invalid on Gemini 4 | Only display for compatible model/version; never label effort as an exact token budget |
| Temperature | Responses API has generic parameter, but GPT-6.2 Astra/Sol migration guidance says omit it | Claude Sonnet 5.5 and Haiku 5.5 reject `temperature`; verify each model | Check model-specific support and restrictions | Hide or disable per model; not an intelligence dial |
| Top-p | Generic API parameter, but GPT-6.2 Astra/Sol guidance says omit it | Claude Sonnet 5.5 and Haiku 5.5 reject `top_p` | Check model-specific support and restrictions | Mutually exclusive with temperature in UI where provider recommends that; not an intelligence score |
| Context usage | Actual input tokens bounded by model's input/context limits | Actual input tokens bounded by model's context; model may count retained thinking blocks as input | Unified input/output context window; actual token use is not equivalent to advertised context | Slider changes assumed prompt size; show token estimate and cost. Do not change benchmark score |
| Output budget | `max_output_tokens` includes visible output and reasoning tokens | `max_tokens` is a hard output ceiling; thinking and text share it | `max_output_tokens` includes thinking and final output | Cost/termination control, not a capability boost |
| Tools | Functions, web search, file search, computer use; function calling on GPT-6.2 Astra/Sol requires Responses API | Client-defined tools and supported server tools; model/API specific | Function calling, code execution, search grounding, file search and URL context vary by model | Treat as system augmentation. Show tool cost and task success separately |
| Retrieval | Usually application-managed/file-search/web-search feature | Usually application-managed or file/search tool | File search / URL context / Google Search grounding, depending on feature and model | Include retrieved token count and external service charges; quality depends on retrieval relevance |
| Attempts / self-consistency | App-level orchestration; not one model parameter | App-level orchestration | App-level orchestration | Each attempt is a separate billable call; measure task-level pass rate, not single-call model score |
| Prompt caching | Provider-specific cache read/write rates and conditions | Prompt cache write/read with model-specific multipliers | Implicit/explicit cache support and storage pricing vary | Economics control, not intelligence control |

### Provider-specific facts to preserve

**OpenAI, GPT-6.2 Astra and GPT-6.2 Sol**
- Model catalog lists 1.05M context, 922K max input and 128K max output for Astra/Sol.
- Reasoning choices listed: low, medium, high, xhigh, max. Astra/Sol reject `none`.
- Current migration guidance explicitly says to omit `temperature`, `top_p` and related logprob parameters for GPT-6.2 Astra/Sol.
- Function/tool calling for Astra/Sol should use the Responses API.
- Standard token prices in the current published table: Astra $8 input / $40 output per million; Sol $2 / $10. Caching and alternate processing tiers are separate price rows.

**Anthropic, Claude Opus 5.5 and Sonnet 5.5**
- Both currently list 1M context and 128K max output.
- Opus 5.5: $4 input / $20 output per million; adaptive thinking always on, default effort medium.
- Sonnet 5.5: $2 input / $10 output per million; adaptive thinking, default effort high.
- Sonnet 5.5 explicitly rejects `temperature`, `top_p` and `top_k`.
- Newer Claude models use adaptive thinking and effort; fixed `budget_tokens` is legacy and models 4.7+ reject it.

**Google, Gemini 4 Carbon and Gemini 4 Argon**
- Both list a unified 1,048,576-token context window and synchronous max output 65,536 tokens; long decode can reach up to 1M output tokens.
- Both list `thinking_level` low/medium/high.
- Gemini 4 does not support `thinking_budget`; do not expose the old budget knob for these models.
- Current Standard API rates effective December 1, 2026: $4 input / $20 output per million tokens. Cached input $0.20 per million; only implicit caching is supported for these model entries.
- Gemini grounding with Search has separate request charges after the included quota; tool usage must not be counted as free just because model tokens are billed separately.

## 5. Pricing model requirements

A price record must be versioned and contain:

- provider, model ID, API surface and processing tier;
- currency and unit (usually USD per million tokens);
- input, output, cached-input, cache-write and cache-storage prices where applicable;
- effective-from / effective-until dates;
- source URL, checked date and verification status;
- pricing caveats (long-context tiers, modality, region, batch, priority/flex, tool calls, storage, minimum cacheable prefix).

The user-visible default estimate should use a named API tier (initially Standard), not mix standard, batch and priority prices in one table. The economics engine must support provider-specific line items rather than assuming all costs are input/output tokens.

At a minimum calculate:

`token_cost = input_tokens * input_rate + cached_input_tokens * cached_rate + output_tokens * output_rate`

Convert per-million rates by dividing by 1,000,000. Add cache writes, retrieval/embedding, grounding, tool/runtime and orchestration costs as distinct line items. Avoid double-counting thinking tokens: providers generally include thinking tokens in billed output usage on the model families documented here, while usage responses may report a reasoning subset for analysis.

For cost efficiency, report `cost_per_successful_task = total_experiment_cost / successful_tasks`, not only cost per API call.

## 6. First controlled experiment design

Start with 3 task families, not an enormous benchmark suite:

- structured reasoning / math;
- coding/debugging in a reproducible sandbox;
- long-context question answering with position-controlled evidence.

For every task, store prompt ID/version, expected answer or rubric, model snapshot, full configuration, tools/scaffold, sample/run ID, raw response, usage, latency, grader output and error state.

Run one factor at a time (for example, low/medium/high effort) while holding the prompt, task set, tools, sampling settings and scaffold constant. Include repeated runs, randomized order and a baseline. Report sample counts and confidence intervals; never report a small sample as universal truth. A 50-task pilot is a useful shakedown, not enough to claim a precise frontier model ranking.

For tool / retrieval / attempts experiments, evaluate the complete system configuration. Keep model-only and agent/system-level measurements in separate tables.

## 7. Phase 1 acceptance checklist

- [ ] A definition exists for every capability category and its metric.
- [ ] Every benchmark observation has benchmark version, source, date, setup and model ID.
- [ ] Every provider knob is tagged `supported`, `unsupported`, `conditional`, or `not_verified` per model.
- [ ] The same display label is not assumed to map to the same API semantics.
- [ ] All prices have a tier, unit, effective date and source.
- [ ] Tool, retrieval, cache and retry costs are represented separately.
- [ ] Published benchmarks, Knobs experiments and estimates are visually distinct.
- [ ] No universal intelligence score is calculated from the knobs in v1.

## 8. Primary source register

| Ref | Source | URL | Why it matters |
|---|---|---|---|
| AA-INDEX-V5 | Artificial Analysis Intelligence Index v5, 27 Oct 2026 | https://artificialanalysis.ai/articles/artificial-analysis-intelligence-index-v5 | Category weighting, held-out/private test sets and composite-score caveats |
| EPOCH-BENCH | Epoch AI Benchmarks | https://epoch.ai/benchmarks | Searchable benchmark/model results and current capability index |
| EPOCH-METHOD | Epoch AI benchmark methodology | https://epoch.ai/benchmarks/about | Evaluation consistency, contamination and settings caveats |
| HELM | Stanford HELM | https://crfm.stanford.edu/helm/ | Reproducible and transparent evaluation scenarios |
| HELM-CAP | HELM Capabilities | https://crfm.stanford.edu/helm/capabilities/latest/ | Prompt-level transparency and capability-oriented scenarios |
| METR-TH | METR task-completion time horizons | https://metr.org/time-horizons/ | Agent task duration and reliability measure; dated page caveat |
| TBENCH | Terminal-Bench 4.0 | https://www.tbench.ai/?version=4.0 | Agentic terminal tasks, cost/token reporting and scaffold context |
| SWE-REVIEW | Epoch AI SWE-bench Verified review | https://epoch.ai/benchmarks/swe-bench-verified/review | Explicit benchmark quality/contamination warning |
| OPENAI-REASONING | OpenAI reasoning guide | https://developers.openai.com/api/docs/guides/reasoning | Reasoning effort semantics and supported values |
| OPENAI-MODELS | OpenAI model catalog | https://developers.openai.com/api/docs/models | Model IDs, context, output limits, tool support and published pricing summary |
| OPENAI-MIGRATE | GPT-6.2 migration guidance | https://developers.openai.com/api/docs/guides/latest-model?model=gpt-6.2-astra | Unsupported GPT-6.2 sampling settings and Responses API tool requirements |
| OPENAI-PRICE | OpenAI API pricing | https://developers.openai.com/api/docs/pricing | Provider price tiers, caching and token rates |
| ANTHROPIC-SONNET | Claude Sonnet 5.5 model overview | https://platform.claude.com/docs/en/models/sonnet-5-5/overview | Current model ID, context, output, pricing and sampling restrictions |
| ANTHROPIC-OPUS | Claude Opus 5.5 model overview | https://platform.claude.com/docs/en/models/opus-5-5/overview | Current model ID, context, output and adaptive thinking |
| ANTHROPIC-THINK | Anthropic thinking steering | https://platform.claude.com/docs/en/build-with-claude/thinking-steering-and-cost | Adaptive thinking, effort and cost behavior |
| ANTHROPIC-LEGACY | Anthropic extended-thinking migration | https://platform.claude.com/docs/en/build-with-claude/extended-thinking | Legacy `budget_tokens` deprecation / model-specific compatibility |
| ANTHROPIC-PRICE | Anthropic API pricing | https://platform.claude.com/docs/en/about-claude/pricing | Input/output/cache rates and pricing mechanics |
| GEMINI-ARGON | Gemini 4 Argon model card | https://ai.google.dev/gemini-api/docs/models/gemini-4-argon | Model ID, context, output, tools and thinking support |
| GEMINI-CARBON | Gemini 4 Carbon model card | https://ai.google.dev/gemini-api/docs/models/gemini-4-carbon | Model ID, context, output, tools and thinking support |
| GEMINI-THINK | Gemini thinking guide | https://docs.cloud.google.com/gemini-enterprise-agent-platform/models/thinking | Thinking levels, deprecated budget settings and output token behavior |
| GEMINI-PRICE | Gemini Developer API pricing | https://ai.google.dev/gemini-api/docs/pricing | Dated token pricing, thinking-token billing and grounding prices |
| LOST-MIDDLE | Liu et al., Lost in the Middle (TACL 2024) | https://aclanthology.org/2024.tacl-1.9/ | Context-position effects; context window is not equivalent to context utilization |

