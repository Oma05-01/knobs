import { z } from "zod";
import { ProviderIdSchema } from "./model";

export const PricingCacheWriteRateSchema = z.object({
  windowId: z.string().min(1),
  ratePerMillionTokens: z.number().finite().nonnegative(),
});

export const PricingContextBandSchema = z.object({
  thresholdInputTokens: z.number().int().positive(),
  thresholdRule: z.literal("strictly_greater_than"),
  multipliers: z.object({
    input: z.number().finite().positive(),
    cachedInput: z.number().finite().positive(),
    cacheWrite: z.number().finite().positive(),
    output: z.number().finite().positive(),
  }),
  appliesTo: z.literal("entire_request"),
  notes: z.array(z.string().min(1)).default([]),
});

export const PricingUsageChargeSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  unit: z.string().min(1),
  ratePerUnit: z.number().finite().nonnegative().optional(),
  ratePerThousandUnits: z.number().finite().nonnegative().optional(),
  freeUnitsPerPeriod: z.number().finite().nonnegative().default(0),
  quotaPeriod: z.enum(["none", "day", "month"]),
  quotaScopeId: z.string().min(1),
  dailyLimitUnits: z.number().finite().positive().optional(),
  sourceId: z.string().min(1),
  notes: z.array(z.string().min(1)).default([]),
}).refine(
  (charge) => (charge.ratePerUnit !== undefined) !== (charge.ratePerThousandUnits !== undefined),
  "Exactly one of ratePerUnit or ratePerThousandUnits must be supplied.",
);

export const ExcludedPricingComponentSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  reason: z.string().min(1),
  sourceId: z.string().min(1).optional(),
});

export const ModelPricingSchema = z.object({
  providerId: ProviderIdSchema,
  modelId: z.string().min(1),
  pricingKey: z.string().min(1),
  billingTier: z.literal("standard"),
  inputPerMillionTokens: z.number().finite().nonnegative(),
  outputPerMillionTokens: z.number().finite().nonnegative(),
  cachedInputPerMillionTokens: z.number().finite().nonnegative().optional(),
  cacheWriteRates: z.array(PricingCacheWriteRateSchema).default([]),
  contextPricing: PricingContextBandSchema.optional(),
  outputTokenTreatment: z.literal("reasoning_included"),
  usageCharges: z.array(PricingUsageChargeSchema).default([]),
  excludedComponents: z.array(ExcludedPricingComponentSchema).default([]),
  sourceIds: z.array(z.string().min(1)).min(1),
  pricingNotes: z.array(z.string().min(1)).default([]),
});

export const PricingSnapshotSchema = z.object({
  schemaVersion: z.literal(2),
  snapshotId: z.string().min(1),
  snapshotDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  currency: z.literal("USD"),
  tokenUnit: z.literal("per_million_tokens"),
  billingTier: z.literal("standard"),
  disclaimer: z.string().min(1),
  prices: z.array(ModelPricingSchema).min(1),
});

export const PricingSourceSchema = z.object({
  id: z.string().min(1),
  providerId: ProviderIdSchema,
  title: z.string().min(1),
  url: z.string().url(),
  verifiedAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  notes: z.string().optional(),
});

export const PricingSourceCatalogSchema = z.array(PricingSourceSchema);

export const ToolUsageSchema = z.object({
  chargeId: z.string().min(1),
  units: z.number().finite().nonnegative(),
  /** Units already consumed in this quota window before this usage is added. */
  periodUsageBefore: z.number().finite().nonnegative().optional(),
});

export const RequestTokenUsageSchema = z.object({
  modelId: z.string().min(1),
  /** Uncached input tokens, excluding cache reads and cache writes. */
  inputTokens: z.number().int().nonnegative().default(0),
  /** Cache-read/hit tokens, separated from ordinary input tokens. */
  cachedInputTokens: z.number().int().nonnegative().default(0),
  /** Tokens billed at a provider-specific cache-write rate. */
  cacheWriteTokens: z.number().int().nonnegative().default(0),
  cacheWriteWindow: z.string().min(1).optional(),
  /** Billable output tokens. Includes reasoning tokens where the provider bills them as output. */
  outputTokens: z.number().int().nonnegative().default(0),
  /** Optional telemetry subset. It is never added on top of outputTokens. */
  reasoningTokens: z.number().int().nonnegative().optional(),
  toolUsage: z.array(ToolUsageSchema).default([]),
}).strict().superRefine((usage, context) => {
  const chargeIds = usage.toolUsage.map((item) => item.chargeId);
  if (new Set(chargeIds).size !== chargeIds.length) {
    context.addIssue({
      code: "custom",
      path: ["toolUsage"],
      message: "Aggregate each chargeId into one toolUsage entry per request.",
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
      message: "reasoningTokens is a telemetry subset and cannot exceed billable outputTokens.",
    });
  }
});

export type PricingSnapshot = z.infer<typeof PricingSnapshotSchema>;
export type ModelPricing = z.infer<typeof ModelPricingSchema>;
export type PricingSource = z.infer<typeof PricingSourceSchema>;
export type PricingUsageCharge = z.infer<typeof PricingUsageChargeSchema>;
export type RequestTokenUsage = z.input<typeof RequestTokenUsageSchema>;
export type ParsedRequestTokenUsage = z.output<typeof RequestTokenUsageSchema>;
export type ToolUsage = z.infer<typeof ToolUsageSchema>;
