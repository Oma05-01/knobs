export interface ProportionInterval {
  estimate: number;
  lower: number;
  upper: number;
  confidenceLevel: number;
  method: "wilson_score";
}

export interface LatencySummary {
  count: number;
  p50: number;
  p95: number;
  method: "linear_interpolation";
}

function assertFiniteNumber(value: number, name: string): void {
  if (!Number.isFinite(value)) {
    throw new RangeError(`${name} must be a finite number.`);
  }
}

/**
 * Wilson score interval for a binomial proportion.
 * This is preferred to the simple Wald interval, especially for small samples
 * or proportions close to 0 or 1.
 */
export function calculateWilsonInterval(
  successes: number,
  trials: number,
  confidenceLevel = 0.95,
): ProportionInterval {
  if (!Number.isInteger(successes) || successes < 0) {
    throw new RangeError("successes must be a non-negative integer.");
  }
  if (!Number.isInteger(trials) || trials <= 0) {
    throw new RangeError("trials must be a positive integer.");
  }
  if (successes > trials) {
    throw new RangeError("successes cannot exceed trials.");
  }
  if (!(confidenceLevel > 0 && confidenceLevel < 1)) {
    throw new RangeError("confidenceLevel must be between 0 and 1.");
  }

  // Normal quantiles for the confidence levels commonly used by Knobs.
  // The 95% default is exact to the precision needed for displayed estimates.
  const zByConfidence: Record<number, number> = {
    0.9: 1.6448536269514722,
    0.95: 1.959963984540054,
    0.99: 2.5758293035489004,
  };
  const z = zByConfidence[confidenceLevel];
  if (z === undefined) {
    throw new RangeError("Supported confidence levels are 0.90, 0.95 and 0.99.");
  }

  const n = trials;
  const p = successes / n;
  const zSquared = z * z;
  const denominator = 1 + zSquared / n;
  const center = (p + zSquared / (2 * n)) / denominator;
  const margin = (z / denominator)
    * Math.sqrt((p * (1 - p) / n) + (zSquared / (4 * n * n)));

  const rawLower = center - margin;
  const rawUpper = center + margin;

  return {
    estimate: p,
    lower: successes === 0
      ? 0
      : Math.max(0, Math.min(1, rawLower)),
    upper: successes === trials
      ? 1
      : Math.max(0, Math.min(1, rawUpper)),
    confidenceLevel,
    method: "wilson_score",
  };
}

/**
 * Unbiased pass@k estimator used in code-generation evaluation.
 * n is the number of sampled completions for one task; c is the number
 * passing the task's scorer. Aggregate per-task estimates across tasks.
 */
export function calculatePassAtK(n: number, c: number, k: number): number {
  if (!Number.isInteger(n) || n <= 0) {
    throw new RangeError("n must be a positive integer.");
  }
  if (!Number.isInteger(c) || c < 0 || c > n) {
    throw new RangeError("c must be an integer between 0 and n.");
  }
  if (!Number.isInteger(k) || k <= 0 || k > n) {
    throw new RangeError("k must be an integer between 1 and n.");
  }
  if (n - c < k) return 1;

  let probabilityAllKFail = 1;
  for (let denominator = n - c + 1; denominator <= n; denominator += 1) {
    probabilityAllKFail *= 1 - k / denominator;
  }
  return Math.min(1, Math.max(0, 1 - probabilityAllKFail));
}

/** Returns null when there are no successful tasks; avoids infinite values. */
export function calculateCostPerSuccessfulTask(
  totalCostUsd: number,
  successfulTasks: number,
): number | null {
  assertFiniteNumber(totalCostUsd, "totalCostUsd");
  if (totalCostUsd < 0) {
    throw new RangeError("totalCostUsd cannot be negative.");
  }
  if (!Number.isInteger(successfulTasks) || successfulTasks < 0) {
    throw new RangeError("successfulTasks must be a non-negative integer.");
  }
  if (successfulTasks === 0) return null;
  return totalCostUsd / successfulTasks;
}

/**
 * Quantile using linear interpolation at position (n - 1) * p.
 * Values must represent comparable measurements from the same timing method.
 */
