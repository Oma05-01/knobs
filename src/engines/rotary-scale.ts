/** Clamp a numeric control value to its declared interval. */
export function clampRotaryValue(value: number, min: number, max: number): number {
  if (![value, min, max].every(Number.isFinite) || max < min) {
    throw new RangeError("Rotary scale values must be finite and max must be greater than or equal to min.");
  }
  return Math.min(max, Math.max(min, value));
}

/**
 * Convert a value to a 0..1 dial position. Large positive ranges use a
 * logarithmic throw so the lower end remains precise and the full range is
 * still reachable with a reasonable pointer movement.
 */
export function rotaryValueToRatio(value: number, min: number, max: number): number {
  clampRotaryValue(value, min, max);
  if (max === min) return 0;
  const safeValue = clampRotaryValue(value, min, max);
  if (min > 0 && max / min >= 24) {
    return Math.min(1, Math.max(0, Math.log(safeValue / min) / Math.log(max / min)));
  }
  return (safeValue - min) / (max - min);
}

/** Convert a normalized dial position back to its numeric value. */
export function rotaryRatioToValue(ratio: number, min: number, max: number): number {
  if (![ratio, min, max].every(Number.isFinite) || max < min) {
    throw new RangeError("Rotary ratio and bounds must be finite and max must be greater than or equal to min.");
  }
  const safeRatio = Math.min(1, Math.max(0, ratio));
  if (max === min) return min;
  if (min > 0 && max / min >= 24) {
    return min * Math.pow(max / min, safeRatio);
  }
  return min + (max - min) * safeRatio;
}

/** Snap a dial value to its step grid without escaping the declared bounds. */
export function snapRotaryValue(value: number, min: number, max: number, step: number): number {
  if (!Number.isFinite(step) || step <= 0) {
    throw new RangeError("Rotary step must be a positive finite number.");
  }
  clampRotaryValue(value, min, max);
  return clampRotaryValue(min + Math.round((value - min) / step) * step, min, max);
}
