import { z } from "zod";

/**
 * Experiment definitions describe the protocol before any provider call is made.
 * Run records contain measurements from one task/configuration/attempt tuple.
 * Raw prompts and model outputs are deliberately not required in these records.
 */

export const experimentDesignSchema = z.enum([
  "paired_single_factor",
  "factorial",
  "observational",
]);

export const experimentStatusSchema = z.enum([
  "draft",
  "pilot",
  "approved",
  "running",
  "completed",
  "archived",
]);

export const evaluationMetricSchema = z.enum([
  "task_success_rate",
  "mean_task_score",
  "pass_at_k",
  "cost_per_successful_task",
  "latency_p50_ms",
  "latency_p95_ms",
  "tokens_per_task",
]);

export const scorerTypeSchema = z.enum([
  "exact_match",
  "unit_test",
  "rule_based",
  "human_review",
  "llm_judge_assisted",
]);

export const experimentFactorSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  category: z.enum([
    "reasoning",
    "sampling",
    "context",
    "augmentation",
    "attempts",
    "model_selection",
    "other",
  ]),
  description: z.string().min(1),
  values: z.array(z.string().min(1)).min(2),
  providerSpecific: z.boolean(),
});

export const experimentConditionSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  factorValues: z.record(z.string(), z.string()),
});

export const experimentProtocolSchema = z.object({
  id: z.string().min(1),
  version: z.string().min(1),
  title: z.string().min(1),
  status: experimentStatusSchema,
  design: experimentDesignSchema,
  objective: z.string().min(1),
  hypothesis: z.string().min(1),
  unitOfAnalysis: z.literal("task_id"),
  taskSet: z.object({
    id: z.string().min(1),
    version: z.string().min(1),
    selection: z.enum(["stratified", "random", "fixed_public_benchmark"]),
    taskContentPolicy: z.enum(["original_or_licensed_only", "public_benchmark_under_terms"]),
    strata: z.array(z.object({
      id: z.string().min(1),
      label: z.string().min(1),
      capabilityDimension: z.string().min(1),
    })).min(1),
  }),
  factors: z.array(experimentFactorSchema).min(1),
  conditions: z.array(experimentConditionSchema).min(2),
  controls: z.object({
    sameTaskIdsAcrossConditions: z.boolean(),
    samePromptTemplateVersion: z.boolean(),
    sameScorerVersion: z.boolean(),
    sameModelWithinSingleFactorStudy: z.boolean(),
    holdOtherFactorsConstant: z.boolean(),
    recordResolvedModelId: z.boolean(),
    recordProviderApiSurface: z.boolean(),
    fixedSystemPromptHash: z.boolean(),
  }),
  execution: z.object({
    randomizeConditionOrderPerTask: z.boolean(),
    interleaveConditions: z.boolean(),
    repetitionsPerTaskCondition: z.number().int().positive(),
    maxConcurrentRequests: z.number().int().positive(),
    retryProviderErrors: z.boolean(),
    retryTaskFailures: z.boolean(),
    retryLimit: z.number().int().nonnegative(),
    stopOnBudgetLimit: z.boolean(),
    maxBudgetUsd: z.number().positive(),
  }),
  scoring: z.object({
    primaryMetric: evaluationMetricSchema,
    scorerType: scorerTypeSchema,
    scorerVersion: z.string().min(1),
    blindHumanReview: z.boolean(),
    llmJudgeMayBeSolePrimaryScorer: z.boolean(),
    adjudicateAmbiguousResults: z.boolean(),
  }),
  statistics: z.object({
    confidenceLevel: z.number().gt(0).lt(1),
    binaryProportionInterval: z.literal("wilson_score"),
    pairedConditionComparison: z.enum(["paired_bootstrap_by_task", "exact_paired_test", "not_applicable"]),
    bootstrapResamples: z.number().int().min(1000),
    clusterUnit: z.literal("task_id"),
    sampleSizeRule: z.literal("pilot_then_precision_or_power_plan"),
  }),
  telemetry: z.object({
    captureInputTokens: z.boolean(),
    captureOutputTokens: z.boolean(),
    captureReasoningTokensWhenAvailable: z.boolean(),
    captureCachedTokensWhenAvailable: z.boolean(),
    captureProviderReportedCostWhenAvailable: z.boolean(),
    capturePricingSnapshotId: z.boolean(),
    captureTimeToFirstToken: z.boolean(),
    captureTotalLatency: z.boolean(),
    captureProviderRequestId: z.boolean(),
    captureRequestedAndResolvedModelIds: z.boolean(),
  }),
  dataHandling: z.object({
    rawPromptStorage: z.enum(["not_in_registry", "encrypted_private_store"]),
    rawOutputStorage: z.enum(["not_in_registry", "encrypted_private_store"]),
    prohibitSensitivePersonalData: z.boolean(),
    preserveTaskAndScorerVersions: z.boolean(),
    recordBenchmarkContaminationRisk: z.boolean(),
  }),
  references: z.array(z.string().url()).min(1),
});

