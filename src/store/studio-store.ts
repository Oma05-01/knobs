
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

export type StudioNotice = {
  tone: "success" | "warning";
  message: string;
};

function createConfiguration(
  modelId: string,
  inputTokensEstimate = 1_200,
): StudioConfiguration {
  const model = getModelById(modelId);

  if (!model) {
    throw new RangeError(
      `Cannot initialize Studio with unknown model '${modelId}'.`,
    );
  }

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

  scenarioNotice: StudioNotice | null;

  setModel: (modelId: string) => boolean;
  updateConfiguration: (patch: StudioConfigurationPatch) => void;
  setReasoningEffort: (value: string | undefined) => void;
  setReasoningMode: (value: string | undefined) => void;
  setEstimatedUsage: (patch: Partial<StudioUsageEstimate>) => void;
  setRequestsPerMonth: (value: number) => void;

  publishScenarioNotice: (notice: StudioNotice | null) => void;
  applySharedConfiguration: (input: unknown) => ModelCompatibilityResolution;

  reset: () => void;
}

/**
 * Shared, in-memory Studio state.
 *
 * Derived capability, compatibility and cost values are computed by
 * studio-engine.ts rather than duplicated in this store.
 *
 * Shared URL parsing is handled by scenario-serialization.ts.
 * This store revalidates decoded configurations against the recipient's
 * local workload assumptions before applying them.
 */
export const useStudioStore = create<StudioStoreState>((set, get) => ({
  configuration: createConfiguration(DEFAULT_STUDIO_MODEL_ID),
  estimatedUsage: createDefaultUsage(),
  requestsPerMonth: DEFAULT_REQUESTS_PER_MONTH,

  scenarioNotice: null,

  publishScenarioNotice: (notice) => {
    set({ scenarioNotice: notice });
  },

  setModel: (modelId) => {
    const nextModel = getModelById(modelId);
    if (!nextModel) return false;

    const current = get();
    const currentOutputLimit = current.configuration.maxOutputTokens;

    const nextOutputLimit =
      currentOutputLimit === undefined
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

    // Reset model-specific controls to avoid carrying invalid settings
    // across providers or models.
    set({ configuration: nextConfiguration });

    return true;
  },

  updateConfiguration: (patch) => {
    const current = get().configuration;

    const next = ModelCompatibilityRequestSchema.parse({
      ...current,
      ...patch,

      // Input tokens are derived from estimatedUsage.
      inputTokensEstimate: current.inputTokensEstimate,
    });

    set({ configuration: next });
  },

  setReasoningEffort: (value) => {
    const current = get().configuration;
    const next = { ...current } as Record<string, unknown>;

    if (value === undefined) {
      delete next.reasoningEffort;
    } else {
      next.reasoningEffort = value;
    }

    set({
      configuration: ModelCompatibilityRequestSchema.parse(next),
    });
  },

  setReasoningMode: (value) => {
    const current = get().configuration;
    const next = { ...current } as Record<string, unknown>;

    if (value === undefined) {
      delete next.reasoningMode;
    } else {
      next.reasoningMode = value;
    }

    set({
      configuration: ModelCompatibilityRequestSchema.parse(next),
    });
  },

  setEstimatedUsage: (patch) => {
    const current = get();

    const mergedUsage = {
      ...current.estimatedUsage,
      ...patch,
    };

    if (
      mergedUsage.cacheWriteTokens === 0 &&
      patch.cacheWriteWindow === undefined
    ) {
      delete (mergedUsage as Partial<StudioUsageEstimate>).cacheWriteWindow;
    }

    const nextUsage = StudioUsageEstimateSchema.parse(mergedUsage);

    const totalInputTokens =
      nextUsage.inputTokens +
      nextUsage.cachedInputTokens +
      nextUsage.cacheWriteTokens;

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
      const issues: CompatibilityIssue[] = parsed.error.issues.map(
        (issue) => ({
          code: "invalid_configuration",
          field: issue.path.join(".") || "configuration",
          message: issue.message,
        }),
      );

      return { ok: false, issues };
    }

    const current = get();

    const nextConfiguration = ModelCompatibilityRequestSchema.parse({
      ...parsed.data,

      // Workload assumptions remain local to this browser.
      inputTokensEstimate: current.configuration.inputTokensEstimate,
    });

    const compatibility = resolveModelCompatibility(nextConfiguration);

    if (!compatibility.ok) {
      return compatibility;
    }

    set({ configuration: nextConfiguration });

    return compatibility;
  },

  reset: () =>
    set({
      configuration: createConfiguration(DEFAULT_STUDIO_MODEL_ID),
      estimatedUsage: createDefaultUsage(),
      requestsPerMonth: DEFAULT_REQUESTS_PER_MONTH,
      scenarioNotice: null,
    }),
}));
