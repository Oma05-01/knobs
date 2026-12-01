# Phase 1.1 — Model registry

Snapshot: 2026-12-01

## Scope

The initial registry contains six API models: GPT-6.2 Astra and Sol, Claude Opus 5.5 and Sonnet 5.5, and Gemini 4 Carbon and Argon.

The registry is intentionally a capability/compatibility index, not a benchmark ranking. Published benchmark observations remain in their separate dataset and must retain the exact model ID and configuration used by the publisher.

## Important modelling rules

- Provider API parameter support is model-specific. The UI must read the registry rather than assume one universal parameter set.
- `unknown` is not equivalent to `supported`. Keep an unverified control unavailable.
- `reasoningEffort` and `reasoningMode` are separate controls. OpenAI documents `standard`/`pro` reasoning modes independently of effort.
- Context window, max input, synchronous max output and long-decode max output are separate fields. Do not combine them into one number.
- The context-load knob represents the prompt/context actually supplied by the application. It does not change the model's context-window limit.
- Pricing is stored separately in `src/data/phase-1/model-pricing-snapshot-2026-12-01.json` and linked with `pricingKey`. Do not duplicate prices here.
- Provider prices are standard-tier token rates only. Tool charges, cache-write/storage charges, long-context tiers and other service tiers need separate pricing entries before the economics engine includes them.
- `temperature`, `topP`, and `topK` must not appear as usable controls when the model status is `unsupported` or `unknown`.
- Tool availability does not mean that tools are automatically enabled. A request/application must configure the tool and may incur extra requests or separate charges.

## Benchmark identity warning

The published Artificial Analysis v5 observations in the Phase 1 benchmark file refer to exact versions such as `gpt-6-astra` and `gpt-6.1-sol`. They must not be attached to the newer `gpt-6.2-astra` or `gpt-6.2-sol` registry entries. Model IDs are exact identifiers, not family aliases.

## Evidence policy

Every model and parameter declaration includes source IDs. The runtime parser verifies that each source ID resolves in `src/data/sources/model-sources.json`. When a provider page does not explicitly establish a parameter, the registry records `unknown` rather than making an inference.

## Files

- `src/data/models/model-registry.json`: model identities, request surfaces, limits, controls and pricing keys.
- `src/data/sources/model-sources.json`: official documentation references and verification date.
- `src/types/model.ts`: Zod schemas and inferred TypeScript types.
- `src/engines/model-registry.ts`: parsing, reference validation and lookup functions.
- `tests/compatibility/model-registry.test.ts`: registry and compatibility tests.
