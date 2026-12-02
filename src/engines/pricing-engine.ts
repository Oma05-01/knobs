import rawPricing from "../data/pricing/pricing-snapshot-2026-12-02.json";
import rawSources from "../data/sources/pricing-sources.json";
import { getRegisteredModels } from "./model-registry";
import {
  PricingSnapshotSchema,
  PricingSourceCatalogSchema,
  RequestTokenUsageSchema,
  type ModelPricing,
  type ParsedRequestTokenUsage,
  type PricingSnapshot,
  type RequestTokenUsage,
  type PricingSource,
} from "../types/pricing";
import type { RegisteredModel } from "../types/model";

const TOKENS_PER_MILLION = 1_000_000;
const UNITS_PER_THOUSAND = 1_000;

export interface ParsedPricingCatalog {
  snapshot: PricingSnapshot;
  sources: PricingSource[];
  pricesByModelId: Map<string, ModelPricing>;
}

export interface CostLineItem {
  id: string;
  label: string;
  category: "token" | "tool";
  quantity: number;
  unit: string;
  rate: number;
  rateUnit: string;
  multiplier: number;
  costUsd: number;
  notes: string[];
}

export interface RequestCostBreakdown {
  modelId: string;
  pricingKey: string;
  snapshotId: string;
  snapshotDate: string;
  currency: "USD";
  billingTier: "standard";
  contextBandApplied: boolean;
  totalInputTokens: number;
  outputTokens: number;
  reasoningTokensReported: number | null;
  tokenCostUsd: number;
  toolCostUsd: number;
  totalCostUsd: number;
  lineItems: CostLineItem[];
  excludedComponents: ModelPricing["excludedComponents"];
  notes: string[];
}

function unique<T>(values: T[]): boolean {
  return new Set(values).size === values.length;
}

/** Validate pricing keys against registered models and every source reference. */
export function parsePricingCatalog(
  pricingInput: unknown,
  sourcesInput: unknown,
  registeredModels: RegisteredModel[] = getRegisteredModels(),
): ParsedPricingCatalog {
  const snapshot = PricingSnapshotSchema.parse(pricingInput);
  const sources = PricingSourceCatalogSchema.parse(sourcesInput);

  if (!unique(sources.map((source) => source.id))) {
    throw new Error("Duplicate pricing source id.");
  }
  if (!unique(snapshot.prices.map((price) => price.modelId))) {
    throw new Error("Duplicate model pricing entry.");
  }
  if (!unique(snapshot.prices.map((price) => price.pricingKey))) {
    throw new Error("Duplicate pricing key.");
  }

  const sourceById = new Map(sources.map((source) => [source.id, source]));
  const modelById = new Map(registeredModels.map((model) => [model.id, model]));
  const pricesByModelId = new Map<string, ModelPricing>();

  for (const price of snapshot.prices) {
    const model = modelById.get(price.modelId);
    if (!model) {
      throw new Error(`Pricing references unregistered model: ${price.modelId}`);
    }
    if (model.providerId !== price.providerId) {
      throw new Error(`Provider mismatch for pricing entry: ${price.modelId}`);
    }
    if (model.pricingKey !== price.pricingKey) {
      throw new Error(`Pricing key mismatch for model: ${price.modelId}`);
    }

    const referencedSources = [
      ...price.sourceIds,
      ...price.usageCharges.map((charge) => charge.sourceId),
      ...price.excludedComponents.flatMap((component) =>
        component.sourceId ? [component.sourceId] : [],
      ),
    ];
    for (const sourceId of referencedSources) {
      const source = sourceById.get(sourceId);
      if (!source) {
        throw new Error(`Pricing entry ${price.modelId} references missing source: ${sourceId}`);
      }
      if (source.providerId !== price.providerId) {
        throw new Error(`Pricing source provider mismatch for ${price.modelId}: ${sourceId}`);
      }
    }

    const cacheWindowIds = price.cacheWriteRates.map((item) => item.windowId);
    if (!unique(cacheWindowIds)) {
      throw new Error(`Duplicate cache-write window for model: ${price.modelId}`);
    }

    const chargeIds = price.usageCharges.map((charge) => charge.id);
    if (!unique(chargeIds)) {
      throw new Error(`Duplicate usage charge id for model: ${price.modelId}`);
    }
    pricesByModelId.set(price.modelId, price);
  }

  for (const model of registeredModels) {
    const price = pricesByModelId.get(model.id);
    if (!price) {
      throw new Error(`Missing pricing entry for registered model: ${model.id}`);
    }
  }

  return { snapshot, sources, pricesByModelId };
}

