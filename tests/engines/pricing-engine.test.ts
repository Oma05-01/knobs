import { describe, expect, it } from "vitest";
import rawPricing from "../../src/data/pricing/pricing-snapshot-2026-12-02.json";
import rawSources from "../../src/data/sources/pricing-sources.json";
import rawModels from "../../src/data/models/model-registry.json";
import rawModelSources from "../../src/data/sources/model-sources.json";
import {
  calculateMonthlyProjection,
  calculateRequestCost,
  getPricingForModel,
  parsePricingCatalog,
} from "../../src/engines/pricing-engine";
import { parseModelRegistry } from "../../src/engines/model-registry";

const registeredModels = parseModelRegistry(rawModels, rawModelSources).registry.providers.flatMap((provider) =>
  provider.models.map((model) => ({
    ...model,
    providerId: provider.id,
    providerName: provider.displayName,
    recommendedApiSurface: provider.recommendedApiSurface,
  })),
);
const catalog = parsePricingCatalog(rawPricing, rawSources, registeredModels);

describe("pricing catalogue", () => {
  it("parses a complete versioned pricing snapshot for every registered model", () => {
    expect(catalog.snapshot.snapshotDate).toBe("2026-12-02");
    expect(catalog.snapshot.prices).toHaveLength(6);
    expect(catalog.sources).toHaveLength(3);
  });

  it("resolves pricing by the exact registered model id and pricing key", () => {
    expect(getPricingForModel("gpt-6.2-astra")?.pricingKey).toBe("openai:gpt-6.2-astra:standard");
    expect(getPricingForModel("unknown-model")).toBeUndefined();
  });

  it("rejects pricing for a model absent from the model registry", () => {
    const broken = structuredClone(rawPricing) as { prices: Array<Record<string, unknown>> };
    broken.prices[0].modelId = "not-registered";
    expect(() => parsePricingCatalog(broken, rawSources, registeredModels))
      .toThrow("Pricing references unregistered model");
  });

  it("rejects a provider or pricing-key mismatch", () => {
    const broken = structuredClone(rawPricing) as { prices: Array<Record<string, unknown>> };
    broken.prices[0].providerId = "anthropic";
    expect(() => parsePricingCatalog(broken, rawSources, registeredModels))
      .toThrow("Provider mismatch");
  });

  it("rejects missing pricing sources", () => {
    const broken = structuredClone(rawPricing) as { prices: Array<{ sourceIds: string[] }> };
    broken.prices[0].sourceIds.push("missing-pricing-source");
    expect(() => parsePricingCatalog(broken, rawSources, registeredModels))
      .toThrow("references missing source: missing-pricing-source");
  });
});

