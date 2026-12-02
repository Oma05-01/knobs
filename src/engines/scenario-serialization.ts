import {
  ShareableStudioConfigurationSchema,
  StudioScenarioSchema,
  type ScenarioDecodeResult,
  type ShareableStudioConfiguration,
  type StudioScenario,
} from "../types/shareable-scenario";
import type { StudioConfiguration } from "../types/studio";
import { resolveModelCompatibility } from "./model-compatibility";

export const STUDIO_SCENARIO_QUERY_PARAM = "scenario";
export const MAX_SCENARIO_LENGTH = 6_000;
const SCENARIO_SCHEMA_VERSION = 1 as const;
const BASE64URL_PATTERN = /^[A-Za-z0-9_-]+$/;

function toBase64Url(value: string): string {
  const bytes = new TextEncoder().encode(value);
  let binary = "";
  // Avoid spreading an arbitrarily large byte array into one function call.
  for (let offset = 0; offset < bytes.length; offset += 0x8000) {
    const chunk = bytes.subarray(offset, Math.min(offset + 0x8000, bytes.length));
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

function fromBase64Url(value: string): string {
  if (!value || !BASE64URL_PATTERN.test(value)) {
    throw new Error("Scenario contains invalid base64url characters.");
  }
  const base64 = value.replace(/-/g, "+").replace(/_/g, "/");
  const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0));
  return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
}

function pickShareableConfiguration(
  configuration: StudioConfiguration | ShareableStudioConfiguration,
): ShareableStudioConfiguration {
  // Explicit allow-list: estimated input usage must never leak into a share URL.
  const candidate = {
    modelId: configuration.modelId,
    apiSurface: configuration.apiSurface,
    maxOutputTokens: configuration.maxOutputTokens,
    reasoningEffort: configuration.reasoningEffort,
    reasoningMode: configuration.reasoningMode,
    temperature: configuration.temperature,
    topP: configuration.topP,
    topK: configuration.topK,
    enabledTools: configuration.enabledTools,
    backgroundExecution: configuration.backgroundExecution,
  };
  const parsed = ShareableStudioConfigurationSchema.parse(candidate);
  const compatibility = resolveModelCompatibility(parsed);
  if (!compatibility.ok) {
    throw new RangeError(
      `Cannot share an incompatible model configuration: ${compatibility.issues.map((issue) => issue.message).join(" ")}`,
    );
  }
  return parsed;
}

/** Encode only validated, shareable model configuration; no prompts or usage assumptions. */
export function encodeStudioScenario(
  configuration: StudioConfiguration | ShareableStudioConfiguration,
): string {
  const scenario = StudioScenarioSchema.parse({
    schemaVersion: SCENARIO_SCHEMA_VERSION,
    configuration: pickShareableConfiguration(configuration),
  });
  const encoded = toBase64Url(JSON.stringify(scenario));
  if (encoded.length > MAX_SCENARIO_LENGTH) {
    throw new RangeError(`Encoded scenario exceeds the ${MAX_SCENARIO_LENGTH}-character URL limit.`);
  }
  return encoded;
}

export function decodeStudioScenario(encoded: string | null | undefined): ScenarioDecodeResult {
  if (!encoded) {
    return {
      ok: false,
      code: "missing_scenario",
      message: "This URL does not contain a Knobs scenario.",
    };
  }
  if (encoded.length > MAX_SCENARIO_LENGTH) {
    return {
      ok: false,
      code: "scenario_too_large",
      message: `The scenario exceeds the ${MAX_SCENARIO_LENGTH}-character URL limit.`,
    };
  }

  let decoded: string;
  try {
    decoded = fromBase64Url(encoded);
  } catch {
    return {
      ok: false,
      code: "invalid_encoding",
      message: "The scenario does not contain valid base64url-encoded UTF-8 data.",
    };
  }

  let scenario: StudioScenario;
  try {
    const parsedJson: unknown = JSON.parse(decoded);
    scenario = StudioScenarioSchema.parse(parsedJson);
  } catch {
    return {
      ok: false,
      code: "invalid_payload",
      message: "The scenario is malformed, unsupported or does not match the expected schema.",
    };
  }

  const compatibility = resolveModelCompatibility(scenario.configuration);
  if (!compatibility.ok) {
    return {
      ok: false,
      code: "incompatible_configuration",
      message: `The shared configuration is not compatible with its registered model: ${compatibility.issues.map((issue) => issue.message).join(" ")}`,
    };
  }

  return { ok: true, scenario };
}

/** Add or replace the scenario parameter while retaining unrelated query parameters and hash. */
export function buildStudioShareUrl(
  currentUrl: string,
  configuration: StudioConfiguration | ShareableStudioConfiguration,
): string {
  const url = new URL(currentUrl);
  url.searchParams.set(STUDIO_SCENARIO_QUERY_PARAM, encodeStudioScenario(configuration));
  return url.toString();
}

export function readStudioScenarioFromUrl(urlInput: string): ScenarioDecodeResult {
  try {
    const url = new URL(urlInput);
    return decodeStudioScenario(url.searchParams.get(STUDIO_SCENARIO_QUERY_PARAM));
  } catch {
    return {
      ok: false,
      code: "invalid_payload",
      message: "The supplied URL is invalid.",
    };
  }
}

/** Return a structured scenario object for callers that need to inspect or store it. */
export function createStudioScenario(
  configuration: StudioConfiguration | ShareableStudioConfiguration,
): StudioScenario {
  return StudioScenarioSchema.parse({
    schemaVersion: SCENARIO_SCHEMA_VERSION,
    configuration: pickShareableConfiguration(configuration),
  });
}
