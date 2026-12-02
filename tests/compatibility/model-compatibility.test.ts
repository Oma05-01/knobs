import { describe, expect, it } from "vitest";
import { resolveModelCompatibility } from "../../src/engines/model-compatibility";

describe("model compatibility resolver", () => {
  it("uses the model's recommended API surface when none is selected", () => {
    const result = resolveModelCompatibility({ modelId: "claude-opus-5-5" });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.apiSurface).toBe("messages");
    expect(result.value.requestParameters).toEqual({ model: "claude-opus-5-5" });
  });

  it("compiles OpenAI Responses reasoning effort and mode independently", () => {
    const result = resolveModelCompatibility({
      modelId: "gpt-6.2-astra",
      reasoningEffort: "high",
      reasoningMode: "pro",
      maxOutputTokens: 8000,
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.requestParameters).toEqual({
      model: "gpt-6.2-astra",
      max_output_tokens: 8000,
      reasoning: { effort: "high", mode: "pro" },
    });
  });

  it("maps OpenAI reasoning effort to the Chat Completions field", () => {
    const result = resolveModelCompatibility({
      modelId: "gpt-6.2-sol",
      apiSurface: "chat_completions",
      reasoningEffort: "medium",
      maxOutputTokens: 2000,
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.requestParameters).toEqual({
      model: "gpt-6.2-sol",
      max_completion_tokens: 2000,
      reasoning_effort: "medium",
    });
  });

  it("rejects OpenAI reasoning mode on Chat Completions", () => {
    const result = resolveModelCompatibility({
      modelId: "gpt-6.2-astra",
      apiSurface: "chat_completions",
      reasoningMode: "pro",
    });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.issues.some((issue) => issue.field === "reasoningMode")).toBe(true);
  });

  it("rejects unsupported sampling controls instead of sending them", () => {
    const result = resolveModelCompatibility({
      modelId: "gpt-6.2-astra",
      temperature: 0.5,
    });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.issues[0].code).toBe("unsupported_control");
  });

  it("rejects unverified sampling controls instead of guessing", () => {
    const result = resolveModelCompatibility({
      modelId: "gemini-4-carbon",
      temperature: 0.5,
    });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.issues[0].code).toBe("unverified_control");
  });

  it("compiles Anthropic effort and max token fields", () => {
    const result = resolveModelCompatibility({
      modelId: "claude-sonnet-5-5",
      reasoningEffort: "xhigh",
      maxOutputTokens: 16000,
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.requestParameters).toEqual({
      model: "claude-sonnet-5-5",
      max_tokens: 16000,
      output_config: { effort: "xhigh" },
    });
  });

  it("compiles Google thinking level using Interactions generation_config", () => {
    const result = resolveModelCompatibility({
      modelId: "gemini-4-argon",
      reasoningEffort: "high",
      maxOutputTokens: 12000,
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.requestParameters).toEqual({
      model: "gemini-4-argon",
      generation_config: {
        max_output_tokens: 12000,
        thinking_level: "high",
      },
    });
  });

  it("rejects a reasoning level not listed for the model", () => {
    const result = resolveModelCompatibility({
      modelId: "gemini-4-argon",
      reasoningEffort: "xhigh",
    });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.issues[0].code).toBe("invalid_control_value");
  });

  it("rejects an unsupported API surface", () => {
    const result = resolveModelCompatibility({
      modelId: "claude-opus-5-5",
      apiSurface: "responses",
    });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.issues.some((issue) => issue.code === "unsupported_api_surface")).toBe(true);
  });

  it("enforces model input and context limits", () => {
    const inputLimit = resolveModelCompatibility({
      modelId: "gpt-6.2-astra",
      inputTokensEstimate: 923000,
    });
    expect(inputLimit.ok).toBe(false);
    if (inputLimit.ok) return;
    expect(inputLimit.issues.some((issue) => issue.code === "input_limit_exceeded")).toBe(true);

    const contextLimit = resolveModelCompatibility({
      modelId: "gemini-4-argon",
      inputTokensEstimate: 1040000,
      maxOutputTokens: 10000,
    });
    expect(contextLimit.ok).toBe(false);
    if (contextLimit.ok) return;
    expect(contextLimit.issues.some((issue) => issue.code === "context_window_exceeded")).toBe(true);
  });

  it("requires background execution for Google long decode above the synchronous cap", () => {
    const blocked = resolveModelCompatibility({
      modelId: "gemini-4-carbon",
      maxOutputTokens: 70000,
    });
    expect(blocked.ok).toBe(false);
    if (!blocked.ok) {
      expect(blocked.issues.some((issue) => issue.code === "background_execution_required")).toBe(true);
    }

    const allowed = resolveModelCompatibility({
      modelId: "gemini-4-carbon",
      maxOutputTokens: 70000,
      backgroundExecution: true,
    });
    expect(allowed.ok).toBe(true);
    if (allowed.ok) expect(allowed.value.requestParameters.background).toBe(true);
  });

  it("rejects background execution where it is not registered", () => {
    const result = resolveModelCompatibility({
      modelId: "gpt-6.2-astra",
      backgroundExecution: true,
    });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.issues.some((issue) => issue.code === "background_execution_unsupported")).toBe(true);
  });

  it("validates model tools and requires schemas to be supplied separately", () => {
    const valid = resolveModelCompatibility({
      modelId: "gpt-6.2-astra",
      enabledTools: ["web_search", "file_search"],
    });
    expect(valid.ok).toBe(true);
    if (valid.ok) {
      expect(valid.value.enabledTools).toEqual(["web_search", "file_search"]);
      expect(valid.value.toolDefinitionsRequired).toBe(true);
      expect("tools" in valid.value.requestParameters).toBe(false);
    }

    const invalid = resolveModelCompatibility({
      modelId: "gpt-6.2-astra",
      enabledTools: ["made_up_tool"],
    });
    expect(invalid.ok).toBe(false);
  });

  it("requires Responses API for the registered OpenAI tool workflow", () => {
    const result = resolveModelCompatibility({
      modelId: "gpt-6.2-astra",
      apiSurface: "chat_completions",
      enabledTools: ["web_search"],
    });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.issues.some((issue) => issue.code === "tools_require_responses_api")).toBe(true);
  });

  it("rejects unknown models and malformed input", () => {
    const unknown = resolveModelCompatibility({ modelId: "not-a-model" });
    expect(unknown.ok).toBe(false);
    if (!unknown.ok) expect(unknown.issues[0].code).toBe("unknown_model");

    const malformed = resolveModelCompatibility({ modelId: "gpt-6.2-astra", temperature: "warm" });
    expect(malformed.ok).toBe(false);
    if (!malformed.ok) expect(malformed.issues[0].code).toBe("invalid_configuration");
  });
});