const parsedPricing = parsePricingCatalog(rawPricing, rawSources);
export const pricingSnapshot = parsedPricing.snapshot;
export const pricingSources = parsedPricing.sources;

export function getPricingForModel(
  modelId: string,
  catalog: ParsedPricingCatalog = parsedPricing,
): ModelPricing | undefined {
  return catalog.pricesByModelId.get(modelId);
}

export function getPricingSourceById(
  sourceId: string,
  catalog: ParsedPricingCatalog = parsedPricing,
): PricingSource | undefined {
  return catalog.sources.find((source) => source.id === sourceId);
}

function calculateToolLineItem(
  price: ModelPricing,
  usage: ParsedRequestTokenUsage["toolUsage"][number],
): CostLineItem {
  const charge = price.usageCharges.find((item) => item.id === usage.chargeId);
  if (!charge) {
    throw new RangeError(`Usage charge '${usage.chargeId}' is not priced for ${price.modelId}.`);
  }

  const periodUsageBefore = usage.periodUsageBefore ?? 0;
  const freeRemaining = Math.max(0, charge.freeUnitsPerPeriod - periodUsageBefore);
  const freeUnitsApplied = Math.min(usage.units, freeRemaining);
  const billableUnits = usage.units - freeUnitsApplied;
  const rate = charge.ratePerUnit ?? (charge.ratePerThousandUnits ?? 0) / UNITS_PER_THOUSAND;
  const costUsd = billableUnits * rate;

  return {
    id: charge.id,
    label: charge.label,
    category: "tool",
    quantity: usage.units,
    unit: charge.unit,
    rate,
    rateUnit: "USD per unit",
    multiplier: 1,
    costUsd,
    notes: [
      ...charge.notes,
      ...(charge.freeUnitsPerPeriod > 0
        ? [`Applied ${freeUnitsApplied} free ${charge.unit}(s); assumed ${periodUsageBefore} units had already been consumed in the ${charge.quotaPeriod} quota window.`]
        : []),
      ...(charge.dailyLimitUnits
        ? [`Provider documents a daily limit of ${charge.dailyLimitUnits} ${charge.unit}(s); this calculator does not validate account eligibility or rate-limit availability.`]
        : []),
    ],
  };
}

