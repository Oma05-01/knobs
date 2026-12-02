import { beforeEach, describe, expect, it } from "vitest";
import { getModelById } from "../../src/engines/model-registry";
import { useStudioStore } from "../../src/store/studio-store";

describe("shared Studio configuration store", () => {
  beforeEach(() => {
    useStudioStore.getState().reset();
  });

  it("starts with one internally consistent editable scenario", () => {
    const state = useStudioStore.getState();
    expect(state.configuration.modelId).toBe("gpt-6.2-astra");
    expect(state.configuration.apiSurface).toBe("responses");
    expect(state.configuration.inputTokensEstimate).toBe(1_200);
    expect(state.estimatedUsage.inputTokens).toBe(1_200);
    expect(state.requestsPerMonth).toBe(10_000);
  });

  it("changes model and resets provider-specific controls", () => {
    const store = useStudioStore.getState();
    store.updateConfiguration({ reasoningEffort: "high", reasoningMode: "pro", enabledTools: ["web_search"] });
    expect(useStudioStore.getState().setModel("claude-opus-5-5")).toBe(true);

    const next = useStudioStore.getState().configuration;
    expect(next.modelId).toBe("claude-opus-5-5");
    expect(next.apiSurface).toBe("messages");
    expect(next.reasoningEffort).toBeUndefined();
    expect(next.reasoningMode).toBeUndefined();
    expect(next.enabledTools).toEqual([]);
  });

  it("does not change the selected model when an unknown model is requested", () => {
    const before = useStudioStore.getState().configuration;
    expect(useStudioStore.getState().setModel("not-registered")).toBe(false);
    expect(useStudioStore.getState().configuration).toBe(before);
  });

  it("preserves usage assumptions when switching models", () => {
    useStudioStore.getState().setEstimatedUsage({ inputTokens: 2_500, outputTokens: 900 });
    useStudioStore.getState().setModel("gemini-4-argon");
    const state = useStudioStore.getState();
    expect(state.estimatedUsage.inputTokens).toBe(2_500);
    expect(state.estimatedUsage.outputTokens).toBe(900);
    expect(state.configuration.inputTokensEstimate).toBe(2_500);
  });

  it("synchronizes total input token assumptions with compatibility checks", () => {
    useStudioStore.getState().setEstimatedUsage({
      inputTokens: 1_000,
      cachedInputTokens: 500,
      cacheWriteTokens: 250,
      cacheWriteWindow: "30m",
    });
    expect(useStudioStore.getState().configuration.inputTokensEstimate).toBe(1_750);
  });

  it("clears a cache-write window when cache-write usage is reset to zero", () => {
    useStudioStore.getState().setEstimatedUsage({
      cacheWriteTokens: 100,
      cacheWriteWindow: "30m",
    });
    useStudioStore.getState().setEstimatedUsage({ cacheWriteTokens: 0 });
    expect(useStudioStore.getState().estimatedUsage.cacheWriteWindow).toBeUndefined();
  });

  it("keeps compatibility input tokens derived from usage rather than independent edits", () => {
    useStudioStore.getState().updateConfiguration({ maxOutputTokens: 4_000 });
    expect(useStudioStore.getState().configuration.inputTokensEstimate).toBe(1_200);
    useStudioStore.getState().setEstimatedUsage({ inputTokens: 3_000 });
    expect(useStudioStore.getState().configuration.inputTokensEstimate).toBe(3_000);
  });

  it("supports clearing optional reasoning values without storing empty strings", () => {
    useStudioStore.getState().setReasoningEffort("high");
    useStudioStore.getState().setReasoningEffort(undefined);
    expect(useStudioStore.getState().configuration.reasoningEffort).toBeUndefined();
  });

  it("validates positive integer monthly request volume", () => {
    expect(() => useStudioStore.getState().setRequestsPerMonth(0)).toThrow(
      "requestsPerMonth must be a positive integer",
    );
    expect(() => useStudioStore.getState().setRequestsPerMonth(1.5)).toThrow();
  });

  it("clamps output budget to the next model's registered standard limit", () => {
    useStudioStore.getState().updateConfiguration({ maxOutputTokens: 100_000 });
    useStudioStore.getState().setModel("gemini-4-carbon");
    const model = getModelById("gemini-4-carbon");
    expect(useStudioStore.getState().configuration.maxOutputTokens).toBe(model?.maxOutputTokens);
  });

  it("resets configuration, usage assumptions and volume together", () => {
    useStudioStore.getState().setModel("claude-sonnet-5-5");
    useStudioStore.getState().setEstimatedUsage({ inputTokens: 9_000, outputTokens: 4_000 });
    useStudioStore.getState().setRequestsPerMonth(500);
    useStudioStore.getState().reset();

    const state = useStudioStore.getState();
    expect(state.configuration.modelId).toBe("gpt-6.2-astra");
    expect(state.estimatedUsage.inputTokens).toBe(1_200);
    expect(state.estimatedUsage.outputTokens).toBe(600);
    expect(state.requestsPerMonth).toBe(10_000);
  });
});
