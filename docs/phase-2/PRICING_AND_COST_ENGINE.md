# Phase 2.3 — Pricing & Cost Engine

## Scope

This milestone adds a pure, local calculator over versioned Standard-tier provider pricing. It does not call provider APIs, read billing accounts, store credentials, or claim to reproduce an invoice.

## Data model

- `src/data/pricing/pricing-snapshot-2026-12-02.json` contains the Standard price cards for the six registered models.
- `src/data/sources/pricing-sources.json` records official provider pricing pages and verification dates.
- `src/types/pricing.ts` defines the Zod schemas for snapshots, token usage, tool charges and exclusions.
- `src/engines/pricing-engine.ts` validates model-to-price/source relationships and computes itemized request and monthly projections.

The earlier Phase 1 pricing file remains unchanged as a historical research artifact. The new v2 snapshot is the input to the calculator.

## Normalized token usage contract

Provider adapters must normalize usage into mutually exclusive billed categories:

- `inputTokens`: uncached input tokens only.
- `cachedInputTokens`: cache reads/hits only.
- `cacheWriteTokens`: tokens billed using a provider cache-write rate.
- `outputTokens`: billable output tokens, including reasoning tokens where the provider bills them as output.
- `reasoningTokens`: optional telemetry subset of `outputTokens`; it is never added a second time.

Do not pass a provider's aggregate input count as `inputTokens` and then add cache tokens again. For providers whose response reports cache reads as a subset of total input, normalize by subtracting the cache-read subset before passing the values here.

For Google Gemini 4, implicit-cache tokens are represented as cached input. This snapshot does not invent a separate cache-write charge because the documented Gemini 4 caching price is the cached-token rate.

## Pricing rules represented

- OpenAI GPT-6.2 Astra and Sol Standard short-context rates, 30-minute/12-hour cache-write rates, and the documented >272,000 input-token full-request multiplier.
- Anthropic Claude Opus 5.5 and Sonnet 5.5 Standard rates, cache-read pricing, and 5-minute/1-hour cache-write rates. Their 1M context windows are listed at standard per-token pricing in current Anthropic documentation.
- Google Gemini 4 Carbon and Argon Standard paid-tier token rates, implicit cached-input rate, Google Search grounding charges and Google Maps grounding charges with the documented monthly free allowance.
- OpenAI web-search and Responses API file-search tool-call fees.
- Anthropic server-side web-search call fees.

## Important limitations

- Only Standard processing is calculated. Batch, Flex, Fast, Ultrafast, Priority, background discounts, regional processing and negotiated rates are excluded.
- Some tool charges and storage/runtime costs are excluded explicitly on each price card. An excluded component must not be represented as zero-cost.
- Google Search and Maps monthly free allowances are shared across Gemini 3+ models. `periodUsageBefore` (request-level) or `priorPeriodUsageByQuotaScope` (monthly projection) should be supplied for an in-progress quota period. Otherwise the estimate assumes zero prior usage and says so.
- Google Search has a provider daily request limit. The current monthly projection does not model the daily distribution or enforce provider rate limits.
- Google audio and other modality-specific pricing needs a modality-aware usage contract before those workloads can be estimated exactly. The current Gemini pricing card calls out that exclusion.
- Tool-result/search-content tokens are included in model input-token counts, and tool-call fees are separate. Do not count those tokens twice.
- Long-context pricing thresholds are evaluated per request, never against cumulative monthly token volume.

## Calculation formulas

For a standard token category:

`cost = tokens / 1,000,000 * ratePerMillionTokens * applicableMultiplier`

OpenAI GPT-6.2 Astra and Sol apply the documented input/cache multiplier and output multiplier to the full request when that individual request exceeds 272,000 input tokens.

For a tool charge priced per thousand units:

`toolCost = billableUnits / 1,000 * ratePerThousandUnits`

For a quota-backed charge:

`freeUnitsApplied = min(units, max(0, freeAllowance - periodUsageBefore))`

`billableUnits = units - freeUnitsApplied`

Monthly projections calculate each request's token pricing tier first, then multiply by monthly request volume. The long-context threshold must not be triggered by summing tokens across the month.

## Verification

The tests cover catalog/schema integrity, exact model pricing-key matching, source validation, token-category itemization, reasoning-token non-duplication, OpenAI long-context pricing, cache durations, provider tool fees, Google monthly grounding quotas and monthly projections.