/** Calculate an itemized estimate from normalized provider usage. */
export function calculateRequestCost(
  usageInput: unknown,
  catalog: ParsedPricingCatalog = parsedPricing,
): RequestCostBreakdown {
  const usage = RequestTokenUsageSchema.parse(usageInput);
  const price = getPricingForModel(usage.modelId, catalog);
  if (!price) {
    throw new RangeError(`No pricing snapshot exists for model '${usage.modelId}'.`);
  }

  const totalInputTokens = usage.inputTokens
    + usage.cachedInputTokens
    + usage.cacheWriteTokens;
  const contextBandApplied = Boolean(
    price.contextPricing
    && totalInputTokens > price.contextPricing.thresholdInputTokens,
  );
  const multipliers = contextBandApplied
    ? price.contextPricing!.multipliers
    : { input: 1, cachedInput: 1, cacheWrite: 1, output: 1 };

  const lineItems: CostLineItem[] = [];
  const addTokenLine = (
    id: string,
    label: string,
    quantity: number,
    rate: number,
    multiplier: number,
    notes: string[] = [],
  ) => {
    if (quantity === 0) return;
    lineItems.push({
      id,
      label,
      category: "token",
      quantity,
      unit: "tokens",
      rate,
      rateUnit: "USD per million tokens",
      multiplier,
      costUsd: (quantity / TOKENS_PER_MILLION) * rate * multiplier,
      notes,
    });
  };

  addTokenLine("uncached_input", "Uncached input", usage.inputTokens,
    price.inputPerMillionTokens, multipliers.input);

  if (usage.cachedInputTokens > 0) {
    if (price.cachedInputPerMillionTokens === undefined) {
      throw new RangeError(`Cached input pricing is unavailable for ${price.modelId}.`);
    }
    addTokenLine("cached_input", "Cached input", usage.cachedInputTokens,
      price.cachedInputPerMillionTokens, multipliers.cachedInput);
  }

  if (usage.cacheWriteTokens > 0) {
    const cacheRate = price.cacheWriteRates.find(
      (item) => item.windowId === usage.cacheWriteWindow,
    );
    if (!cacheRate) {
      throw new RangeError(
        `Cache-write window '${usage.cacheWriteWindow}' is not priced for ${price.modelId}.`,
      );
    }
    addTokenLine(`cache_write_${cacheRate.windowId}`, `Cache write (${cacheRate.windowId})`,
      usage.cacheWriteTokens, cacheRate.ratePerMillionTokens, multipliers.cacheWrite);
  }

  addTokenLine("output", "Output (including billed reasoning tokens)", usage.outputTokens,
    price.outputPerMillionTokens, multipliers.output,
    ["Reasoning tokens are a reported subset of output usage and are not added again."]);

  const toolLineItems = usage.toolUsage.map((item) => calculateToolLineItem(price, item));
  lineItems.push(...toolLineItems);

  const tokenCostUsd = lineItems
    .filter((item) => item.category === "token")
    .reduce((sum, item) => sum + item.costUsd, 0);
  const toolCostUsd = toolLineItems.reduce((sum, item) => sum + item.costUsd, 0);
  const notes = [
    catalog.snapshot.disclaimer,
    ...price.pricingNotes,
    ...(contextBandApplied
      ? price.contextPricing?.notes ?? []
      : []),
    ...(usage.toolUsage.some((item) => {
      const charge = price.usageCharges.find((entry) => entry.id === item.chargeId);
      return Boolean(charge?.freeUnitsPerPeriod && item.periodUsageBefore === undefined);
    })
      ? ["At least one free tool quota was calculated assuming zero prior usage. Supply periodUsageBefore for an incremental estimate later in the quota window."]
      : []),
  ];

  return {
    modelId: price.modelId,
    pricingKey: price.pricingKey,
    snapshotId: catalog.snapshot.snapshotId,
    snapshotDate: catalog.snapshot.snapshotDate,
    currency: catalog.snapshot.currency,
    billingTier: price.billingTier,
    contextBandApplied,
    totalInputTokens,
    outputTokens: usage.outputTokens,
    reasoningTokensReported: usage.reasoningTokens ?? null,
    tokenCostUsd,
    toolCostUsd,
    totalCostUsd: tokenCostUsd + toolCostUsd,
    lineItems,
    excludedComponents: price.excludedComponents,
    notes: [...new Set(notes)],
  };
}

export interface MonthlyProjectionInput {
  modelId: string;
  requestsPerMonth: number;
  /** Average normalized token usage for one request. Must not contain toolUsage. */
  usagePerRequest: Omit<RequestTokenUsage, "modelId" | "toolUsage">;
  toolUsagePerRequest?: Array<{ chargeId: string; units: number }>;
  /** Prior usage in the relevant monthly/daily quota window, keyed by quotaScopeId. */
  priorPeriodUsageByQuotaScope?: Record<string, number>;
}

export interface MonthlyCostProjection {
  modelId: string;
  requestsPerMonth: number;
  averageRequestCostUsd: number;
  monthlyTokenCostUsd: number;
  monthlyToolCostUsd: number;
  projectedMonthlyCostUsd: number;
  tokenUsagePerMonth: {
    inputTokens: number;
    cachedInputTokens: number;
    cacheWriteTokens: number;
    outputTokens: number;
  };
  toolLineItems: CostLineItem[];
  snapshotId: string;
  snapshotDate: string;
  assumptions: string[];
  excludedComponents: ModelPricing["excludedComponents"];
}

