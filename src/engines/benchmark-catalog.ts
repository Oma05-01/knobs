import rawCatalog from "../data/benchmarks/benchmark-catalog.json";
import rawSources from "../data/sources/benchmark-sources.json";
import {
  BenchmarkCatalogSchema,
  BenchmarkSourceCatalogSchema,
  type BenchmarkCatalog,
  type BenchmarkDefinition,
  type BenchmarkSource,
  type CapabilityDimension,
} from "../types/benchmark";

export function parseBenchmarkCatalog(
  catalogInput: unknown,
  sourcesInput: unknown,
): { catalog: BenchmarkCatalog; sources: BenchmarkSource[] } {
  const catalog = BenchmarkCatalogSchema.parse(catalogInput);
  const sources = BenchmarkSourceCatalogSchema.parse(sourcesInput);

  const sourceIds = new Set<string>();
  for (const source of sources) {
    if (sourceIds.has(source.id)) {
      throw new Error(`Duplicate benchmark source id: ${source.id}`);
    }
    sourceIds.add(source.id);
  }

  const benchmarkIds = new Set<string>();
  for (const benchmark of catalog.benchmarks) {
    if (benchmarkIds.has(benchmark.id)) {
      throw new Error(`Duplicate benchmark id: ${benchmark.id}`);
    }
    benchmarkIds.add(benchmark.id);

    const metricIds = new Set<string>();
    for (const metric of benchmark.metrics) {
      if (metricIds.has(metric.id)) {
        throw new Error(`Duplicate metric id ${metric.id} in benchmark ${benchmark.id}`);
      }
      metricIds.add(metric.id);
    }

    for (const sourceId of benchmark.sourceIds) {
      if (!sourceIds.has(sourceId)) {
        throw new Error(`Benchmark ${benchmark.id} references missing source: ${sourceId}`);
      }
    }
  }

  const dimensionIds = new Set<string>();
  for (const dimension of catalog.capabilityDimensions) {
    if (dimensionIds.has(dimension.id)) {
      throw new Error(`Duplicate capability dimension id: ${dimension.id}`);
    }
    dimensionIds.add(dimension.id);
  }

  for (const benchmark of catalog.benchmarks) {
    for (const dimensionId of benchmark.capabilityDimensions) {
      if (!dimensionIds.has(dimensionId)) {
        throw new Error(`Benchmark ${benchmark.id} references missing capability dimension: ${dimensionId}`);
      }
    }
  }

  return { catalog, sources };
}

const parsed = parseBenchmarkCatalog(rawCatalog, rawSources);

export const benchmarkCatalog = parsed.catalog;
export const benchmarkSources = parsed.sources;

export function getBenchmarks(): BenchmarkDefinition[] {
  return benchmarkCatalog.benchmarks;
}

export function getBenchmarkById(benchmarkId: string): BenchmarkDefinition | undefined {
  return benchmarkCatalog.benchmarks.find((benchmark) => benchmark.id === benchmarkId);
}

export function getBenchmarksByCapability(
  dimension: CapabilityDimension,
): BenchmarkDefinition[] {
  return benchmarkCatalog.benchmarks.filter((benchmark) =>
    benchmark.capabilityDimensions.includes(dimension),
  );
}

export function getCoreBenchmarks(): BenchmarkDefinition[] {
  return benchmarkCatalog.benchmarks.filter((benchmark) =>
    ["core", "core_suite", "core_protocol"].includes(benchmark.catalogRole),
  );
}

export function getCurrentBenchmarks(): BenchmarkDefinition[] {
  return benchmarkCatalog.benchmarks.filter((benchmark) =>
    benchmark.status === "current" || benchmark.status === "current_with_caveats",
  );
}

export function getBenchmarkSourceById(sourceId: string): BenchmarkSource | undefined {
  return benchmarkSources.find((source) => source.id === sourceId);
}

export function getBenchmarkSources(benchmark: BenchmarkDefinition): BenchmarkSource[] {
  return benchmark.sourceIds.flatMap((sourceId) => {
    const source = getBenchmarkSourceById(sourceId);
    return source ? [source] : [];
  });
}
