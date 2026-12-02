import { describe, expect, it } from "vitest";
import protocolData from "../../src/data/experiments/controlled-config-protocol.json";
import taskSetData from "../../src/data/experiments/pilot-task-set-template.json";
import {
  experimentProtocolSchema,
  experimentRunSchema,
  taskSetManifestSchema,
} from "../../src/types/experiment";
import {
  calculateCostPerSuccessfulTask,
  calculateLatencySummary,
  calculatePairedBootstrapInterval,
  calculatePairedSuccessDelta,
  calculatePassAtK,
  calculateWilsonInterval,
} from "../../src/engines/experiment-metrics";

describe("experimental protocol schemas", () => {
  it("validates the controlled single-factor protocol", () => {
    const result = experimentProtocolSchema.parse(protocolData);
    expect(result.design).toBe("paired_single_factor");
    expect(result.statistics.clusterUnit).toBe("task_id");
    expect(result.scoring.llmJudgeMayBeSolePrimaryScorer).toBe(false);
  });

  it("validates the empty original-task manifest template", () => {
    const result = taskSetManifestSchema.parse(taskSetData);
    expect(result.status).toBe("template");
    expect(result.authoredTaskCount).toBe(0);
    expect(result.taskRecords).toHaveLength(0);
  });

  it("validates a complete experiment run record", () => {
    const run = {
      id: "run-001",
      experimentId: "reasoning-effort-pilot",
      protocolVersion: "0.1.0",
      taskSetId: "knobs-original-pilot",
      taskSetVersion: "0.1.0",
      taskId: "math-001",
      stratumId: "mathematics",
      conditionId: "control-medium",
      executionOrder: 1,
      attemptIndex: 1,
      provider: "example-provider",
      requestedModelId: "example-model-latest",
      resolvedModelId: "example-model-2026-12-01",
      apiSurface: "responses-api",
      startedAt: "2026-12-02T10:00:00Z",
      requestFingerprint: "sha256:request-fingerprint",
      promptTemplateHash: "sha256:prompt-template",
      outcome: {
        status: "completed",
        success: true,
        score: 1,
        scorerId: "math-exact-match",
        scorerVersion: "1.0.0",
        humanAdjudicated: false,
      },
      usage: {
        inputTokens: 1200,
        outputTokens: 320,
        reasoningTokens: 800,
      },
      latency: {
        timeToFirstTokenMs: 420,
        totalMs: 2600,
      },
      cost: {
        currency: "USD",
        estimatedUsd: 0.012,
        pricingSnapshotId: "pricing-2026-12-01",
      },
    };

    expect(experimentRunSchema.parse(run).outcome.success).toBe(true);
  });

  it("rejects a run without the resolved model identifier", () => {
    const invalidRun = {
      id: "run-incomplete",
      experimentId: "exp-1",
      protocolVersion: "0.1.0",
      taskSetId: "tasks",
      taskSetVersion: "1",
      taskId: "task-1",
      stratumId: "reasoning",
      conditionId: "control",
      executionOrder: 1,
      attemptIndex: 1,
      provider: "provider",
      requestedModelId: "model-alias",
      apiSurface: "api",
      startedAt: "2026-12-02T10:00:00Z",
      requestFingerprint: "sha256:req",
      promptTemplateHash: "sha256:prompt",
      outcome: {
        status: "completed",
        success: true,
        score: 1,
        scorerId: "scorer",
        scorerVersion: "1",
        humanAdjudicated: false,
      },
      usage: {},
      latency: {},
      cost: { currency: "USD" },
    };

    expect(() => experimentRunSchema.parse(invalidRun)).toThrow();
  });
});

describe("experiment metrics", () => {
  it("calculates a Wilson interval for a success proportion", () => {
    const interval = calculateWilsonInterval(50, 100);
    expect(interval.estimate).toBe(0.5);
    expect(interval.lower).toBeCloseTo(0.4038, 3);
    expect(interval.upper).toBeCloseTo(0.5962, 3);
    expect(interval.method).toBe("wilson_score");
  });

  it("keeps Wilson interval boundaries inside zero and one", () => {
    const none = calculateWilsonInterval(0, 12);
    const all = calculateWilsonInterval(12, 12);
    expect(none.lower).toBe(0);
    expect(none.upper).toBeGreaterThan(0);
    expect(all.upper).toBe(1);
    expect(all.lower).toBeLessThan(1);
  });

  it("rejects invalid Wilson interval inputs", () => {
    expect(() => calculateWilsonInterval(4, 3)).toThrow();
    expect(() => calculateWilsonInterval(1, 0)).toThrow();
    expect(() => calculateWilsonInterval(1, 5, 0.8)).toThrow();
  });

  it("calculates the unbiased pass@k estimate", () => {
    expect(calculatePassAtK(10, 2, 1)).toBeCloseTo(0.2, 10);
    expect(calculatePassAtK(10, 2, 2)).toBeCloseTo(0.3777777778, 8);
    expect(calculatePassAtK(10, 0, 3)).toBe(0);
    expect(calculatePassAtK(10, 10, 3)).toBe(1);
  });

  it("returns not estimable when no tasks succeeded", () => {
    expect(calculateCostPerSuccessfulTask(2.5, 0)).toBeNull();
    expect(calculateCostPerSuccessfulTask(2.5, 5)).toBe(0.5);
  });

  it("summarizes latency without mutating the input", () => {
    const observations = [500, 100, 400, 200, 300];
    const summary = calculateLatencySummary(observations);
    expect(summary.count).toBe(5);
    expect(summary.p50).toBe(300);
    expect(summary.p95).toBe(480);
    expect(observations).toEqual([500, 100, 400, 200, 300]);
  });

  it("calculates the paired success-rate difference as B minus A", () => {
    const delta = calculatePairedSuccessDelta(
      [true, false, false, true],
      [true, true, false, true],
    );
    expect(delta).toBe(0.25);
  });

  it("produces a reproducible paired bootstrap interval by task", () => {
    const a = Array.from({ length: 30 }, (_, index) => index < 12);
    const b = Array.from({ length: 30 }, (_, index) => index < 18);
    const options = { resamples: 2000, seed: 42 };
    const first = calculatePairedBootstrapInterval(a, b, options);
    const second = calculatePairedBootstrapInterval(a, b, options);

    expect(first).toEqual(second);
    expect(first.estimate).toBeCloseTo(0.2, 10);
    expect(first.lower).toBeLessThanOrEqual(first.estimate);
    expect(first.upper).toBeGreaterThanOrEqual(first.estimate);
    expect(first.method).toBe("paired_bootstrap_by_task");
  });

  it("rejects unpaired arrays and too few bootstrap resamples", () => {
    expect(() => calculatePairedSuccessDelta([true], [true, false])).toThrow();
    expect(() => calculatePairedBootstrapInterval(
      [true, false],
      [false, true],
      { resamples: 999 },
    )).toThrow();
  });
});
