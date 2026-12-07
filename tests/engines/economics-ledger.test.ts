import { describe, expect, it } from "vitest";
import {
  buildEconomicsLedger,
  calculateCacheBreakEven,
  calculateOutputCeilingEstimate,
} from "../../src/engines/economics-ledger";
import { calculateRequestCost } from "../../src/engines/pricing-engine";

describe("Phase 4.1 economics ledger", () => {
  it("splits visible and reasoning output for display without changing the total", () => {
    const breakdown = calculateRequestCost({
      modelId: "gpt-6.2-astra",
      inputTokens: 100_000,
      outputTokens: 8_000,
      reasoningTokens: 2_000,
    });

    const ledger = buildEconomicsLedger(breakdown);
    const visible = ledger.find((item) => item.id === "visible_output");
    const reasoning = ledger.find((item) => item.id === "reasoning_output");

    expect(visible?.quantity).toBe(6_000);
    expect(reasoning?.quantity).toBe(2_000);
    expect((visible?.costUsd ?? 0) + (reasoning?.costUsd ?? 0)).toBeCloseTo(0.32, 12);
    expect(ledger.reduce((sum, item) => sum + item.costUsd, 0)).toBeCloseTo(breakdown.totalCostUsd, 12);
    expect(reasoning?.notes.join(" ")).toContain("included in billed output");
  });

  it("keeps output combined when a reasoning-token split is unavailable", () => {
    const breakdown = calculateRequestCost({
      modelId: "gpt-6.2-astra",
      outputTokens: 1_000,
    });
    const ledger = buildEconomicsLedger(breakdown);
    const output = ledger.find((item) => item.id === "output");

    expect(output?.label).toContain("reasoning split not supplied");
    expect(ledger.some((item) => item.id === "reasoning_output")).toBe(false);
  });

  it("attaches price-book sources and separates quantity evidence from rate evidence", () => {
    const breakdown = calculateRequestCost({
      modelId: "gpt-6.2-sol",
      inputTokens: 10_000,
      toolUsage: [{ chargeId: "web_search", units: 2 }],
    });
    const ledger = buildEconomicsLedger(breakdown, "assumption");
    const token = ledger.find((item) => item.id === "uncached_input");
    const tool = ledger.find((item) => item.id === "web_search");

    expect(token?.quantityEvidence).toBe("assumption");
    expect(token?.rateEvidence).toBe("price_book");
    expect(token?.sourceIds).toContain("openai-pricing-2026-12-02");
    expect(tool?.sourceIds).toContain("openai-pricing-2026-12-02");
  });
});

describe("output ceiling estimate", () => {
  it("calculates input plus maximum output cost at the configured ceiling", () => {
    const result = calculateOutputCeilingEstimate({
      modelId: "gpt-6.2-astra",
      inputTokens: 1_200,
      outputCeilingTokens: 8_000,
    });

    expect(result.inputAndCacheCostUsd).toBeCloseTo(0.0096, 12);
    expect(result.maximumOutputCostUsd).toBeCloseTo(0.32, 12);
    expect(result.maximumCostAtCeilingUsd).toBeCloseTo(0.3296, 12);
    expect(result.notes.join(" ")).toContain("not a prediction");
  });

  it("includes separately priced tool fees in the ceiling scenario", () => {
    const result = calculateOutputCeilingEstimate({
      modelId: "gpt-6.2-sol",
      inputTokens: 1_000,
      outputCeilingTokens: 2_000,
      toolUsage: [{ chargeId: "web_search", units: 3 }],
    });

    expect(result.toolCostUsd).toBeCloseTo(0.03, 12);
    expect(result.maximumCostAtCeilingUsd).toBeCloseTo(0.052, 12);
  });

  it("rejects a non-positive or unsafe output ceiling", () => {
    expect(() => calculateOutputCeilingEstimate({
      modelId: "gpt-6.2-astra",
      outputCeilingTokens: 0,
    })).toThrow("outputCeilingTokens must be a positive safe integer");
  });
});

describe("cache break-even estimate", () => {
  it("calculates the number of cache reads needed to recover the write premium", () => {
    const result = calculateCacheBreakEven("claude-opus-5-5", "1h");

    expect(result.status).toBe("break_even_after_reads");
    expect(result.additionalWriteCostPerMillionTokens).toBeCloseTo(4, 12);
    expect(result.savingPerReadPerMillionTokens).toBeCloseTo(3.8, 12);
    expect(result.reuseReadsToBreakEven).toBe(2);
  });

  it("rounds up to the first whole reuse read when that recovers the write premium", () => {
    const result = calculateCacheBreakEven("gpt-6.2-astra", "30m");

    expect(result.status).toBe("break_even_after_reads");
    expect(result.reuseReadsToBreakEven).toBe(1);
  });

  it("returns an explicit unsupported result when a cache window is not priced", () => {
    const result = calculateCacheBreakEven("gemini-4-carbon", "5m");

    expect(result.status).toBe("unsupported");
    expect(result.reuseReadsToBreakEven).toBeNull();
  });
});
