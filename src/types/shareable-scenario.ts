import { z } from "zod";
import { ApiSurfaceSchema } from "./model";

/**
 * Deliberately excludes inputTokensEstimate and all usage/workload telemetry.
 * Those values are local simulator assumptions, not model configuration.
 */
export const ShareableStudioConfigurationSchema = z.object({
  modelId: z.string().trim().min(1),
  apiSurface: ApiSurfaceSchema.optional(),
  maxOutputTokens: z.number().int().positive().optional(),
  reasoningEffort: z.string().trim().min(1).optional(),
  reasoningMode: z.string().trim().min(1).optional(),
  temperature: z.number().finite().optional(),
  topP: z.number().finite().optional(),
  topK: z.number().int().positive().optional(),
  enabledTools: z.array(z.string().trim().min(1)).default([]),
  backgroundExecution: z.boolean().default(false),
}).strict();

export const StudioScenarioSchema = z.object({
  schemaVersion: z.literal(1),
  configuration: ShareableStudioConfigurationSchema,
}).strict();

export type ShareableStudioConfiguration = z.infer<typeof ShareableStudioConfigurationSchema>;
export type StudioScenario = z.infer<typeof StudioScenarioSchema>;

export type ScenarioDecodeErrorCode =
  | "missing_scenario"
  | "scenario_too_large"
  | "invalid_encoding"
  | "invalid_payload"
  | "incompatible_configuration";

export type ScenarioDecodeResult =
  | { ok: true; scenario: StudioScenario }
  | { ok: false; code: ScenarioDecodeErrorCode; message: string };
