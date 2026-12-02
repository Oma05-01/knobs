import { create } from "zustand";
import { getModelById } from "../engines/model-registry";
import { resolveModelCompatibility } from "../engines/model-compatibility";
import {
  ModelCompatibilityRequestSchema,
  type CompatibilityIssue,
  type ModelCompatibilityResolution,
} from "../types/model-configuration";
import { ShareableStudioConfigurationSchema } from "../types/shareable-scenario";
import {
  StudioUsageEstimateSchema,
  type StudioConfiguration,
  type StudioConfigurationPatch,
  type StudioUsageEstimate,
} from "../types/studio";

export const DEFAULT_STUDIO_MODEL_ID = "gpt-6.2-astra";
export const DEFAULT_REQUESTS_PER_MONTH = 10_000;

function createConfiguration(modelId: string, inputTokensEstimate = 1_200): StudioConfiguration {
  const model = getModelById(modelId);
  if (!model) throw new RangeError(`Cannot initialize Studio with unknown model '${modelId}'.`);

  return ModelCompatibilityRequestSchema.parse({
    modelId: model.id,
    apiSurface: model.recommendedApiSurface,
    inputTokensEstimate,
    maxOutputTokens: Math.min(1_200, model.maxOutputTokens),
    enabledTools: [],
    backgroundExecution: false,
  });
}

function createDefaultUsage(): StudioUsageEstimate {
  return StudioUsageEstimateSchema.parse({
    inputTokens: 1_200,
    cachedInputTokens: 0,
    cacheWriteTokens: 0,
    outputTokens: 600,
    toolUsage: [],
  });
}

export interface StudioStoreState {
  configuration: StudioConfiguration;
  estimatedUsage: StudioUsageEstimate;
  requestsPerMonth: number;
  setModel: (modelId: string) => boolean;
  updateConfiguration: (patch: StudioConfigurationPatch) => void;
  setReasoningEffort: (value: string | undefined) => void;
  setReasoningMode: (value: string | undefined) => void;
  setEstimatedUsage: (patch: Partial<StudioUsageEstimate>) => void;
  setRequestsPerMonth: (value: number) => void;
  applySharedConfiguration: (input: unknown) => ModelCompatibilityResolution;
  reset: () => void;
}

/**
 * Shared, in-memory Studio state. Derived capability/compatibility/cost values
 * are computed by studio-engine.ts rather than duplicated in this store.
 * Shared URL parsing is handled by scenario-serialization.ts; this action
 * revalidates a decoded configuration against the recipient's local usage.
 */
export const useStudioStore = create<StudioStoreState>((set, get) => ({
  configuration: createConfiguration(DEFAULT_STUDIO_MODEL_ID),
  estimatedUsage: createDefaultUsage(),
  requestsPerMonth: DEFAULT_REQUESTS_PER_MONTH,

  setModel: (modelId) => {
    const nextModel = getModelById(modelId);
    if (!nextModel) return false;

    const current = get();
    const currentOutputLimit = current.configuration.maxOutputTokens;
    const nextOutputLimit = currentOutputLimit === undefined
      ? Math.min(1_200, nextModel.maxOutputTokens)
      : Math.min(currentOutputLimit, nextModel.maxOutputTokens);
    const nextConfiguration = ModelCompatibilityRequestSchema.parse({
      modelId: nextModel.id,
      apiSurface: nextModel.recommendedApiSurface,
      inputTokensEstimate: current.configuration.inputTokensEstimate,
      maxOutputTokens: nextOutputLimit,
      enabledTools: [],
      backgroundExecution: false,
    });

    // Model-specific controls are reset to avoid carrying invalid settings
    // (for example OpenAI reasoning mode) across provider/model changes.
    set({ configuration: nextConfiguration });
    return true;
  },

  updateConfiguration: (patch) => {
    const current = get().configuration;
    const next = ModelCompatibilityRequestSchema.parse({
      ...current,
      ...patch,
      // Input tokens are derived from estimatedUsage so compatibility and cost
      // calculations cannot silently drift apart.
      inputTokensEstimate: current.inputTokensEstimate,
    });
    set({ configuration: next });
  },

  setReasoningEffort: (value) => {
    const current = get().configuration;
    const next = { ...current } as Record<string, unknown>;
    if (value === undefined) delete next.reasoningEffort;
    else next.reasoningEffort = value;
    set({ configuration: ModelCompatibilityRequestSchema.parse(next) });
  },

  setReasoningMode: (value) => {
    const current = get().configuration;
    const next = { ...current } as Record<string, unknown>;
    if (value === undefined) delete next.reasoningMode;
    else next.reasoningMode = value;
    set({ configuration: ModelCompatibilityRequestSchema.parse(next) });
  },

  setEstimatedUsage: (patch) => {
    const current = get();
    const mergedUsage = {
      ...current.estimatedUsage,
      ...patch,
    };
    if (mergedUsage.cacheWriteTokens === 0 && patch.cacheWriteWindow === undefined) {
      delete (mergedUsage as Partial<StudioUsageEstimate>).cacheWriteWindow;
    }
    const nextUsage = StudioUsageEstimateSchema.parse(mergedUsage);
    const totalInputTokens = nextUsage.inputTokens
      + nextUsage.cachedInputTokens
      + nextUsage.cacheWriteTokens;
    set({
      estimatedUsage: nextUsage,
      configuration: ModelCompatibilityRequestSchema.parse({
        ...current.configuration,
        inputTokensEstimate: totalInputTokens,
      }),
    });
  },

  setRequestsPerMonth: (value) => {
    if (!Number.isInteger(value) || value <= 0) {
      throw new RangeError("requestsPerMonth must be a positive integer.");
    }
    set({ requestsPerMonth: value });
  },

  applySharedConfiguration: (input) => {
    const parsed = ShareableStudioConfigurationSchema.safeParse(input);
    if (!parsed.success) {
      const issues: CompatibilityIssue[] = parsed.error.issues.map((issue) => ({
        code: "invalid_configuration",
        field: issue.path.join(".") || "configuration",
        message: issue.message,
      }));
      return { ok: false, issues };
    }

    const current = get();
    const nextConfiguration = ModelCompatibilityRequestSchema.parse({
      ...parsed.data,
      // Workload assumptions are local and are never overwritten by a share URL.
      inputTokensEstimate: current.configuration.inputTokensEstimate,
    });
    const compatibility = resolveModelCompatibility(nextConfiguration);
    if (!compatibility.ok) return compatibility;

    set({ configuration: nextConfiguration });
    return compatibility;
  },

  reset: () => set({
    configuration: createConfiguration(DEFAULT_STUDIO_MODEL_ID),
    estimatedUsage: createDefaultUsage(),
    requestsPerMonth: DEFAULT_REQUESTS_PER_MONTH,
  }),
}));
