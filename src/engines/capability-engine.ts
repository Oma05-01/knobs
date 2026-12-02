import rawObservations from "../data/phase-1/published-benchmark-observations.json";
import {
  benchmarkCatalog,
  getBenchmarkById,
} from "./benchmark-catalog";
import { getModelById } from "./model-registry";
import {
  CapabilityProfileSchema,
  PublishedBenchmarkSnapshotSchema,
  type CapabilityEvidence,
  type CapabilityEvidenceClassification,
  type CapabilityProfile,
  type PublishedBenchmarkObservation,
  type PublishedBenchmarkSnapshot,
} from "../types/capability";
import type { BenchmarkDefinition } from "../types/benchmark";

/**
 * Explicit source-ID normalization only. The publisher's reported version is
 * retained separately on every evidence item; no score or model identity is
 * inferred from a similar name.
 */
export const benchmarkIdAliases: Readonly<Record<string, string>> = {
  "artificial-analysis-intelligence-index-v5":
    "artificial-analysis-intelligence-index-v5-0-2",
};

export interface ResolvedPublishedObservation {
  observation: PublishedBenchmarkObservation;
  sourceBenchmarkId: string;
  benchmark: BenchmarkDefinition;
}

export interface ParsedPublishedBenchmarkSnapshot {
  snapshot: PublishedBenchmarkSnapshot;
  resolvedObservations: ResolvedPublishedObservation[];
}

function canonicalizeBenchmarkId(sourceBenchmarkId: string): string {
  return benchmarkIdAliases[sourceBenchmarkId] ?? sourceBenchmarkId;
}

export function parsePublishedBenchmarkSnapshot(
  input: unknown,
  benchmarks: BenchmarkDefinition[] = benchmarkCatalog.benchmarks,
): ParsedPublishedBenchmarkSnapshot {
  const snapshot = PublishedBenchmarkSnapshotSchema.parse(input);
  const benchmarkById = new Map(benchmarks.map((benchmark) => [benchmark.id, benchmark]));
  const observationIds = new Set<string>();
  const resolvedObservations = snapshot.observations.map((observation) => {
    if (observationIds.has(observation.id)) {
      throw new Error(`Duplicate published benchmark observation id: ${observation.id}`);
    }
    observationIds.add(observation.id);

    const benchmarkId = canonicalizeBenchmarkId(observation.benchmarkId);
    const benchmark = benchmarkById.get(benchmarkId);
    if (!benchmark) {
      throw new Error(
        `Observation ${observation.id} references unknown benchmark: ${observation.benchmarkId}`,
      );
    }

    if (observation.metricId && !benchmark.metrics.some((metric) => metric.id === observation.metricId)) {
      throw new Error(
        `Observation ${observation.id} references unknown metric ${observation.metricId} in ${benchmark.id}`,
      );
    }

    if (benchmark.kind === "composite_index" && observation.metricId && benchmark.metrics.length > 1) {
      throw new Error(`Composite observation ${observation.id} must use the catalogue's composite metric.`);
    }

    return {
      observation,
      sourceBenchmarkId: observation.benchmarkId,
      benchmark,
    };
  });

  return { snapshot, resolvedObservations };
}

const parsedSnapshot = parsePublishedBenchmarkSnapshot(rawObservations);
export const publishedBenchmarkSnapshot = parsedSnapshot.snapshot;
export const resolvedPublishedObservations = parsedSnapshot.resolvedObservations;

function resolveMetric(
  observation: PublishedBenchmarkObservation,
  benchmark: BenchmarkDefinition,
) {
  if (observation.metricId) {
    return benchmark.metrics.find((metric) => metric.id === observation.metricId) ?? null;
  }
  return benchmark.metrics.length === 1 ? benchmark.metrics[0] : null;
}

function classifyEvidence(
  benchmark: BenchmarkDefinition,
  evaluationTarget: "model" | "agent_system" | "model_and_harness",
  hasResolvedMetric: boolean,
  hasScenario: boolean,
): CapabilityEvidenceClassification {
  if (benchmark.status === "historical_only") return "historical_only";
  if (benchmark.status === "supplementary" || benchmark.catalogRole === "supplementary") {
    return "supplementary";
  }
  if (evaluationTarget === "agent_system") return "agent_system";
  if (
    evaluationTarget === "model_and_harness"
    || benchmark.kind === "composite_index"
    || (benchmark.kind === "benchmark_suite" && (!hasScenario || !hasResolvedMetric))
    || (benchmark.kind === "evaluation_protocol" && (!hasScenario || !hasResolvedMetric))
    || !hasResolvedMetric
  ) {
    return "contextual_composite";
  }
  return "dimension_specific";
}

