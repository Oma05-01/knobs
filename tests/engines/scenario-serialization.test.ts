import { describe, expect, it } from "vitest";
import {
  MAX_SCENARIO_LENGTH,
  STUDIO_SCENARIO_QUERY_PARAM,
  buildStudioShareUrl,
  decodeStudioScenario,
  encodeStudioScenario,
  readStudioScenarioFromUrl,
} from "../../src/engines/scenario-serialization";
import { useStudioStore } from "../../src/store/studio-store";

const validConfiguration = {
  modelId: "gpt-6.2-astra",
  apiSurface: "responses" as const,
  maxOutputTokens: 8_000,
  reasoningEffort: "high",
  reasoningMode: "pro",
  enabledTools: ["web_search"],
  backgroundExecution: false,
  inputTokensEstimate: 42_000,
};

function encodeRawJson(value: unknown): string {
  return btoa(JSON.stringify(value))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

describe("shareable Studio scenario serialization", () => {
  it("round-trips a compatible model configuration", () => {
    const encoded = encodeStudioScenario(validConfiguration);
    const decoded = decodeStudioScenario(encoded);

    expect(decoded.ok).toBe(true);
    if (!decoded.ok) return;
    expect(decoded.scenario.schemaVersion).toBe(1);
    expect(decoded.scenario.configuration).toMatchObject({
      modelId: "gpt-6.2-astra",
      reasoningEffort: "high",
      reasoningMode: "pro",
      enabledTools: ["web_search"],
    });
  });

  it("never serializes transient input token estimates", () => {
    const decoded = decodeStudioScenario(encodeStudioScenario(validConfiguration));
    expect(decoded.ok).toBe(true);
    if (!decoded.ok) return;
    expect("inputTokensEstimate" in decoded.scenario.configuration).toBe(false);
  });

  it("preserves unrelated query parameters and URL fragments", () => {
    const url = buildStudioShareUrl(
      "https://knobs.example/studio?tab=cost#controls",
      validConfiguration,
    );
    const parsed = new URL(url);
    expect(parsed.searchParams.get("tab")).toBe("cost");
    expect(parsed.hash).toBe("#controls");
    expect(parsed.searchParams.has(STUDIO_SCENARIO_QUERY_PARAM)).toBe(true);
    expect(readStudioScenarioFromUrl(url).ok).toBe(true);
  });

  it("replaces an existing scenario instead of appending duplicates", () => {
    const first = buildStudioShareUrl(
      "https://knobs.example/studio?scenario=old&view=wide",
      validConfiguration,
    );
    const parsed = new URL(first);
    expect(parsed.searchParams.getAll(STUDIO_SCENARIO_QUERY_PARAM)).toHaveLength(1);
    expect(readStudioScenarioFromUrl(first).ok).toBe(true);
  });

  it("returns a specific result when the scenario parameter is missing", () => {
    const result = readStudioScenarioFromUrl("https://knobs.example/studio?tab=cost");
    expect(result).toMatchObject({ ok: false, code: "missing_scenario" });
  });

  it("rejects invalid base64url characters", () => {
    expect(decodeStudioScenario("not valid!?")).toMatchObject({
      ok: false,
      code: "invalid_encoding",
    });
  });

  it("rejects oversized scenario payloads before decoding", () => {
    expect(decodeStudioScenario("a".repeat(MAX_SCENARIO_LENGTH + 1))).toMatchObject({
      ok: false,
      code: "scenario_too_large",
    });
  });

  it("rejects unsupported schema versions and unknown payload fields", () => {
    expect(decodeStudioScenario(encodeRawJson({ schemaVersion: 2, configuration: validConfiguration })))
      .toMatchObject({ ok: false, code: "invalid_payload" });
    expect(decodeStudioScenario(encodeRawJson({
      schemaVersion: 1,
      configuration: { ...validConfiguration, unexpected: true },
    }))).toMatchObject({ ok: false, code: "invalid_payload" });
  });

  it("rejects configurations that do not match registered model controls", () => {
    const result = decodeStudioScenario(encodeRawJson({
      schemaVersion: 1,
      configuration: {
        modelId: "gpt-6.2-astra",
        temperature: 0.7,
      },
    }));
    expect(result).toMatchObject({ ok: false, code: "incompatible_configuration" });
  });

  it("rejects malformed URLs", () => {
    expect(readStudioScenarioFromUrl("not a url")).toMatchObject({
      ok: false,
      code: "invalid_payload",
    });
  });

  it("rejects encoding an incompatible local configuration", () => {
    expect(() => encodeStudioScenario({
      modelId: "gpt-6.2-astra",
      temperature: 0.7,
    } as never)).toThrow(/incompatible model configuration/);
  });
});
