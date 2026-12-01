import rawRegistry from "../data/models/model-registry.json";
import rawSources from "../data/sources/model-sources.json";
import {
  ModelRegistrySchema,
  ModelSourceCatalogSchema,
  type ModelControlAvailability,
  type ModelControlId,
  type ModelRegistry,
  type ModelSource,
  type RegisteredModel,
} from "../types/model";

/**
 * Parse the model registry and verify that every referenced source exists.
 * This is intentionally strict: unknown evidence must not become a supported control.
 */
export function parseModelRegistry(
  registryInput: unknown,
  sourcesInput: unknown,
): { registry: ModelRegistry; sources: ModelSource[] } {
  const registry = ModelRegistrySchema.parse(registryInput);
  const sources = ModelSourceCatalogSchema.parse(sourcesInput);
  const sourceIds = new Set<string>();

  for (const source of sources) {
    if (sourceIds.has(source.id)) {
      throw new Error(`Duplicate model source id: ${source.id}`);
    }
    sourceIds.add(source.id);
  }

  const providerIds = new Set<string>();
  const modelIds = new Set<string>();

  for (const provider of registry.providers) {
    if (providerIds.has(provider.id)) {
      throw new Error(`Duplicate provider id: ${provider.id}`);
    }
    providerIds.add(provider.id);

    for (const model of provider.models) {
      if (modelIds.has(model.id)) {
        throw new Error(`Duplicate model id: ${model.id}`);
      }
      modelIds.add(model.id);

      for (const sourceId of model.sourceIds) {
        if (!sourceIds.has(sourceId)) {
          throw new Error(`Model ${model.id} references missing source: ${sourceId}`);
        }
      }

      const parameterSourceIds = [
        ...model.sampling.temperature.sourceIds,
        ...model.sampling.topP.sourceIds,
        ...model.sampling.topK.sourceIds,
      ];

      for (const sourceId of parameterSourceIds) {
        if (!sourceIds.has(sourceId)) {
          throw new Error(`Model ${model.id} parameter references missing source: ${sourceId}`);
        }
      }
    }
  }

  return { registry, sources };
}

const parsedData = parseModelRegistry(rawRegistry, rawSources);
export const modelRegistry = parsedData.registry;
export const modelSources = parsedData.sources;

export function getRegisteredModels(): RegisteredModel[] {
  return modelRegistry.providers.flatMap((provider) =>
    provider.models.map((model) => ({
      ...model,
      providerId: provider.id,
      providerName: provider.displayName,
      recommendedApiSurface: provider.recommendedApiSurface,
    })),
  );
}

export function getModelById(modelId: string): RegisteredModel | undefined {
  return getRegisteredModels().find((model) => model.id === modelId);
}

export function getModelsByProvider(providerId: string): RegisteredModel[] {
  return getRegisteredModels().filter((model) => model.providerId === providerId);
}

export function getModelControlAvailability(
  model: RegisteredModel,
  controlId: ModelControlId,
): ModelControlAvailability {
  if (controlId === "reasoningEffort") {
    return {
      id: controlId,
      status: "supported",
      requestPath: model.reasoning.requestPath,
      options: model.reasoning.levels,
      explanation: "The provider documents this model-specific reasoning control.",
      sourceIds: model.sourceIds,
    };
  }

  if (controlId === "reasoningMode") {
    const modes = model.reasoning.modes;
    if (!modes || !model.reasoning.modeRequestPath) {
      return {
        id: controlId,
        status: "unsupported",
        explanation: "This model's registry entry does not expose a separate reasoning-mode control.",
        sourceIds: model.sourceIds,
      };
    }

    return {
      id: controlId,
      status: "supported",
      requestPath: model.reasoning.modeRequestPath,
      options: modes,
      explanation: "The provider documents reasoning mode separately from reasoning effort.",
      sourceIds: model.sourceIds,
    };
  }

  const parameter =
    controlId === "temperature"
      ? model.sampling.temperature
      : controlId === "topP"
        ? model.sampling.topP
        : model.sampling.topK;

  return {
    id: controlId,
    status: parameter.status,
    explanation:
      parameter.notes[0] ??
      (parameter.status === "supported"
        ? "The provider documents this parameter for the model."
        : parameter.status === "unsupported"
          ? "The provider documents this parameter as unsupported for the model."
          : "Support has not been verified; keep this control unavailable."),
    sourceIds: parameter.sourceIds,
  };
}

export function getSourceById(sourceId: string): ModelSource | undefined {
  return modelSources.find((source) => source.id === sourceId);
}
