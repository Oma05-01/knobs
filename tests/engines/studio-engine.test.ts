import { describe, expect, it } from "vitest";
import { deriveStudioSnapshot, summarizeStudioSnapshot } from "../../src/engines/studio-engine";
import { useStudioStore } from "../../src/store/studio-store";

describe("Studio derived state engine", () => {
  it("derives compatibility, capability evidence and economics from the same model", () => {
    useStudioStore.getState().reset();
    const state = useStudioStore.getState();
    const snapshot = deriveStudioSnapshot({
      configuration: state.configuration,
      estimatedUsage: state.estimatedUsage,
      requestsPerMonth: state.requestsPerMonth,
    });

    expect(snapshot.modelId).toBe("gpt-6.2-astra");
    expect(snapshot.compatibility.ok).toBe(true);
    expect(snapshot.capabilityProfile?.modelId).toBe(snapshot.modelId);
    expect(snapshot.requestCost?.modelId).toBe(snapshot.modelId);
    expect(snapshot.monthlyProjection?.modelId).toBe(snapshot.modelId);
    expect(snapshot.usageLabel).toBe("editable_estimate");
  });

  it("does not invent measured capability when no exact model observations exist", () => {
    const state = useStudioStore.getState();
    const snapshot = deriveStudioSnapshot({
      configuration: { ...state.configuration, modelId: "gpt-6.2-sol" },
      estimatedUsage: state.estimatedUsage,
      requestsPerMonth: state.requestsPerMonth,
    });

    expect(snapshot.capabilityProfile?.dimensions.every(
      (dimension) => dimension.status === "not_measured",
    )).toBe(true);
    expect(snapshot.capabilityProfile?.configurationEffects.status).toBe("not_measured");
  });

  it("keeps incompatible configuration visible while still calculating its usage economics", () => {
    const state = useStudioStore.getState();
    const snapshot = deriveStudioSnapshot({
      configuration: { ...state.configuration, temperature: 0.7 },
      estimatedUsage: state.estimatedUsage,
      requestsPerMonth: state.requestsPerMonth,
    });

    expect(snapshot.compatibility.ok).toBe(false);
    expect(snapshot.requestCost).not.toBeNull();
    expect(snapshot.monthlyProjection).not.toBeNull();
  });

  it("returns a readable summary for dashboard readouts", () => {
    const state = useStudioStore.getState();
    const snapshot = deriveStudioSnapshot({
      configuration: state.configuration,
      estimatedUsage: state.estimatedUsage,
      requestsPerMonth: state.requestsPerMonth,
    });
    const summary = summarizeStudioSnapshot(snapshot);

    expect(summary.compatibilityStatus).toBe("compatible");
    expect(summary.requestCostUsd).toBeCloseTo(0.0336, 8);
    expect(summary.monthlyCostUsd).toBeCloseTo(336, 8);
    expect(summary.usesEstimatedUsage).toBe(true);
  });

  it("surfaces monthly projection errors instead of silently dropping tool costs", () => {
    const state = useStudioStore.getState();
    const snapshot = deriveStudioSnapshot({
      configuration: { ...state.configuration, modelId: "gemini-4-carbon", apiSurface: "interactions" },
      estimatedUsage: {
        ...state.estimatedUsage,
        toolUsage: [{ chargeId: "google_search_grounding", units: 2 }],
      },
      requestsPerMonth: state.requestsPerMonth,
    });

    // The monthly projection handles this model's monthly shared quota and keeps
    // its zero-prior-usage assumption visible in the underlying projection.
    expect(snapshot.requestCost).not.toBeNull();
    expect(snapshot.monthlyProjection).not.toBeNull();
    expect(snapshot.monthlyProjection?.assumptions.join(" ")).toContain("assumed to be zero");
  });
});
