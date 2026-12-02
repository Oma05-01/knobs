import { z } from "zod";
import type { ParsedModelCompatibilityRequest } from "./model-configuration";
import { ToolUsageSchema } from "./pricing";

/**
 * Editable usage assumptions for the Studio cost simulator.
 * These are estimates, not provider telemetry or invoice records.
 */
export const StudioUsageEstimateSchema = z.object({
  inputTokens: z.number().int().nonnegative().default(1_200),
  cachedInputTokens: z.number().int().nonnegative().default(0),
  cacheWriteTokens: z.number().int().nonnegative().default(0),
  cacheWriteWindow: z.string().min(1).optional(),
  outputTokens: z.number().int().nonnegative().default(600),
  reasoningTokens: z.number().int().nonnegative().optional(),
  toolUsage: z.array(ToolUsageSchema).default([]),
}).strict().superRefine((usage, context) => {
  const chargeIds = usage.toolUsage.map((item) => item.chargeId);
  if (new Set(chargeIds).size !== chargeIds.length) {
    context.addIssue({
      code: "custom",
      path: ["toolUsage"],
      message: "Use one aggregated toolUsage entry per chargeId.",
    });
  }
  if (usage.cacheWriteTokens > 0 && !usage.cacheWriteWindow) {
    context.addIssue({
      code: "custom",
      path: ["cacheWriteWindow"],
      message: "cacheWriteWindow is required when cacheWriteTokens is greater than zero.",
    });
  }
  if (usage.cacheWriteTokens === 0 && usage.cacheWriteWindow !== undefined) {
    context.addIssue({
      code: "custom",
      path: ["cacheWriteWindow"],
      message: "cacheWriteWindow must be omitted when cacheWriteTokens is zero.",
    });
  }
  if (usage.reasoningTokens !== undefined && usage.reasoningTokens > usage.outputTokens) {
    context.addIssue({
      code: "custom",
      path: ["reasoningTokens"],
      message: "reasoningTokens is a subset of outputTokens and cannot exceed it.",
    });
  }
});

export type StudioUsageEstimate = z.infer<typeof StudioUsageEstimateSchema>;
export type StudioConfiguration = ParsedModelCompatibilityRequest;
export type StudioConfigurationPatch = Partial<Omit<StudioConfiguration, "modelId" | "inputTokensEstimate">>;

export interface StudioDerivedState {
  modelId: string;
  compatibilityStatus: "compatible" | "incompatible";
  compatibilityIssueCount: number;
  capabilityEvidenceCount: number;
  measuredDimensionCount: number;
  requestCostUsd: number | null;
  monthlyCostUsd: number | null;
  pricingSnapshotDate: string | null;
  /** Always true for the default Studio scenario until a real run is imported. */
  usesEstimatedUsage: true;
}
