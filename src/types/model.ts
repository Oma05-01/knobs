import { z } from "zod";

export const ProviderIdSchema = z.enum(["openai", "anthropic", "google"]);
export type ProviderId = z.infer<typeof ProviderIdSchema>;

export const ApiSurfaceSchema = z.enum([
  "responses",
  "chat_completions",
  "messages",
  "interactions",
]);

export const EvidenceStatusSchema = z.enum([
  "supported",
  "unsupported",
  "unknown",
]);

export const ParameterEvidenceSchema = z.object({
  status: EvidenceStatusSchema,
  sourceIds: z.array(z.string()).default([]),
  notes: z.array(z.string()).default([]),
});

export const ReasoningConfigurationSchema = z.object({
  type: z.enum(["effort", "thinking_level"]),
  requestPath: z.string().min(1),
  levels: z.array(z.string()).min(1),
  defaultLevel: z.string().nullable(),
  modeRequestPath: z.string().optional(),
  modes: z.array(z.string()).optional(),
  defaultMode: z.string().nullable().optional(),
  thinkingBehavior: z.enum([
    "adaptive_reasoning",
    "adaptive_always_on",
    "adaptive_on_by_default",
    "thinking_level_controlled",
  ]),
  notes: z.array(z.string()).default([]),
});

export const SamplingConfigurationSchema = z.object({
  temperature: ParameterEvidenceSchema,
  topP: ParameterEvidenceSchema,
  topK: ParameterEvidenceSchema,
});

export const ModelDefinitionSchema = z.object({
  id: z.string().min(1),
  displayName: z.string().min(1),
  lifecycle: z.enum(["active", "preview", "deprecated", "retired"]),
  apiSurfaces: z.array(ApiSurfaceSchema).min(1),
  contextWindowTokens: z.number().int().positive(),
  maxInputTokens: z.number().int().positive().nullable(),
  maxOutputTokens: z.number().int().positive(),
  longDecodeMaxOutputTokens: z.number().int().positive().optional(),
  inputModalities: z.array(z.enum(["text", "image", "audio", "video", "pdf"])).min(1),
  outputModalities: z.array(z.enum(["text", "image", "audio", "video"])).min(1),
  reasoning: ReasoningConfigurationSchema,
  sampling: SamplingConfigurationSchema,
  tools: z.array(z.string()),
  caching: z.enum(["none", "implicit", "explicit", "implicit_and_explicit", "unknown"]),
  pricingKey: z.string().min(1),
  sourceIds: z.array(z.string()).min(1),
  notes: z.array(z.string()).default([]),
});

export const ProviderDefinitionSchema = z.object({
  id: ProviderIdSchema,
  displayName: z.string().min(1),
  documentationUrl: z.string().url(),
  recommendedApiSurface: ApiSurfaceSchema,
  models: z.array(ModelDefinitionSchema).min(1),
});

export const ModelRegistrySchema = z.object({
  schemaVersion: z.literal(1),
  snapshotDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  providers: z.array(ProviderDefinitionSchema).min(1),
});

export const ModelSourceSchema = z.object({
  id: z.string().min(1),
  providerId: ProviderIdSchema,
  sourceType: z.enum([
    "model_catalog",
    "model_reference",
    "reasoning_reference",
    "migration_reference",
    "pricing_reference",
  ]),
  title: z.string().min(1),
  url: z.string().url(),
  verifiedAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  notes: z.string().optional(),
});

export const ModelSourceCatalogSchema = z.array(ModelSourceSchema);

export type ModelDefinition = z.infer<typeof ModelDefinitionSchema>;
export type ProviderDefinition = z.infer<typeof ProviderDefinitionSchema>;
export type ModelRegistry = z.infer<typeof ModelRegistrySchema>;
export type ModelSource = z.infer<typeof ModelSourceSchema>;
export type ParameterEvidence = z.infer<typeof ParameterEvidenceSchema>;
export type RegisteredModel = ModelDefinition & {
  providerId: ProviderId;
  providerName: string;
  recommendedApiSurface: z.infer<typeof ApiSurfaceSchema>;
};

export type ModelControlId =
  | "reasoningEffort"
  | "reasoningMode"
  | "temperature"
  | "topP"
  | "topK";

export interface ModelControlAvailability {
  id: ModelControlId;
  status: z.infer<typeof EvidenceStatusSchema>;
  requestPath?: string;
  options?: string[];
  explanation: string;
  sourceIds: string[];
}
