import { describe, expect, it } from "vitest";
import rawCatalog from "../../src/data/benchmarks/benchmark-catalog.json";
import rawSources from "../../src/data/sources/benchmark-sources.json";
import {
  benchmarkCatalog,
  getBenchmarkById,
  getBenchmarkSources,
  getBenchmarksByCapability,
  getCoreBenchmarks,
  getCurrentBenchmarks,
  parseBenchmarkCatalog,
} from "../../src/engines/benchmark-catalog";

describe("benchmark catalogue", () => {
  it("parses the catalogue and all referenced evidence sources", () => {
    const parsed = parseBenchmarkCatalog(rawCatalog, rawSources);
    expect(parsed.catalog.schemaVersion).toBe(1);
    expect(parsed.catalog.snapshotDate).toBe("2026-12-01");
    expect(parsed.catalog.benchmarks.length).toBeGreaterThanOrEqual(10);
    expect(parsed.sources.length).toBeGreaterThanOrEqual(10);
  });

  it("keeps benchmark kinds distinct", () => {
    expect(getBenchmarkById("artificial-analysis-intelligence-index-v5-0-2")?.kind).toBe("composite_index");
    expect(getBenchmarkById("helm-capabilities-v1-10")?.kind).toBe("benchmark_suite");
    expect(getBenchmarkById("ruler-long-context")?.kind).toBe("evaluation_protocol");
    expect(getBenchmarkById("metr-time-horizon-1-1")?.kind).toBe("capability_measure");
  });

  it("maps capability dimensions to appropriate benchmark entries", () => {
    const science = getBenchmarksByCapability("scientific_reasoning");
    expect(science.map((item) => item.id)).toContain("gpqa-diamond");
    expect(science.map((item) => item.id)).toContain("mmlu-pro");

    const context = getBenchmarksByCapability("long_context");
    expect(context.map((item) => item.id)).toContain("ruler-long-context");
  });

  it("distinguishes model evaluations from agent-system evaluations", () => {
    expect(getBenchmarkById("gpqa-diamond")?.evaluationTarget).toBe("model");
    expect(getBenchmarkById("terminal-bench-4-1")?.evaluationTarget).toBe("agent_system");
    expect(getBenchmarkById("osworld-2-0")?.evaluationTarget).toBe("agent_system");
  });

  it("marks SWE-bench Verified as historical-only", () => {
    const historical = getBenchmarkById("swe-bench-verified-historical");
    expect(historical?.status).toBe("historical_only");
    expect(historical?.catalogRole).toBe("historical_context_only");
    expect(getCoreBenchmarks().map((item) => item.id)).not.toContain("swe-bench-verified-historical");
  });

  it("keeps FrontierMath corrected-release constraints visible", () => {
    const frontierMath = getBenchmarkById("frontiermath-2026-06-12");
    expect(frontierMath?.version).toContain("2026-06-12");
    expect(frontierMath?.comparabilityRules).toEqual(
      expect.arrayContaining([expect.stringContaining("pre-correction")]),
    );
  });

  it("resolves every benchmark's source references", () => {
    for (const benchmark of benchmarkCatalog.benchmarks) {
      expect(getBenchmarkSources(benchmark).length).toBe(benchmark.sourceIds.length);
    }
  });

  it("does not label a composite index as a universal intelligence measure", () => {
    const index = getBenchmarkById("artificial-analysis-intelligence-index-v5-0-2");
    expect(index?.metrics[0].unit).toBe("publisher_index_points");
    expect(index?.limitations).toEqual(
      expect.arrayContaining([expect.stringContaining("not an IQ score")]),
    );
  });

  it("rejects a benchmark with a missing evidence source", () => {
    const broken = structuredClone(rawCatalog) as {
      benchmarks: Array<{ sourceIds: string[] }>;
    };
    broken.benchmarks[0].sourceIds.push("missing-benchmark-source");
    expect(() => parseBenchmarkCatalog(broken, rawSources)).toThrow(
      "references missing source: missing-benchmark-source",
    );
  });

  it("rejects duplicate benchmark identifiers", () => {
    const broken = structuredClone(rawCatalog) as {
      benchmarks: Array<Record<string, unknown>>;
    };
    broken.benchmarks.push({ ...broken.benchmarks[0] });
    expect(() => parseBenchmarkCatalog(broken, rawSources)).toThrow("Duplicate benchmark id");
  });

  it("excludes historical-only and supplementary records from the current core list", () => {
    expect(getCurrentBenchmarks().some((item) => item.status === "historical_only")).toBe(false);
    expect(getCoreBenchmarks().some((item) => item.status === "supplementary")).toBe(false);
  });
});
