import { z } from "zod";
import { ApiSurfaceSchema } from "./model";

/**
 * User-editable configuration for a single model request.
 * Token estimates are used only for local compatibility checks; they are not
 * inserted into the provider payload.
 */
export const ModelCompatibilityRequestSchema = z.object({
  modelId: z.string().trim().min(1),
  apiSurface: ApiSurfaceSchema.optional(),
  inputTokensEstimate: z.number().int().nonnegative().default(0),
  maxOutputTokens: z.number().int().positive().optional(),
  reasoningEffort: z.string().trim().min(1).optional(),
  reasoningMode: z.string().trim().min(1).optional(),
  temperature: z.number().finite().optional(),
  topP: z.number().finite().optional(),
  topK: z.number().int().positive().optional(),
  enabledTools: z.array(z.string().trim().min(1)).default([]),
  backgroundExecution: z.boolean().default(false),
}).strict();

export type ModelCompatibilityRequest = z.input<typeof ModelCompatibilityRequestSchema>;
export type ParsedModelCompatibilityRequest = z.output<typeof ModelCompatibilityRequestSchema>;

export type CompatibilityIssueCode =
  | "invalid_configuration"
  | "unknown_model"
  | "unsupported_api_surface"
  | "unsupported_control"
  | "unverified_control"
  | "invalid_control_value"
  | "input_limit_exceeded"
  | "context_window_exceeded"
  | "output_limit_exceeded"
  | "background_execution_required"
  | "background_execution_unsupported"
  | "unsupported_tool"
  | "tools_require_responses_api";

export interface CompatibilityIssue {
  code: CompatibilityIssueCode;
  field: string;
  message: string;
}

export interface ResolvedEffectiveSettings {
  reasoningEffort: string | null;
  reasoningMode: string | null;
  maxOutputTokens: number | null;
}

export interface ResolvedModelConfiguration {
  modelId: string;
  providerId: string;
  apiSurface: z.infer<typeof ApiSurfaceSchema>;
  effectiveSettings: ResolvedEffectiveSettings;
  /** Provider-ready scalar/structured request fields, excluding prompt and tool schemas. */
  requestParameters: Record<string, unknown>;
  /** Registry tool identifiers. A caller must supply matching provider tool schemas. */
  enabledTools: string[];
  toolDefinitionsRequired: boolean;
  notes: string[];
}

export type ModelCompatibilityResolution =
  | { ok: true; value: ResolvedModelConfiguration }
  | { ok: false; issues: CompatibilityIssue[] };