/** Project one model's monthly usage. Daily quotas are shown as assumptions, not enforced. */
export function calculateMonthlyProjection(
  input: MonthlyProjectionInput,
  catalog: ParsedPricingCatalog = parsedPricing,
): MonthlyCostProjection {
  if (!Number.isInteger(input.requestsPerMonth) || input.requestsPerMonth <= 0) {
    throw new RangeError("requestsPerMonth must be a positive integer.");
  }
  const price = getPricingForModel(input.modelId, catalog);
  if (!price) throw new RangeError(`No pricing snapshot exists for model '${input.modelId}'.`);

  const requests = input.requestsPerMonth;
  // Apply context-tier pricing per request before multiplying by volume.
  // A month's cumulative tokens must not trigger a per-request long-context tier.
  const singleRequestUsage = RequestTokenUsageSchema.parse({
    modelId: input.modelId,
    ...input.usagePerRequest,
    toolUsage: [],
  });
  const singleTokenCost = calculateRequestCost(singleRequestUsage, catalog);
  const monthlyTokenCostUsd = singleTokenCost.tokenCostUsd * requests;

  const monthlyToolChargeIds = (input.toolUsagePerRequest ?? []).map((item) => item.chargeId);
  if (!unique(monthlyToolChargeIds)) {
    throw new RangeError("Aggregate toolUsagePerRequest by chargeId before projecting monthly usage.");
  }
  const toolLineItems = (input.toolUsagePerRequest ?? []).map((item) => {
    const charge = price.usageCharges.find((entry) => entry.id === item.chargeId);
    if (!charge) {
      throw new RangeError(`Usage charge '${item.chargeId}' is not priced for ${price.modelId}.`);
    }
    if (charge.quotaPeriod === "day") {
      throw new RangeError(
        `Monthly projection for daily quota '${charge.id}' requires a per-day usage distribution.`,
      );
    }
    const prior = input.priorPeriodUsageByQuotaScope?.[charge.quotaScopeId] ?? 0;
    return calculateToolLineItem(price, {
      chargeId: item.chargeId,
      units: item.units * requests,
      periodUsageBefore: prior,
    });
  });
  const monthlyToolCostUsd = toolLineItems.reduce((sum, item) => sum + item.costUsd, 0);
  const projectedMonthlyCostUsd = monthlyTokenCostUsd + monthlyToolCostUsd;
  const averageRequestCostUsd = projectedMonthlyCostUsd / requests;

  const monthlyUsage = {
    inputTokens: (input.usagePerRequest.inputTokens ?? 0) * requests,
    cachedInputTokens: (input.usagePerRequest.cachedInputTokens ?? 0) * requests,
    cacheWriteTokens: (input.usagePerRequest.cacheWriteTokens ?? 0) * requests,
    outputTokens: (input.usagePerRequest.outputTokens ?? 0) * requests,
  };

  const assumptions = [
    "Monthly token usage is a linear projection from the supplied average per-request usage.",
    "The projection uses the Standard pricing tier and the supplied pricing snapshot.",
    "Tool result tokens must already be included in inputTokens or cachedInputTokens; tool-call fees are separate line items.",
    "Daily tool quotas are not simulated over a calendar-day distribution; monthly free allowances are applied to total projected units.",
    ...(!input.priorPeriodUsageByQuotaScope
      ? ["Prior usage in shared provider quotas is assumed to be zero. Supply priorPeriodUsageByQuotaScope for an in-period projection."]
      : []),
  ];

  return {
    modelId: input.modelId,
    requestsPerMonth: requests,
    averageRequestCostUsd,
    monthlyTokenCostUsd,
    monthlyToolCostUsd,
    projectedMonthlyCostUsd,
    tokenUsagePerMonth: {
      inputTokens: monthlyUsage.inputTokens,
      cachedInputTokens: monthlyUsage.cachedInputTokens,
      cacheWriteTokens: monthlyUsage.cacheWriteTokens,
      outputTokens: monthlyUsage.outputTokens,
    },
    toolLineItems,
    snapshotId: catalog.snapshot.snapshotId,
    snapshotDate: catalog.snapshot.snapshotDate,
    assumptions,
    excludedComponents: price.excludedComponents,
  };
}
