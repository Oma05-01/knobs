import { z } from "zod";
import {
  getModelById,
  getModelControlAvailability,
} from "./model-registry";
import {
  ModelCompatibilityRequestSchema,
  type CompatibilityIssue,
  type ModelCompatibilityResolution,
  type ParsedModelCompatibilityRequest,
  type ResolvedModelConfiguration,
} from "../types/model-configuration";
import type { RegisteredModel } from "../types/model";

const CONTROL_FIELD_BY_ID = {
  temperature: "temperature",
  topP: "top_p",
  topK: "top_k",
} as const;

function setNestedValue(
  target: Record<string, unknown>,
  path: string,
  value: unknown,
): void {
  const segments = path.split(".");
  if (
    segments.length === 0
    || segments.some((segment) => !/^[A-Za-z][A-Za-z0-9_]*$/.test(segment)
      || ["__proto__", "prototype", "constructor"].includes(segment))
  ) {
    throw new Error(`Unsafe or invalid provider request path: ${path}`);
  }

  let cursor = target;
  for (const segment of segments.slice(0, -1)) {
    const existing = cursor[segment];
    if (existing === undefined) {
      cursor[segment] = {};
    } else if (typeof existing !== "object" || existing === null || Array.isArray(existing)) {
      throw new Error(`Provider request path conflicts at: ${segment}`);
    }
    cursor = cursor[segment] as Record<string, unknown>;
  }
  cursor[segments[segments.length - 1]] = value;
}

function addIssue(
  issues: CompatibilityIssue[],
  code: CompatibilityIssue["code"],
  field: string,
  message: string,
): void {
  issues.push({ code, field, message });
}

function resolveReasoning(
  model: RegisteredModel,
  request: ParsedModelCompatibilityRequest,
  apiSurface: RegisteredModel["recommendedApiSurface"],
  parameters: Record<string, unknown>,
  issues: CompatibilityIssue[],
): void {
  const effort = request.reasoningEffort;
  if (effort !== undefined) {
    if (!model.reasoning.levels.includes(effort)) {
      addIssue(
        issues,
        "invalid_control_value",
        "reasoningEffort",
        `Reasoning effort '${effort}' is not supported by ${model.displayName}. Allowed values: ${model.reasoning.levels.join(", ")}.`,
      );
    } else {
      const path = model.reasoning.requestPath;
      if (model.providerId === "openai" && apiSurface === "chat_completions") {
        setNestedValue(parameters, "reasoning_effort", effort);
      } else {
        setNestedValue(parameters, path, effort);
      }
    }
  }

  const mode = request.reasoningMode;
  if (mode !== undefined) {
    const modes = model.reasoning.modes ?? [];
    const modeRequestPath = model.reasoning.modeRequestPath;
    if (!modeRequestPath || modes.length === 0) {
      addIssue(
        issues,
        "unsupported_control",
        "reasoningMode",
        `${model.displayName} does not expose a separately configurable reasoning mode.`,
      );
    } else if (!modes.includes(mode)) {
      addIssue(
        issues,
        "invalid_control_value",
        "reasoningMode",
        `Reasoning mode '${mode}' is not supported. Allowed values: ${modes.join(", ")}.`,
      );
    } else if (model.providerId === "openai" && apiSurface !== "responses") {
      addIssue(
        issues,
        "unsupported_control",
        "reasoningMode",
        "OpenAI reasoning mode is available through the Responses API; choose that API surface to use this control.",
      );
    } else {
      setNestedValue(parameters, modeRequestPath, mode);
    }
  }
}

function resolveSampling(
  model: RegisteredModel,
  request: ParsedModelCompatibilityRequest,
  parameters: Record<string, unknown>,
  issues: CompatibilityIssue[],
): void {
  const controls = [
    { id: "temperature" as const, value: request.temperature },
    { id: "topP" as const, value: request.topP },
    { id: "topK" as const, value: request.topK },
  ];

  for (const control of controls) {
    if (control.value === undefined) continue;

    const availability = getModelControlAvailability(model, control.id);
    if (availability.status === "unsupported") {
      addIssue(
        issues,
        "unsupported_control",
        control.id,
        availability.explanation,
      );
      continue;
    }
    if (availability.status === "unknown") {
      addIssue(
        issues,
        "unverified_control",
        control.id,
        `Support for ${control.id} has not been verified for ${model.displayName}; the resolver will not send it.`,
      );
      continue;
    }

    const field = CONTROL_FIELD_BY_ID[control.id];
    const path = model.providerId === "google"
      ? `generation_config.${field}`
      : field;
    setNestedValue(parameters, path, control.value);
  }
}

function buildRequestParameters(
  model: RegisteredModel,
  request: ParsedModelCompatibilityRequest,
  apiSurface: RegisteredModel["recommendedApiSurface"],
  issues: CompatibilityIssue[],
): Record<string, unknown> {
  const parameters: Record<string, unknown> = { model: model.id };

  if (request.maxOutputTokens !== undefined) {
    if (model.providerId === "openai") {
      setNestedValue(
        parameters,
        apiSurface === "responses" ? "max_output_tokens" : "max_completion_tokens",
        request.maxOutputTokens,
      );
    } else if (model.providerId === "anthropic") {
      setNestedValue(parameters, "max_tokens", request.maxOutputTokens);
    } else {
      setNestedValue(parameters, "generation_config.max_output_tokens", request.maxOutputTokens);
    }
  }

  resolveReasoning(model, request, apiSurface, parameters, issues);
  resolveSampling(model, request, parameters, issues);

  if (model.providerId === "google" && request.backgroundExecution) {
    parameters.background = true;
  }

  return parameters;
}

