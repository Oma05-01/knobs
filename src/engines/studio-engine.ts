import { calculateMonthlyProjection, calculateRequestCost } from "./pricing-engine";
import { getCapabilityProfile } from "./capability-engine";
import { getModelById } from "./model-registry";
import { resolveModelCompatibility } from "./model-compatibility";
import type { RequestCostBreakdown, MonthlyCostProjection } from "./pricing-engine";
import type { ModelCompatibilityResolution } from "../types/model-configuration";
import type { CapabilityProfile } from "../types/capability";
import type { StudioConfiguration, StudioUsageEstimate } from "../types/studio";

export interface StudioSnapshot {
  modelId: string;
  modelName: string | null;
  compatibility: ModelCompatibilityResolution;
  capabilityProfile: CapabilityProfile | null;
  requestCost: RequestCostBreakdown | null;
  requestCostIssue: string | null;
  monthlyProjection: MonthlyCostProjection | null;
  monthlyProjectionIssue: string | null;
  usageLabel: "editable_estimate";
}

/**
 * Derives every Studio panel from one configuration and usage state. No result
 * is cached or persisted separately, preventing stale UI readouts.
 */
export function deriveStudioSnapshot(input: {
  configuration: StudioConfiguration;
  estimatedUsage: StudioUsageEstimate;
  requestsPerMonth: number;
}): StudioSnapshot {
  const { configuration, estimatedUsage, requestsPerMonth } = input;
  const model = getModelById(configuration.modelId);
  const compatibility = resolveModelCompatibility(configuration);
  const capabilityProfile = model ? getCapabilityProfile(model.id) : null;

  let requestCost: RequestCostBreakdown | null = null;
  let requestCostIssue: string | null = null;
  let monthlyProjection: MonthlyCostProjection | null = null;
  let monthlyProjectionIssue: string | null = null;

  if (model) {
    try {
      requestCost = calculateRequestCost({
        modelId: model.id,
        ...estimatedUsage,
      });
    } catch (error) {
      requestCostIssue = error instanceof Error ? error.message : "Request cost could not be calculated.";
    }

    try {
      const { toolUsage, ...usagePerRequest } = estimatedUsage;
      monthlyProjection = calculateMonthlyProjection({
        modelId: model.id,
        requestsPerMonth,
        usagePerRequest,
        toolUsagePerRequest: toolUsage.map(({ chargeId, units }) => ({ chargeId, units })),
      });
    } catch (error) {
      monthlyProjectionIssue = error instanceof Error
        ? error.message
        : "Monthly projection could not be calculated.";
    }
  } else {
    requestCostIssue = `Unknown model '${configuration.modelId}'.`;
    monthlyProjectionIssue = requestCostIssue;
  }

  return {
    modelId: configuration.modelId,
    modelName: model?.displayName ?? null,
    compatibility,
    capabilityProfile,
    requestCost,
    requestCostIssue,
    monthlyProjection,
    monthlyProjectionIssue,
    usageLabel: "editable_estimate",
  };
}

export function summarizeStudioSnapshot(snapshot: StudioSnapshot) {
  const capabilityEvidence = snapshot.capabilityProfile
    ? [
      ...snapshot.capabilityProfile.dimensions.flatMap((item) => item.evidence),
      ...snapshot.capabilityProfile.contextualEvidence,
      ...snapshot.capabilityProfile.agentSystemEvidence,
      ...snapshot.capabilityProfile.supplementaryEvidence,
      ...snapshot.capabilityProfile.historicalEvidence,
    ]
    : [];

  return {
    modelId: snapshot.modelId,
    compatibilityStatus: snapshot.compatibility.ok ? "compatible" as const : "incompatible" as const,
    compatibilityIssueCount: snapshot.compatibility.ok ? 0 : snapshot.compatibility.issues.length,
    capabilityEvidenceCount: capabilityEvidence.length,
    measuredDimensionCount: snapshot.capabilityProfile?.dimensions.filter(
      (dimension) => dimension.status === "published_evidence_available",
    ).length ?? 0,
    requestCostUsd: snapshot.requestCost?.totalCostUsd ?? null,
    monthlyCostUsd: snapshot.monthlyProjection?.projectedMonthlyCostUsd ?? null,
    pricingSnapshotDate: snapshot.requestCost?.snapshotDate ?? snapshot.monthlyProjection?.snapshotDate ?? null,
    usesEstimatedUsage: true as const,
  };
}
