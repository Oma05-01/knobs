# Phase 2.4 — Shared Configuration State

## Purpose

The Studio's selected model, request configuration, estimated usage and monthly request volume live in one Zustand store. The capability, compatibility and pricing engines remain pure modules; `deriveStudioSnapshot` combines their outputs for the UI.

## State boundaries

- `configuration`: provider/model request settings validated by `ModelCompatibilityRequestSchema`.
- `estimatedUsage`: editable token and tool-usage assumptions validated by `StudioUsageEstimateSchema`.
- `requestsPerMonth`: positive integer workload assumption.
- Actions: select model, update configuration, set reasoning controls, update usage, update volume, reset.

The store is in-memory only. URL serialization and persistence are intentionally deferred to Phase 2.5.

## Model switching

Selecting a registered model changes the API surface to that model's recommended surface and clears model-specific controls and enabled tools. Token usage assumptions are preserved. The output budget is clamped to the new model's registered standard output limit. Unknown model IDs are rejected without changing state.

## Derived view model

`deriveStudioSnapshot` computes:

1. Provider compatibility using `resolveModelCompatibility`.
2. Published capability evidence using `getCapabilityProfile`.
3. Estimated request cost using `calculateRequestCost`.
4. Estimated monthly expenditure using `calculateMonthlyProjection`.

All four calculations use the same selected model ID. Failures in cost projections are returned as explicit issue strings rather than hidden or replaced with zero.

## Evidence and economics honesty

- Capability scores are not invented. Missing dimension-specific evidence remains `not_measured`.
- Published composite scores remain contextual evidence through the capability engine.
- Configuration effects remain `not_measured` until matched Knobs experiments are available.
- The starter token usage is an editable illustrative estimate, not provider telemetry.
- Pricing remains a versioned Standard-tier estimate, not a live quote or invoice.
- A pricing calculation can succeed while a request configuration is incompatible; the UI should show those two outcomes separately.

## Future integration

Phase 2.5 will serialize a safe subset of configuration and workload assumptions to shareable URLs. The provider API adapter layer will later consume only configurations that pass compatibility resolution.