export const taskSetManifestSchema = z.object({
  id: z.string().min(1),
  version: z.string().min(1),
  title: z.string().min(1),
  status: z.enum(["template", "pilot", "frozen", "retired"]),
  description: z.string().min(1),
  authoredTaskCount: z.number().int().nonnegative(),
  taskContentPolicy: z.enum(["original_or_licensed_only", "public_benchmark_under_terms"]),
  strata: z.array(z.object({
    id: z.string().min(1),
    label: z.string().min(1),
    capabilityDimension: z.string().min(1),
    plannedTaskCount: z.number().int().nonnegative().nullable(),
  })).min(1),
  taskRecords: z.array(z.object({
    id: z.string().min(1),
    stratumId: z.string().min(1),
    difficulty: z.enum(["easy", "medium", "hard", "expert", "unrated"]),
    promptTemplateVersion: z.string().min(1),
    scorerId: z.string().min(1),
    contentHash: z.string().min(1),
  })),
  contaminationDisclosure: z.string().min(1),
  licenseAndTermsReviewed: z.boolean(),
});

export const experimentRunSchema = z.object({
  id: z.string().min(1),
  experimentId: z.string().min(1),
  protocolVersion: z.string().min(1),
  taskSetId: z.string().min(1),
  taskSetVersion: z.string().min(1),
  taskId: z.string().min(1),
  stratumId: z.string().min(1),
  conditionId: z.string().min(1),
  executionOrder: z.number().int().positive(),
  attemptIndex: z.number().int().positive(),
  provider: z.string().min(1),
  requestedModelId: z.string().min(1),
  resolvedModelId: z.string().min(1),
  apiSurface: z.string().min(1),
  providerApiVersion: z.string().optional(),
  startedAt: z.string().min(1),
  completedAt: z.string().optional(),
  requestFingerprint: z.string().min(1),
  promptTemplateHash: z.string().min(1),
  outcome: z.object({
    status: z.enum(["completed", "timeout", "rate_limited", "provider_error", "invalid_output", "cancelled"]),
    success: z.boolean().nullable(),
    score: z.number().nullable(),
    scorerId: z.string().min(1),
    scorerVersion: z.string().min(1),
    humanAdjudicated: z.boolean(),
  }),
  usage: z.object({
    inputTokens: z.number().int().nonnegative().optional(),
    outputTokens: z.number().int().nonnegative().optional(),
    reasoningTokens: z.number().int().nonnegative().optional(),
    cachedInputTokens: z.number().int().nonnegative().optional(),
    cacheWriteTokens: z.number().int().nonnegative().optional(),
  }),
  latency: z.object({
    timeToFirstTokenMs: z.number().nonnegative().optional(),
    totalMs: z.number().nonnegative().optional(),
  }),
  cost: z.object({
    currency: z.literal("USD"),
    estimatedUsd: z.number().nonnegative().optional(),
    providerReportedUsd: z.number().nonnegative().optional(),
    pricingSnapshotId: z.string().optional(),
  }),
  toolUsage: z.object({
    calls: z.number().int().nonnegative().optional(),
    successfulCalls: z.number().int().nonnegative().optional(),
  }).optional(),
  providerRequestId: z.string().optional(),
  outputArtifactHash: z.string().optional(),
});

export type ExperimentProtocol = z.infer<typeof experimentProtocolSchema>;
export type ExperimentRun = z.infer<typeof experimentRunSchema>;
export type TaskSetManifest = z.infer<typeof taskSetManifestSchema>;
