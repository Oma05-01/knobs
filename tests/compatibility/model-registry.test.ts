import { describe, expect, it } from "vitest";
import rawRegistry from "../../src/data/models/model-registry.json";
import rawSources from "../../src/data/sources/model-sources.json";
import {
  getModelById,
  getModelControlAvailability,
  getModelsByProvider,
  getRegisteredModels,
  parseModelRegistry,
} from "../../src/engines/model-registry";

const parsed = parseModelRegistry(rawRegistry, rawSources);

describe("model registry", () => {
  it("parses the research-backed registry and source catalogue", () => {
    expect(parsed.registry.schemaVersion).toBe(1);
    expect(parsed.registry.providers).toHaveLength(3);
    expect(getRegisteredModels()).toHaveLength(6);
  });

  it("contains two initially selected models for each provider", () => {
    expect(getModelsByProvider("openai")).toHaveLength(2);
    expect(getModelsByProvider("anthropic")).toHaveLength(2);
    expect(getModelsByProvider("google")).toHaveLength(2);
  });

  it("retrieves a model by its exact provider model id", () => {
    expect(getModelById("gpt-6.2-astra")?.displayName).toBe("GPT-6.2 Astra");
    expect(getModelById("claude-opus-5-5")?.providerId).toBe("anthropic");
    expect(getModelById("gemini-4-argon")?.providerId).toBe("google");
    expect(getModelById("made-up-model")).toBeUndefined();
  });

  it("keeps published sampling restrictions model-specific", () => {
    const openAiModel = getModelById("gpt-6.2-astra");
    const sonnetModel = getModelById("claude-sonnet-5-5");
    const googleModel = getModelById("gemini-4-carbon");

    expect(openAiModel).toBeDefined();
    expect(sonnetModel).toBeDefined();
    expect(googleModel).toBeDefined();

    expect(getModelControlAvailability(openAiModel!, "temperature").status).toBe("unsupported");
    expect(getModelControlAvailability(sonnetModel!, "topP").status).toBe("unsupported");
    expect(getModelControlAvailability(googleModel!, "temperature").status).toBe("unknown");
  });

  it("models reasoning mode separately from reasoning effort where supported", () => {
    const openAiModel = getModelById("gpt-6.2-sol");
    const claudeModel = getModelById("claude-opus-5-5");

    expect(openAiModel).toBeDefined();
    expect(claudeModel).toBeDefined();

    expect(getModelControlAvailability(openAiModel!, "reasoningMode").status).toBe("supported");
    expect(getModelControlAvailability(openAiModel!, "reasoningMode").options).toEqual([
      "standard",
      "pro",
    ]);
    expect(getModelControlAvailability(claudeModel!, "reasoningMode").status).toBe("unsupported");
  });

  it("rejects a model that references a missing evidence source", () => {
    const broken = structuredClone(rawRegistry) as {
      providers: Array<{ models: Array<{ sourceIds: string[] }> }>;
    };
    broken.providers[0].models[0].sourceIds.push("missing-source");

    expect(() => parseModelRegistry(broken, rawSources)).toThrow(
      "references missing source: missing-source",
    );
  });

  it("rejects duplicate model identifiers", () => {
    const broken = structuredClone(rawRegistry) as {
      providers: Array<{ models: Array<Record<string, unknown>> }>;
    };
    broken.providers[0].models.push({ ...broken.providers[0].models[0] });

    expect(() => parseModelRegistry(broken, rawSources)).toThrow("Duplicate model id");
  });
});
