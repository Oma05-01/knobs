import { z } from "zod";
import { CapabilityDimensionSchema } from "./benchmark";

export const PublishedBenchmarkObservationSchema = z.object({
  id: z.string().min(1),
  publisher: z.string().min(1),
  benchmarkId: z.string().min(1),
  benchmarkVersion: z.string().min(1),
  modelNameAsReported: z.string().min(1),
  modelId: z.string().min(1),
  configurationAsReported: z.string().min(1),
  score: z.number().finite(),
  scoreUnit: z.string().min(1),
  category: z.string().min(1),
  publishedAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  sourceUrl: z.string().url(),
  evidenceLabel: z.literal("published_benchmark"),
  notes: z.string().optional(),
  metricId: z.string().min(1).optional(),
  scenarioId: z.string().min(1).optional(),
  evaluationTarget: z.enum(["model", "agent_system", "model_and_harness"]).optional(),
  agentHarness: z.string().min(1).optional(),
});

export const PublishedBenchmarkSnapshotSchema = z.object({
  researchSnapshot: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  observations: z.array(PublishedBenchmarkObservationSchema),
  displayRules: z.array(z.string().min(1)).default([]),
});

export const CapabilityEvidenceClassificationSchema = z.enum([
  "dimension_specific",
  "contextual_composite",
  "agent_system",
  "supplementary",
  "historical_only",
]);

export const CapabilityEvidenceSchema = z.object({
  observationId: z.string(),
  modelId: z.string(),
  modelNameAsReported: z.string(),
  publisher: z.string(),
  sourceBenchmarkId: z.string(),
  benchmarkId: z.string(),
  benchmarkName: z.string(),
  benchmarkVersionAsReported: z.string(),
  benchmarkCatalogVersion: z.string(),
  metricId: z.string().nullable(),
  metricLabel: z.string().nullable(),
  metricDirection: z.string().nullable(),
  score: z.number(),
  scoreUnit: z.string(),
  configurationAsReported: z.string(),
  publishedAt: z.string(),
  sourceUrl: z.string().url(),
  evaluationTarget: z.enum(["model", "agent_system", "model_and_harness"]),
  classification: CapabilityEvidenceClassificationSchema,
  agentHarness: z.string().nullable(),
  notes: z.array(z.string()),
});

export const CapabilityDimensionAssessmentSchema = z.object({
  dimension: CapabilityDimensionSchema,
  label: z.string(),
  status: z.enum(["published_evidence_available", "not_measured"]),
  evidence: z.array(CapabilityEvidenceSchema),
  explanation: z.string(),
});

export const CapabilityProfileSchema = z.object({
  modelId: z.string(),
  modelName: z.string().nullable(),
  providerId: z.string().nullable(),
  providerName: z.string().nullable(),
  researchSnapshot: z.string(),
  dimensions: z.array(CapabilityDimensionAssessmentSchema),
  contextualEvidence: z.array(CapabilityEvidenceSchema),
  agentSystemEvidence: z.array(CapabilityEvidenceSchema),
  supplementaryEvidence: z.array(CapabilityEvidenceSchema),
  historicalEvidence: z.array(CapabilityEvidenceSchema),
  configurationEffects: z.object({
    status: z.literal("not_measured"),
    explanation: z.string(),
  }),
});

export type PublishedBenchmarkObservation = z.infer<typeof PublishedBenchmarkObservationSchema>;
export type PublishedBenchmarkSnapshot = z.infer<typeof PublishedBenchmarkSnapshotSchema>;
export type CapabilityEvidence = z.infer<typeof CapabilityEvidenceSchema>;
export type CapabilityEvidenceClassification = z.infer<typeof CapabilityEvidenceClassificationSchema>;
export type CapabilityDimensionAssessment = z.infer<typeof CapabilityDimensionAssessmentSchema>;
export type CapabilityProfile = z.infer<typeof CapabilityProfileSchema>;