export function calculateLatencySummary(values: number[]): LatencySummary {
  if (values.length === 0) {
    throw new RangeError("At least one latency observation is required.");
  }
  for (const value of values) {
    assertFiniteNumber(value, "latency observation");
    if (value < 0) throw new RangeError("Latency observations cannot be negative.");
  }

  const sorted = [...values].sort((a, b) => a - b);
  const quantile = (p: number): number => {
    const position = (sorted.length - 1) * p;
    const lowerIndex = Math.floor(position);
    const upperIndex = Math.ceil(position);
    const fraction = position - lowerIndex;
    return sorted[lowerIndex] + (sorted[upperIndex] - sorted[lowerIndex]) * fraction;
  };

  return {
    count: sorted.length,
    p50: quantile(0.5),
    p95: quantile(0.95),
    method: "linear_interpolation",
  };
}

/** Difference in success rate for task-matched configurations (B minus A). */
export function calculatePairedSuccessDelta(
  configurationASuccesses: boolean[],
  configurationBSuccesses: boolean[],
): number {
  if (configurationASuccesses.length === 0) {
    throw new RangeError("At least one paired task is required.");
  }
  if (configurationASuccesses.length !== configurationBSuccesses.length) {
    throw new RangeError("Paired result arrays must have equal lengths.");
  }

  const mean = (values: boolean[]) =>
    values.reduce((sum, value) => sum + (value ? 1 : 0), 0) / values.length;

  return mean(configurationBSuccesses) - mean(configurationASuccesses);
}

export interface PairedDifferenceInterval {
  estimate: number;
  lower: number;
  upper: number;
  confidenceLevel: number;
  method: "paired_bootstrap_by_task";
  taskCount: number;
  resamples: number;
  seed: number;
}

function createSeededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state += 0x6d2b79f5;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

function interpolatedQuantile(sortedValues: number[], probability: number): number {
  const position = (sortedValues.length - 1) * probability;
  const lowerIndex = Math.floor(position);
  const upperIndex = Math.ceil(position);
  const fraction = position - lowerIndex;
  return sortedValues[lowerIndex]
    + (sortedValues[upperIndex] - sortedValues[lowerIndex]) * fraction;
}

/**
 * Percentile paired-bootstrap interval for the difference in binary success
 * rates (configuration B minus A). Resampling occurs over matched task IDs,
 * preserving the pairing. Treat small-pilot intervals as exploratory.
 */
export function calculatePairedBootstrapInterval(
  configurationASuccesses: boolean[],
  configurationBSuccesses: boolean[],
  options: { confidenceLevel?: number; resamples?: number; seed?: number } = {},
): PairedDifferenceInterval {
  if (configurationASuccesses.length < 2) {
    throw new RangeError("At least two paired tasks are required for bootstrap estimation.");
  }
  if (configurationASuccesses.length !== configurationBSuccesses.length) {
    throw new RangeError("Paired result arrays must have equal lengths.");
  }

  const confidenceLevel = options.confidenceLevel ?? 0.95;
  const resamples = options.resamples ?? 10000;
  const seed = options.seed ?? 20261202;

  if (!(confidenceLevel > 0 && confidenceLevel < 1)) {
    throw new RangeError("confidenceLevel must be between 0 and 1.");
  }
  if (!Number.isInteger(resamples) || resamples < 1000) {
    throw new RangeError("resamples must be an integer of at least 1000.");
  }
  if (!Number.isInteger(seed) || seed < 0) {
    throw new RangeError("seed must be a non-negative integer.");
  }

  const taskCount = configurationASuccesses.length;
  const estimate = calculatePairedSuccessDelta(
    configurationASuccesses,
    configurationBSuccesses,
  );
  const random = createSeededRandom(seed);
  const bootstrapEstimates = new Array<number>(resamples);

  for (let replicate = 0; replicate < resamples; replicate += 1) {
    let differenceSum = 0;
    for (let draw = 0; draw < taskCount; draw += 1) {
      const sampledIndex = Math.floor(random() * taskCount);
      differenceSum += Number(configurationBSuccesses[sampledIndex])
        - Number(configurationASuccesses[sampledIndex]);
    }
    bootstrapEstimates[replicate] = differenceSum / taskCount;
  }

  bootstrapEstimates.sort((a, b) => a - b);
  const tailProbability = (1 - confidenceLevel) / 2;

  return {
    estimate,
    lower: interpolatedQuantile(bootstrapEstimates, tailProbability),
    upper: interpolatedQuantile(bootstrapEstimates, 1 - tailProbability),
    confidenceLevel,
    method: "paired_bootstrap_by_task",
    taskCount,
    resamples,
    seed,
  };
}
