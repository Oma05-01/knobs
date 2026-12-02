import { z } from "zod";

export const CapabilityDimensionSchema = z.enum([
  "general_knowledge",
  "scientific_reasoning",
  "mathematical_reasoning",
  "coding",
  "software_engineering",
  "agentic_terminal",
  "computer_use",
  "long_context",
  "knowledge_work",
  "general_capability",
]);

export const BenchmarkKindSchema = z.enum([
  "benchmark",
  "benchmark_suite",
  "composite_index",
  "evaluation_protocol",
  "capability_measure",
]);

export const BenchmarkStatusSchema = z.enum([
  "current",
  "current_with_caveats",
  "supplementary",
  "historical_only",
]);

export const BenchmarkSourceTypeSchema = z.enum([
  "benchmark_leaderboard",
  "methodology",
  "benchmark_suite",
  "project_homepage",
  "paper",
  "benchmark_homepage",
  "methodology_note",
  "dataset_card",
  "research_audit",
  "benchmark_methodology",
  "code_repository",
  "benchmark_review",
  "benchmark_audit",
]);

export const BenchmarkMetricSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  unit: z.string().min(1),
  direction: z.enum(["higher_is_better", "higher_is_more_capable", "lower_is_better", "metric_dependent"]),
  aggregation: z.string().min(1),
  confidenceIntervalExpected: z.union([z.boolean(), z.literal("recommended"), z.literal("depends_on_scenario")]),
  notes: z.array(z.string()).default([]),
});

export const BenchmarkDatasetSchema = z.object({
  itemCount: z.number().int().positive().optional(),
  itemCountLabel: z.string().min(1).optional(),
  releaseDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  notes: z.string().optional(),
});

export const BenchmarkDefinitionSchema = z.object({
  id: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  name: z.string().min(1),
  publisher: z.string().min(1),
  kind: BenchmarkKindSchema,
  version: z.string().min(1),
  status: BenchmarkStatusSchema,
  catalogRole: z.enum(["core", "core_suite", "core_protocol", "contextual_composite", "contextual_measure", "supplementary", "historical_context_only"]),
  evaluationTarget: z.enum(["model", "agent_system", "model_and_harness"]),
  capabilityDimensions: z.array(CapabilityDimensionSchema).min(1),
  description: z.string().min(1),
  dataset: BenchmarkDatasetSchema.optional(),
  metrics: z.array(BenchmarkMetricSchema).min(1),
  reportingRequirements: z.array(z.string().min(1)).min(1),
  limitations: z.array(z.string().min(1)).min(1),
  comparabilityRules: z.array(z.string().min(1)).min(1),
  sourceIds: z.array(z.string().min(1)).min(1),
});

export const BenchmarkSourceSchema = z.object({
  id: z.string().min(1),
  publisher: z.string().min(1),
  sourceType: BenchmarkSourceTypeSchema,
  title: z.string().min(1),
  url: z.string().url(),
  verifiedAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  notes: z.string().optional(),
});

export const BenchmarkCatalogSchema = z.object({
  schemaVersion: z.literal(1),
  snapshotDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  principles: z.array(z.string().min(1)).min(1),
  capabilityDimensions: z.array(z.object({
    id: CapabilityDimensionSchema,
    label: z.string().min(1),
    description: z.string().min(1),
  })).min(1),
  benchmarks: z.array(BenchmarkDefinitionSchema).min(1),
});

export const BenchmarkSourceCatalogSchema = z.array(BenchmarkSourceSchema);

export type CapabilityDimension = z.infer<typeof CapabilityDimensionSchema>;
export type BenchmarkKind = z.infer<typeof BenchmarkKindSchema>;
export type BenchmarkStatus = z.infer<typeof BenchmarkStatusSchema>;
export type BenchmarkMetric = z.infer<typeof BenchmarkMetricSchema>;
export type BenchmarkDefinition = z.infer<typeof BenchmarkDefinitionSchema>;
export type BenchmarkCatalog = z.infer<typeof BenchmarkCatalogSchema>;
export type BenchmarkSource = z.infer<typeof BenchmarkSourceSchema>;
