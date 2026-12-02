import { describe, expect, it } from "vitest";
import {
  getCapabilityEvidenceByDimension,
  getCapabilityProfile,
  parsePublishedBenchmarkSnapshot,
} from "../../src/engines/capability-engine";
import { benchmarkCatalog } from "../../src/engines/benchmark-catalog";
import rawObservations from "../../src/data/phase-1/published-benchmark-observations.json";

function snapshotWithObservation(
  observation: Record<string, unknown>,
) {
  return {
    researchSnapshot: "2026-12-02",
    observations: [observation],
    displayRules: [],
  };
}

const gpqaObservation = {
  id: "test-gpqa-gemini-argon",
  publisher: "Knobs test fixture",
  benchmarkId: "gpqa-diamond",
  benchmarkVersion: "Diamond subset (198 questions)",
  modelNameAsReported: "Gemini 4 Argon",
  modelId: "gemini-4-argon",
  configurationAsReported: "controlled test configuration",
  score: 78.5,
  scoreUnit: "percent_correct",
  category: "scientific_reasoning",
  publishedAt: "2026-12-02",
  sourceUrl: "https://example.com/gpqa-result",
  evidenceLabel: "published_benchmark",
  metricId: "accuracy",
  evaluationTarget: "model",
};

describe("capability evidence engine", () => {
  it("parses all current published observations and resolves the explicit index alias", () => {
    const parsed = parsePublishedBenchmarkSnapshot(rawObservations);
    expect(parsed.resolvedObservations).toHaveLength(4);
    expect(parsed.resolvedObservations[0].sourceBenchmarkId)
      .toBe("artificial-analysis-intelligence-index-v5");
    expect(parsed.resolvedObservations[0].benchmark.id)
      .toBe("artificial-analysis-intelligence-index-v5-0-2");
  });

  it("keeps composite index results in contextual evidence instead of distributing them to dimensions", () => {
    const profile = getCapabilityProfile("claude-opus-5-5");
    expect(profile.contextualEvidence).toHaveLength(1);
    expect(profile.contextualEvidence[0].classification).toBe("contextual_composite");
    expect(profile.dimensions.every((dimension) => dimension.status === "not_measured")).toBe(true);
    expect(profile.dimensions.every((dimension) => dimension.evidence.length === 0)).toBe(true);
  });

  it("does not transfer a previous model generation's score to a similarly named current model", () => {
    const olderProfile = getCapabilityProfile("gpt-6-astra");
    const currentProfile = getCapabilityProfile("gpt-6.2-astra");

    expect(olderProfile.contextualEvidence[0].modelNameAsReported).toBe("GPT-6 Astra");
    expect(currentProfile.contextualEvidence).toHaveLength(0);
    expect(currentProfile.modelName).toBe("GPT-6.2 Astra");
  });

  it("returns not measured for a registered model without exact-ID observations", () => {
    const profile = getCapabilityProfile("gpt-6.2-sol");
    expect(profile.dimensions).toHaveLength(benchmarkCatalog.capabilityDimensions.length);
    expect(profile.dimensions.every((dimension) => dimension.status === "not_measured")).toBe(true);
  });

  it("places an individual model benchmark observation in its declared dimensions", () => {
    const parsed = parsePublishedBenchmarkSnapshot(snapshotWithObservation(gpqaObservation));
    expect(parsed.resolvedObservations).toHaveLength(1);

    const profile = getCapabilityProfile("gemini-4-argon", parsed);
    const scientific = profile.dimensions.find(
      (dimension) => dimension.dimension === "scientific_reasoning",
    );
    const knowledge = profile.dimensions.find(
      (dimension) => dimension.dimension === "general_knowledge",
    );
    expect(scientific?.status).toBe("published_evidence_available");
    expect(scientific?.evidence[0].score).toBe(78.5);
    expect(knowledge?.status).toBe("published_evidence_available");
  });

  it("keeps agent-system results separate from base-model dimension evidence", () => {
    const agentObservation = {
      ...gpqaObservation,
      id: "test-terminal-agent",
      benchmarkId: "terminal-bench-4-1",
      benchmarkVersion: "4.1",
      metricId: "resolution_rate",
      evaluationTarget: "agent_system",
      agentHarness: "test-harness-1.0",
    };
    const parsed = parsePublishedBenchmarkSnapshot(snapshotWithObservation(agentObservation));
    const profile = getCapabilityProfile("gemini-4-argon", parsed);
    expect(profile.agentSystemEvidence).toHaveLength(1);
    expect(profile.agentSystemEvidence[0].agentHarness).toBe("test-harness-1.0");
    expect(profile.dimensions.every((dimension) => dimension.evidence.length === 0)).toBe(true);
  });

  it("exposes configuration effects as not measured until matched experiments exist", () => {
    const profile = getCapabilityProfile("gemini-4-argon");
    expect(profile.configurationEffects.status).toBe("not_measured");
    expect(profile.configurationEffects.explanation).toContain("Matched Knobs experiments");
  });

  it("rejects observations that reference an unknown benchmark", () => {
    expect(() => parsePublishedBenchmarkSnapshot(snapshotWithObservation({
      ...gpqaObservation,
      benchmarkId: "made-up-benchmark",
    }))).toThrow(/unknown benchmark/);
  });

  it("rejects observations that reference an unknown metric", () => {
    expect(() => parsePublishedBenchmarkSnapshot(snapshotWithObservation({
      ...gpqaObservation,
      metricId: "made-up-metric",
    }))).toThrow(/unknown metric/);
  });

  it("rejects duplicate observation identifiers", () => {
    const data = {
      researchSnapshot: "2026-12-02",
      observations: [gpqaObservation, { ...gpqaObservation }],
      displayRules: [],
    };
    expect(() => parsePublishedBenchmarkSnapshot(data)).toThrow(/Duplicate published benchmark observation id/);
  });

  it("returns dimension-specific evidence only for exact linked observations", () => {
    const parsed = parsePublishedBenchmarkSnapshot(snapshotWithObservation(gpqaObservation));
    expect(getCapabilityEvidenceByDimension(
      "gemini-4-argon",
      "scientific_reasoning",
      parsed,
    )).toHaveLength(1);
    expect(getCapabilityEvidenceByDimension(
      "gemini-4-argon",
      "general_knowledge",
      parsed,
    )).toHaveLength(1);
  });
});
