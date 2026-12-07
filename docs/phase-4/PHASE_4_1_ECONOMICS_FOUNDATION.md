# Phase 4.1 — Economics foundation

## Scope

This milestone adds three pure calculation/presentation helpers without changing the existing pricing snapshot, request usage schema, Studio store or UI:

1. A provenance-aware economics ledger based on the existing request-cost breakdown.
2. An output-ceiling scenario that computes the request cost if the configured output cap were fully consumed, holding supplied input/cache/tool quantities constant.
3. A simplified cache-write break-even calculation using published input, cache-write and cached-read rates in the selected pricing card.

## Economics ledger

`buildEconomicsLedger(breakdown, quantityEvidence, catalog?)` adds provenance to each line:

- Quantity provenance: `your_input`, `measured_telemetry` or `assumption`.
- Rate provenance: `price_book`.
- Multiplier provenance: `price_book` when a non-unit pricing multiplier applies.
- Source IDs: model pricing sources for token lines and the applicable usage-charge source for tool lines.

When reasoning-token usage is provided, billable output is split into visible output and reasoning output for display. The split uses the same output rate and multiplier and sums to the original output charge. Reasoning tokens are never added on top of output tokens. When reasoning-token usage is absent, output remains one combined line and is labelled as an unavailable split.

## Output ceiling

`calculateOutputCeilingEstimate(input, catalog?)` reuses `calculateRequestCost` with `outputTokens` set to `outputCeilingTokens`. It reports input/cache cost, maximum output cost, tool fees and their combined per-call cost.

This is a ceiling scenario only for the quantities supplied. It is not an expected cost, a provider quote, or a bound on a multi-call workflow unless all additional calls and fees are included in the input assumptions. Callers should use the model compatibility resolver to validate that the configured output ceiling is supported before presenting it as an active configuration.

## Cache break-even

`calculateCacheBreakEven(modelId, windowId, catalog?)` compares:

- the extra per-million-token cost of writing to cache rather than paying ordinary input pricing; and
- the per-million-token saving each time that same cached content is read rather than sent as ordinary input.

The result is the minimum whole number of full one-million-token reuse reads needed to recover the write premium. It explicitly returns `unsupported` when the selected model/window lacks the required rates.

This simplified estimate does not model provider-specific minimum cacheable prefixes, cache TTL, reuse eligibility, storage fees, request distributions or context-band edge cases. Those need explicit provider data and separate controls before being included in the main simulator.

## Not included yet

- No inferred reasoning-effort multipliers.
- No generated tool-definition token count; users must not be shown an invented overhead.
- No calls-per-task, retries, agent loops or cost-per-task calculations.
- No cache hit-rate control or monthly cache distribution.
- No UI wiring or new Studio controls.
- No pricing values or source verification changes.

## Verification

The new tests cover output split conservation, provenance/source linkage, output-ceiling arithmetic and cache break-even cases. Existing pricing calculations remain the canonical source of token and tool arithmetic.
