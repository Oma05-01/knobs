import { describe, expect, it } from "vitest";
import {
  clampRotaryValue,
  rotaryRatioToValue,
  rotaryValueToRatio,
  snapRotaryValue,
} from "../../src/engines/rotary-scale";

describe("rotary scale", () => {
  it("maps the exact endpoints to the dial endpoints", () => {
    expect(rotaryValueToRatio(128, 128, 65_536)).toBe(0);
    expect(rotaryValueToRatio(65_536, 128, 65_536)).toBe(1);
    expect(rotaryRatioToValue(0, 128, 65_536)).toBe(128);
    expect(rotaryRatioToValue(1, 128, 65_536)).toBe(65_536);
  });

  it("uses logarithmic spacing for wide token ranges", () => {
    const ratio = rotaryValueToRatio(512, 128, 65_536);
    expect(ratio).toBeCloseTo(2 / 9, 8);
    expect(rotaryRatioToValue(ratio, 128, 65_536)).toBeCloseTo(512, 8);
  });

  it("round-trips linear controls", () => {
    const ratio = rotaryValueToRatio(0.75, 0, 1);
    expect(rotaryRatioToValue(ratio, 0, 1)).toBeCloseTo(0.75, 10);
  });

  it("clamps pointer ratios and values at their limits", () => {
    expect(rotaryRatioToValue(-1, 128, 1_024)).toBe(128);
    expect(rotaryRatioToValue(2, 128, 1_024)).toBe(1_024);
    expect(clampRotaryValue(9_000, 100, 500)).toBe(500);
  });

  it("snaps relative to the minimum and respects a non-aligned maximum", () => {
    expect(snapRotaryValue(387, 128, 1_000, 128)).toBe(384);
    expect(snapRotaryValue(999, 128, 1_000, 128)).toBe(1_000);
  });

  it("handles a fixed-value interval", () => {
    expect(rotaryValueToRatio(12, 12, 12)).toBe(0);
    expect(rotaryRatioToValue(0.8, 12, 12)).toBe(12);
  });

  it("rejects invalid scale definitions", () => {
    expect(() => rotaryValueToRatio(1, 10, 0)).toThrow(RangeError);
    expect(() => rotaryRatioToValue(Number.NaN, 0, 1)).toThrow(RangeError);
    expect(() => snapRotaryValue(1, 0, 10, 0)).toThrow(RangeError);
  });
});