/**
 * Resolve and validate a user configuration into provider-specific request
 * parameters. This is a pure local operation: it makes no network calls and
 * never inserts prompt text, credentials, or tool schemas.
 */
export function resolveModelCompatibility(
  input: unknown,
): ModelCompatibilityResolution {
  const parsed = ModelCompatibilityRequestSchema.safeParse(input);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((issue) => ({
      code: "invalid_configuration" as const,
      field: issue.path.join(".") || "configuration",
      message: issue.message,
    }));
    return { ok: false, issues };
  }

  const request = parsed.data;
  const model = getModelById(request.modelId);
  if (!model) {
    return {
      ok: false,
      issues: [{
        code: "unknown_model",
        field: "modelId",
        message: `No registered model matches '${request.modelId}'.`,
      }],
    };
  }

  const apiSurface = request.apiSurface ?? model.recommendedApiSurface;
  const issues: CompatibilityIssue[] = [];

  if (!model.apiSurfaces.includes(apiSurface)) {
    addIssue(
      issues,
      "unsupported_api_surface",
      "apiSurface",
      `${model.displayName} does not support the ${apiSurface} API surface. Supported surfaces: ${model.apiSurfaces.join(", ")}.`,
    );
  }

  if (
    request.inputTokensEstimate > 0
    && model.maxInputTokens !== null
    && request.inputTokensEstimate > model.maxInputTokens
  ) {
    addIssue(
      issues,
      "input_limit_exceeded",
      "inputTokensEstimate",
      `Estimated input (${request.inputTokensEstimate.toLocaleString()} tokens) exceeds the model's published input limit (${model.maxInputTokens.toLocaleString()}).`,
    );
  }

  if (request.maxOutputTokens !== undefined) {
    const normalOutputLimit = model.maxOutputTokens;
    const longDecodeLimit = model.longDecodeMaxOutputTokens;
    if (request.maxOutputTokens > normalOutputLimit) {
      if (!longDecodeLimit || request.maxOutputTokens > longDecodeLimit) {
        addIssue(
          issues,
          "output_limit_exceeded",
          "maxOutputTokens",
          `Requested output exceeds the registered maximum of ${(longDecodeLimit ?? normalOutputLimit).toLocaleString()} tokens.`,
        );
      } else if (!request.backgroundExecution) {
        addIssue(
          issues,
          "background_execution_required",
          "backgroundExecution",
          `This output length requires background execution for ${model.displayName}.`,
        );
      }
    }
  }

  const outputForContext = request.maxOutputTokens ?? 0;
  if (request.inputTokensEstimate + outputForContext > model.contextWindowTokens) {
    addIssue(
      issues,
      "context_window_exceeded",
      "maxOutputTokens",
      `Estimated input plus requested output exceeds the ${model.contextWindowTokens.toLocaleString()}-token context window.`,
    );
  }

  if (request.backgroundExecution && !model.longDecodeMaxOutputTokens) {
    addIssue(
      issues,
      "background_execution_unsupported",
      "backgroundExecution",
      `${model.displayName} has no registered long-decode/background-execution capability.`,
    );
  }

  for (const toolId of request.enabledTools) {
    if (!model.tools.includes(toolId)) {
      addIssue(
        issues,
        "unsupported_tool",
        "enabledTools",
        `Tool '${toolId}' is not listed as supported by ${model.displayName}.`,
      );
    }
  }

  if (
    model.providerId === "openai"
    && apiSurface === "chat_completions"
    && request.enabledTools.length > 0
  ) {
    addIssue(
      issues,
      "tools_require_responses_api",
      "apiSurface",
      "The registry documents tool calling for these OpenAI models through the Responses API; switch API surface to Responses to enable tools.",
    );
  }

  if (issues.length > 0) return { ok: false, issues };

  const requestParameters = buildRequestParameters(model, request, apiSurface, issues);
  if (issues.length > 0) return { ok: false, issues };

  const value: ResolvedModelConfiguration = {
    modelId: model.id,
    providerId: model.providerId,
    apiSurface,
    effectiveSettings: {
      reasoningEffort: request.reasoningEffort ?? model.reasoning.defaultLevel,
      reasoningMode: request.reasoningMode ?? model.reasoning.defaultMode ?? null,
      maxOutputTokens: request.maxOutputTokens ?? null,
    },
    requestParameters,
    enabledTools: [...request.enabledTools],
    toolDefinitionsRequired: request.enabledTools.length > 0,
    notes: [
      "This is a locally resolved request configuration, not a provider API call.",
      "Input token estimate is used for compatibility checks and is not sent as a request parameter.",
      ...(request.enabledTools.length > 0
        ? ["Tool identifiers are validated; provider-specific tool schemas must be supplied by the eventual API adapter."]
        : []),
      ...(request.backgroundExecution
        ? ["Background execution is enabled; confirm provider account, endpoint and model eligibility before sending."]
        : []),
    ],
  };

  return { ok: true, value };
}

/** Convenience helper for forms that want a thrown validation error. */
export function assertModelCompatibility(input: unknown): ResolvedModelConfiguration {
  const result = resolveModelCompatibility(input);
  if (!result.ok) {
    throw new z.ZodError(result.issues.map((issue) => ({
      code: "custom",
      path: [issue.field],
      message: issue.message,
      input,
    })));
  }
  return result.value;
}
