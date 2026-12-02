import { beforeEach, describe, expect, it } from "vitest";
import { useStudioStore } from "../../src/store/studio-store";

describe("shared Studio configuration restoration", () => {
  beforeEach(() => {
    useStudioStore.getState().reset();
  });

  it("applies a compatible configuration without overwriting local workload assumptions", () => {
    useStudioStore.getState().setEstimatedUsage({ inputTokens: 3_000, outputTokens: 900 });
    useStudioStore.getState().setRequestsPerMonth(25_000);

    const result = useStudioStore.getState().applySharedConfiguration({
      modelId: "claude-opus-5-5",
      apiSurface: "messages",
      maxOutputTokens: 4_000,
      reasoningEffort: "high",
      enabledTools: ["tool_use"],
      backgroundExecution: false,
    });

    expect(result.ok).toBe(true);
    const state = useStudioStore.getState();
    expect(state.configuration.modelId).toBe("claude-opus-5-5");
    expect(state.configuration.inputTokensEstimate).toBe(3_000);
    expect(state.estimatedUsage.inputTokens).toBe(3_000);
    expect(state.estimatedUsage.outputTokens).toBe(900);
    expect(state.requestsPerMonth).toBe(25_000);
  });

  it("does not change current state when shared settings are incompatible", () => {
    const before = useStudioStore.getState();
    const result = before.applySharedConfiguration({
      modelId: "gpt-6.2-astra",
      temperature: 0.6,
    });

    expect(result.ok).toBe(false);
    expect(useStudioStore.getState().configuration).toEqual(before.configuration);
  });

  it("does not apply a share configuration that exceeds the recipient's current context budget", () => {
    useStudioStore.getState().setEstimatedUsage({ inputTokens: 1_040_000 });
    const before = useStudioStore.getState().configuration;
    const result = useStudioStore.getState().applySharedConfiguration({
      modelId: "gemini-4-argon",
      apiSurface: "interactions",
      maxOutputTokens: 20_000,
    });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.issues.some((issue) => issue.code === "context_window_exceeded")).toBe(true);
    }
    expect(useStudioStore.getState().configuration).toEqual(before);
  });

  it("rejects malformed input without changing the selected model", () => {
    const before = useStudioStore.getState().configuration;
    const result = useStudioStore.getState().applySharedConfiguration({
      modelId: "gpt-6.2-astra",
      unexpected: "value",
    });

    expect(result.ok).toBe(false);
    expect(useStudioStore.getState().configuration).toEqual(before);
  });

  it("preserves the current configuration if the shared model identifier is unknown", () => {
    const before = useStudioStore.getState().configuration;
    const result = useStudioStore.getState().applySharedConfiguration({
      modelId: "unregistered-model",
    });

    expect(result.ok).toBe(false);
    expect(useStudioStore.getState().configuration).toEqual(before);
  });
});
