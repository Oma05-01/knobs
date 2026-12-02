# Model Compatibility Resolver

## Purpose

The compatibility resolver converts a user-selected model configuration into a provider-specific request-parameter object. It is a pure local operation: it does not call a provider, handle API credentials, submit prompts, or synthesize tool schemas.

## Resolution rules

- The exact registered `modelId` is required. Similar names are never inferred.
- The selected API surface must be listed for that model; otherwise the model's documented recommended surface is used.
- Reasoning effort and reasoning mode are separate controls. Values must match the model's registered options.
- A sampling parameter is only emitted when the model registry marks it `supported`. `unsupported` and `unknown` controls are rejected when explicitly supplied.
- Input estimates are checked against a published `maxInputTokens` when present. Estimated input plus requested output is checked against the context window.
- Output length is checked against the normal maximum. The registered Google long-decode path requires background execution above the synchronous cap.
- Enabled tool IDs must occur in the model's registered tool list. The resolver returns IDs only; the API adapter must provide valid provider-specific tool definitions.
- OpenAI tool-enabled configurations in this registry require the Responses API.

## Provider parameter mapping

| Provider / surface | Reasoning | Output limit | Sampling |
| --- | --- | --- | --- |
| OpenAI Responses | `reasoning.effort`, optional `reasoning.mode` | `max_output_tokens` | Provider/model evidence only |
| OpenAI Chat Completions | `reasoning_effort`; reasoning mode rejected | `max_completion_tokens` | Provider/model evidence only |
| Anthropic Messages | `output_config.effort` | `max_tokens` | Provider/model evidence only |
| Google Interactions | `generation_config.thinking_level` | `generation_config.max_output_tokens` | Provider/model evidence only |

Provider documentation used for this implementation:

- OpenAI reasoning guide: https://developers.openai.com/api/docs/guides/reasoning
- OpenAI GPT-6.2 Astra model reference: https://developers.openai.com/api/docs/models/gpt-6.2-astra
- Anthropic effort guide: https://platform.claude.com/docs/en/build-with-claude/effort
- Anthropic API primer: https://platform.claude.com/docs/en/claude_api_primer
- Google Gemini Interactions API reference: https://docs.cloud.google.com/gemini-enterprise-agent-platform/reference/models/interactions-api
- Google Gemini 4 Argon guide: https://docs.cloud.google.com/gemini-enterprise-agent-platform/models/guides/gemini-4-argon

## Important boundaries

- Token estimates are validation inputs only and are not sent to providers.
- A model's configured reasoning effort is not a measured reasoning-token count.
- A compatible request shape is not proof that an account, region, endpoint, or preview feature is enabled.
- Tool IDs are not tool definitions. A future provider adapter must validate and serialize tool schemas separately.
- No API key, prompt, user data, or network request is handled by this module.
- Provider parameter ranges must be added from verified model-specific evidence before enabling newly supported sampling controls.

## Usage

```ts
import { resolveModelCompatibility } from "@/engines/model-compatibility";

const result = resolveModelCompatibility({
  modelId: "gpt-6.2-astra",
  reasoningEffort: "high",
  reasoningMode: "pro",
  maxOutputTokens: 8000,
});

if (!result.ok) {
  // Display result.issues in the configuration UI.
} else {
  // Pass result.value to a future provider adapter.
}
```
