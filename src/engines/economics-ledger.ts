import {
  calculateRequestCost,
  getPricingForModel,
  type ParsedPricingCatalog,
  type RequestCostBreakdown,
  type CostLineItem,
} from "./pricing-engine";
import type { RequestTokenUsage } from "../types/pricing";

export type UsageEvidence = "your_input" | "measured_telemetry" | "assumption";
export type PriceEvidence = "price_book";

export interface EconomicsLedgerEntry extends Omit<CostLineItem, "notes"> {
  quantityEvidence: UsageEvidence;
  rateEvidence: PriceEvidence;
  multiplierEvidence: PriceEvidence | null;
  sourceIds: string[];
  notes: string[];
}

export interface OutputCeilingEstimateInput
  extends Omit<RequestTokenUsage, "outputTokens" | "reasoningTokens"> {
  /** Validated per-request output cap. This is not an expected output quantity. */
  outputCeilingTokens: number;
}

export interface OutputCeilingEstimate {
  modelId: string;
  outputCeilingTokens: number;
  inputAndCacheCostUsd: number;
  maximumOutputCostUsd: number;
  toolCostUsd: number;
  maximumCostAtCeilingUsd: number;
  contextBandApplied: boolean;
  lineItems: EconomicsLedgerEntry[];
  notes: string[];
  snapshotDate: string;
}

export interface CacheBreakEvenEstimate {
  modelId: string;
  windowId: string;
  status: "break_even_after_reads" | "write_not_more_expensive" | "no_read_savings" | "unsupported";
  inputRatePerMillionTokens: number;
  cacheWriteRatePerMillionTokens: number | null;
  cachedReadRatePerMillionTokens: number | null;
  additionalWriteCostPerMillionTokens: number | null;
  savingPerReadPerMillionTokens: number | null;
  reuseReadsToBreakEven: number | null;
  sourceIds: string[];
  notes: string[];
}

function roundCurrency(value: number): number {
  return Math.round((value + Number.EPSILON) * 1e12) / 1e12;
}

function splitOutputForLedger(
  breakdown: RequestCostBreakdown,
  item: CostLineItem,
): CostLineItem[] {
  if (item.id !== "output" || breakdown.reasoningTokensReported === null) {
    if (item.id !== "output") return [item];
    return [{
      ...item,
      label: "Output (reasoning split not supplied)",
      notes: [
        ...item.notes,
        "Reasoning-token usage was not supplied separately, so output remains one combined billable bucket.",
      ],
    }];
  }

  const reasoningTokens = breakdown.reasoningTokensReported;
  const visibleOutputTokens = breakdown.outputTokens - reasoningTokens;
  const toLine = (id: string, label: string, quantity: number): CostLineItem => ({
    ...item,
    notes: id === "reasoning_output"
    ? [
        ...item.notes,
        "Reasoning tokens are included in billed output and are not added again.",
      ]
    : item.notes,
    id,
    label,
    quantity,
    costUsd: roundCurrency(
      (quantity / 1_000_000) * item.rate * item.multiplier,
    ),
  });

  const split: CostLineItem[] = [];
  if (visibleOutputTokens > 0) {
    split.push(toLine("visible_output", "Visible output", visibleOutputTokens));
  }
  if (reasoningTokens > 0) {
    split.push(toLine("reasoning_output", "Reasoning output (included in billed output)", reasoningTokens));
  }
  return split;
}

/**
 * Attach provenance to existing cost lines. Rates and billing multipliers come
 * from the pricing snapshot; quantities are estimates or telemetry supplied by
 * the caller. Reasoning is split for display only and is never billed twice.
 */
export function buildEconomicsLedger(
  breakdown: RequestCostBreakdown,
  quantityEvidence: UsageEvidence = "your_input",
  catalog?: ParsedPricingCatalog,
): EconomicsLedgerEntry[] {
  const pricing = getPricingForModel(breakdown.modelId, catalog);
  if (!pricing) {
    throw new RangeError(`No pricing snapshot exists for model '${breakdown.modelId}'.`);
  }

  return breakdown.lineItems.flatMap((sourceLine) => {
    const expanded = splitOutputForLedger(breakdown, sourceLine);
    return expanded.map((item) => {
      const toolCharge = item.category === "tool"
        ? pricing.usageCharges.find((charge) => charge.id === item.id)
        : undefined;
      const sourceIds = toolCharge ? [toolCharge.sourceId] : [...pricing.sourceIds];

      return {
        ...item,
        quantityEvidence,
        rateEvidence: "price_book" as const,
        multiplierEvidence: item.multiplier !== 1 ? "price_book" as const : null,
        sourceIds,
        notes: [...item.notes],
      };
    });
  });
}

/**
 * Calculate the request cost if the supplied output ceiling were fully used.
 * Input/cache/tool quantities are held at the values supplied by the caller.
 * The output ceiling should already have passed model compatibility checks.
 */