function toCapabilityEvidence(
  resolved: ResolvedPublishedObservation,
): CapabilityEvidence {
  const { observation, benchmark, sourceBenchmarkId } = resolved;
  const metric = resolveMetric(observation, benchmark);
  const evaluationTarget = observation.evaluationTarget ?? benchmark.evaluationTarget;
  const classification = classifyEvidence(
    benchmark,
    evaluationTarget,
    metric !== null,
    Boolean(observation.scenarioId),
  );
  const notes = [
    ...(observation.notes ? [observation.notes] : []),
    ...benchmark.limitations,
  ];

  if (observation.benchmarkVersion !== benchmark.version) {
    notes.push(
      `Publisher-reported version (${observation.benchmarkVersion}) differs from the catalogue label (${benchmark.version}); preserve both labels and verify comparability before ranking.`,
    );
  }
  if (classification === "contextual_composite") {
    notes.push(
      "This result is contextual evidence only; it is not distributed across individual capability dimensions.",
    );
  }
  if (classification === "agent_system") {
    notes.push(
      "This result measures a model-plus-agent system, not the underlying model in isolation.",
    );
  }

  return {
    observationId: observation.id,
    modelId: observation.modelId,
    modelNameAsReported: observation.modelNameAsReported,
    publisher: observation.publisher,
    sourceBenchmarkId,
    benchmarkId: benchmark.id,
    benchmarkName: benchmark.name,
    benchmarkVersionAsReported: observation.benchmarkVersion,
    benchmarkCatalogVersion: benchmark.version,
    metricId: metric?.id ?? null,
    metricLabel: metric?.label ?? null,
    metricDirection: metric?.direction ?? null,
    score: observation.score,
    scoreUnit: observation.scoreUnit,
    configurationAsReported: observation.configurationAsReported,
    publishedAt: observation.publishedAt,
    sourceUrl: observation.sourceUrl,
    evaluationTarget,
    classification,
    agentHarness: observation.agentHarness ?? null,
    notes: [...new Set(notes)],
  };
}

export function getPublishedEvidenceForModel(
  modelId: string,
  dataset: ParsedPublishedBenchmarkSnapshot = parsedSnapshot,
): CapabilityEvidence[] {
  return dataset.resolvedObservations
    .filter(({ observation }) => observation.modelId === modelId)
    .map(toCapabilityEvidence);
}

/**
 * Builds an evidence profile without inventing or averaging a universal score.
 * Composite index values remain contextual and never populate dimension scores.
 */
export function getCapabilityProfile(
  modelId: string,
  dataset: ParsedPublishedBenchmarkSnapshot = parsedSnapshot,
): CapabilityProfile {
  if (!modelId.trim()) {
    throw new RangeError("modelId must be a non-empty string.");
  }

  const model = getModelById(modelId);
  const evidence = getPublishedEvidenceForModel(modelId, dataset);
  const directEvidence = evidence.filter((item) => item.classification === "dimension_specific");
  const contextualEvidence = evidence.filter((item) => item.classification === "contextual_composite");
  const agentSystemEvidence = evidence.filter((item) => item.classification === "agent_system");
  const supplementaryEvidence = evidence.filter((item) => item.classification === "supplementary");
  const historicalEvidence = evidence.filter((item) => item.classification === "historical_only");

  const dimensions = benchmarkCatalog.capabilityDimensions.map((dimension) => {
    const dimensionEvidence = directEvidence.filter((item) => {
      const benchmark = getBenchmarkById(item.benchmarkId);
      return benchmark?.capabilityDimensions.includes(dimension.id) ?? false;
    });

    return {
      dimension: dimension.id,
      label: dimension.label,
      status: dimensionEvidence.length > 0
        ? "published_evidence_available" as const
        : "not_measured" as const,
      evidence: dimensionEvidence,
      explanation: dimensionEvidence.length > 0
        ? "Published benchmark evidence is available. Review the task, metric, version, model snapshot and configuration before comparing it."
        : "No dimension-specific published observation is currently linked to this exact model ID. This does not mean the model lacks this capability.",
    };
  });

  const reportedName = evidence[0]?.modelNameAsReported ?? null;
  const profile = {
    modelId,
    modelName: model?.displayName ?? reportedName,
    providerId: model?.providerId ?? null,
    providerName: model?.providerName ?? null,
    researchSnapshot: dataset.snapshot.researchSnapshot,
    dimensions,
    contextualEvidence,
    agentSystemEvidence,
    supplementaryEvidence,
    historicalEvidence,
    configurationEffects: {
      status: "not_measured" as const,
      explanation:
        "Published benchmark observations do not establish the causal effect of changing inference settings. Matched Knobs experiments are required before reporting a configuration-related capability change.",
    },
  };

  return CapabilityProfileSchema.parse(profile);
}

export function getCapabilityEvidenceByDimension(
  modelId: string,
  dimensionId: string,
  dataset: ParsedPublishedBenchmarkSnapshot = parsedSnapshot,
): CapabilityEvidence[] {
  const profile = getCapabilityProfile(modelId, dataset);
  return profile.dimensions.find((dimension) => dimension.dimension === dimensionId)?.evidence ?? [];
}