describe("request cost calculation", () => {
  it("itemizes uncached input, cached input, cache writes and output", () => {
    const result = calculateRequestCost({
      modelId: "gpt-6.2-astra",
      inputTokens: 100_000,
      cachedInputTokens: 20_000,
      cacheWriteTokens: 10_000,
      cacheWriteWindow: "30m",
      outputTokens: 8_000,
      reasoningTokens: 2_000,
    });

    expect(result.tokenCostUsd).toBeCloseTo(1.228, 10);
    expect(result.totalCostUsd).toBeCloseTo(1.228, 10);
    expect(result.lineItems.map((item) => item.id)).toEqual([
      "uncached_input", "cached_input", "cache_write_30m", "output",
    ]);
    expect(result.reasoningTokensReported).toBe(2_000);
  });

  it("applies OpenAI long-context multipliers to the full request above 272K input tokens", () => {
    const result = calculateRequestCost({
      modelId: "gpt-6.2-astra",
      inputTokens: 300_000,
      outputTokens: 1_000,
    });
    expect(result.contextBandApplied).toBe(true);
    expect(result.tokenCostUsd).toBeCloseTo(4.86, 10);
    expect(result.lineItems[0].multiplier).toBe(2);
    expect(result.lineItems[1].multiplier).toBe(1.5);
  });

  it("does not apply the long-context tier at exactly the threshold", () => {
    const result = calculateRequestCost({
      modelId: "gpt-6.2-sol",
      inputTokens: 272_000,
    });
    expect(result.contextBandApplied).toBe(false);
    expect(result.tokenCostUsd).toBeCloseTo(0.544, 10);
  });

  it("uses Anthropic cache read and duration-specific cache write rates", () => {
    const result = calculateRequestCost({
      modelId: "claude-opus-5-5",
      inputTokens: 10_000,
      cachedInputTokens: 20_000,
      cacheWriteTokens: 5_000,
      cacheWriteWindow: "1h",
      outputTokens: 2_000,
    });
    expect(result.tokenCostUsd).toBeCloseTo(0.04 + 0.004 + 0.04 + 0.04, 10);
  });

  it("does not double-count reasoning tokens already included in output usage", () => {
    const result = calculateRequestCost({
      modelId: "gemini-4-carbon",
      inputTokens: 100_000,
      outputTokens: 10_000,
      reasoningTokens: 3_000,
    });
    expect(result.tokenCostUsd).toBeCloseTo(0.6, 10);
    expect(result.reasoningTokensReported).toBe(3_000);
  });

  it("rejects an unpriced cache-write window", () => {
    expect(() => calculateRequestCost({
      modelId: "gemini-4-carbon",
      cacheWriteTokens: 100,
      cacheWriteWindow: "5m",
    })).toThrow("Cache-write window '5m' is not priced");
  });

  it("calculates OpenAI web-search and file-search tool call fees separately", () => {
    const result = calculateRequestCost({
      modelId: "gpt-6.2-sol",
      inputTokens: 1_000,
      outputTokens: 500,
      toolUsage: [
        { chargeId: "web_search", units: 3 },
        { chargeId: "file_search_call", units: 4 },
      ],
    });
    expect(result.toolCostUsd).toBeCloseTo(0.04, 10);
    expect(result.excludedComponents.map((item) => item.id)).toContain("file_search_storage");
  });

  it("calculates Anthropic web-search fees in addition to search-content tokens", () => {
    const result = calculateRequestCost({
      modelId: "claude-sonnet-5-5",
      inputTokens: 20_000,
      outputTokens: 1_000,
      toolUsage: [{ chargeId: "web_search", units: 2 }],
    });
    expect(result.toolCostUsd).toBeCloseTo(0.02, 10);
    expect(result.tokenCostUsd).toBeCloseTo(0.05, 10);
  });

  it("applies Google monthly grounding allowances using prior period usage", () => {
    const result = calculateRequestCost({
      modelId: "gemini-4-argon",
      toolUsage: [{
        chargeId: "google_search_grounding",
        units: 5_200,
        periodUsageBefore: 4_800,
      }],
    });
    expect(result.toolCostUsd).toBeCloseTo(70, 10);
    expect(result.lineItems[0].notes.join(" ")).toContain("Applied 200 free");
  });

  it("rejects unknown or unpriced tool charges instead of silently ignoring them", () => {
    expect(() => calculateRequestCost({
      modelId: "gpt-6.2-astra",
      toolUsage: [{ chargeId: "unlisted_tool", units: 1 }],
    })).toThrow("is not priced");
  });
});

describe("monthly projection", () => {
  it("projects token and monthly tool costs while respecting shared free quotas", () => {
    const result = calculateMonthlyProjection({
      modelId: "gemini-4-carbon",
      requestsPerMonth: 1_000,
      usagePerRequest: {
        inputTokens: 1_000,
        outputTokens: 500,
      },
      toolUsagePerRequest: [{ chargeId: "google_search_grounding", units: 6 }],
    });
    expect(result.monthlyTokenCostUsd).toBeCloseTo(14, 10);
    expect(result.monthlyToolCostUsd).toBeCloseTo(14, 10);
    expect(result.projectedMonthlyCostUsd).toBeCloseTo(28, 10);
    expect(result.averageRequestCostUsd).toBeCloseTo(0.028, 10);
  });

  it("applies context-tier pricing per request, not to cumulative monthly tokens", () => {
    const result = calculateMonthlyProjection({
      modelId: "gpt-6.2-astra",
      requestsPerMonth: 2,
      usagePerRequest: {
        inputTokens: 200_000,
        outputTokens: 0,
      },
    });
    expect(result.monthlyTokenCostUsd).toBeCloseTo(3.2, 10);
    expect(result.projectedMonthlyCostUsd).toBeCloseTo(3.2, 10);
  });

  it("rejects non-positive monthly request counts", () => {
    expect(() => calculateMonthlyProjection({
      modelId: "gpt-6.2-sol",
      requestsPerMonth: 0,
      usagePerRequest: { inputTokens: 10 },
    })).toThrow("requestsPerMonth must be a positive integer");
  });

  it("rejects monthly projection when a priced tool has a daily quota", () => {
    const dailyQuotaPricing = structuredClone(rawPricing) as {
      prices: Array<{ modelId: string; usageCharges: Array<Record<string, unknown>> }>;
    };
    const googleCard = dailyQuotaPricing.prices.find((item) => item.modelId === "gemini-4-carbon");
    expect(googleCard).toBeDefined();
    googleCard!.usageCharges[0].quotaPeriod = "day";
    const dailyCatalog = parsePricingCatalog(dailyQuotaPricing, rawSources, registeredModels);

    expect(() => calculateMonthlyProjection({
      modelId: "gemini-4-carbon",
      requestsPerMonth: 100,
      usagePerRequest: { inputTokens: 100 },
      toolUsagePerRequest: [{ chargeId: "google_search_grounding", units: 2 }],
    }, dailyCatalog)).toThrow("requires a per-day usage distribution");
  });
});