export function calculateOutputCeilingEstimate(
  input: OutputCeilingEstimateInput,
  catalog?: ParsedPricingCatalog,
): OutputCeilingEstimate {
  if (!Number.isSafeInteger(input.outputCeilingTokens) || input.outputCeilingTokens <= 0) {
    throw new RangeError("outputCeilingTokens must be a positive safe integer.");
  }

  const { outputCeilingTokens, ...usage } = input;
  const breakdown = calculateRequestCost({
    ...usage,
    outputTokens: outputCeilingTokens,
  }, catalog);

  const outputLine = breakdown.lineItems.find((item) => item.id === "output");
  const inputAndCacheCostUsd = breakdown.lineItems
    .filter((item) => item.category === "token" && item.id !== "output")
    .reduce((sum, item) => sum + item.costUsd, 0);

  return {
    modelId: breakdown.modelId,
    outputCeilingTokens,
    inputAndCacheCostUsd,
    maximumOutputCostUsd: outputLine?.costUsd ?? 0,
    toolCostUsd: breakdown.toolCostUsd,
    maximumCostAtCeilingUsd: breakdown.totalCostUsd,
    contextBandApplied: breakdown.contextBandApplied,
    lineItems: buildEconomicsLedger(breakdown, "your_input", catalog).map((item) =>
      item.id === "output" ? { ...item, quantityEvidence: "assumption" as const } : item,
    ),
    notes: [
      "Assumes the supplied input, cache and tool quantities remain unchanged while output reaches the configured ceiling.",
      "The output ceiling is a limit, not a prediction that the model will generate that many tokens.",
      "This is a per-call ceiling scenario; additional agent calls, retries and workflow steps are not included unless represented in the supplied usage.",
    ],
    snapshotDate: breakdown.snapshotDate,
  };
}

/**
 * Estimate how many full cache reads are needed to recover the extra cost of
 * writing one million tokens to cache rather than sending them as ordinary
 * uncached input. Provider eligibility, minimum prefixes, TTL and storage are
 * intentionally outside this simple rate comparison.
 */
export function calculateCacheBreakEven(
  modelId: string,
  windowId: string,
  catalog?: ParsedPricingCatalog,
): CacheBreakEvenEstimate {
  const pricing = getPricingForModel(modelId, catalog);
  if (!pricing) {
    throw new RangeError(`No pricing snapshot exists for model '${modelId}'.`);
  }

  const cacheWrite = pricing.cacheWriteRates.find((rate) => rate.windowId === windowId);
  const cachedReadRate = pricing.cachedInputPerMillionTokens;
  const base = {
    modelId,
    windowId,
    inputRatePerMillionTokens: pricing.inputPerMillionTokens,
    cacheWriteRatePerMillionTokens: cacheWrite?.ratePerMillionTokens ?? null,
    cachedReadRatePerMillionTokens: cachedReadRate ?? null,
    additionalWriteCostPerMillionTokens: null as number | null,
    savingPerReadPerMillionTokens: null as number | null,
    reuseReadsToBreakEven: null as number | null,
    sourceIds: [...pricing.sourceIds],
  };

  if (!cacheWrite || cachedReadRate === undefined) {
    return {
      ...base,
      status: "unsupported",
      notes: ["This model and cache window do not have both cache-write and cache-read rates in the current pricing snapshot."],
    };
  }

  const additionalWriteCost = Math.max(
    0,
    cacheWrite.ratePerMillionTokens - pricing.inputPerMillionTokens,
  );
  const savingPerRead = pricing.inputPerMillionTokens - cachedReadRate;

  if (additionalWriteCost === 0) {
    return {
      ...base,
      status: "write_not_more_expensive",
      additionalWriteCostPerMillionTokens: 0,
      savingPerReadPerMillionTokens: Math.max(0, savingPerRead),
      reuseReadsToBreakEven: 0,
      notes: ["The cache-write rate is no higher than ordinary input for the same token volume; there is no write premium to recover."],
    };
  }

  if (savingPerRead <= 0) {
    return {
      ...base,
      status: "no_read_savings",
      additionalWriteCostPerMillionTokens: additionalWriteCost,
      savingPerReadPerMillionTokens: savingPerRead,
      notes: ["The cached-read rate is not below the ordinary input rate, so reuse does not recover the cache-write premium under this snapshot."],
    };
  }

  const reads = Math.ceil(additionalWriteCost / savingPerRead);
  return {
    ...base,
    status: "break_even_after_reads",
    additionalWriteCostPerMillionTokens: additionalWriteCost,
    savingPerReadPerMillionTokens: savingPerRead,
    reuseReadsToBreakEven: reads,
    notes: [
      `At least ${reads} full reuse read(s) of the same one-million-token cache are required to recover the write premium in this simplified rate comparison.`,
      "This excludes provider-specific minimum cacheable prefixes, cache eligibility, TTL, storage fees and any context-tier interaction beyond the rates in the selected pricing card.",
    ],
  };
}

