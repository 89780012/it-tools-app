export const STATISTIC_KEYS = ['count', 'sum', 'mean', 'median', 'min', 'max', 'range', 'q1', 'q3', 'iqr', 'populationVariance', 'populationStdDev', 'sampleVariance', 'sampleStdDev', 'outliers'] as const;
export type StatisticKey = typeof STATISTIC_KEYS[number];
export type StatisticsResult = Record<StatisticKey, number | null>;

export class StatisticsError extends Error {
  constructor(public code: 'empty' | 'inputLimit' | 'countLimit' | 'syntax' | 'range', public index = 0) {
    super(code); this.name = 'StatisticsError';
  }
}

/** Neumaier summation retains small terms even when large opposite values cancel. */
function sum(values: number[]) {
  let total = 0, correction = 0;
  for (const value of values) {
    const next = total + value;
    correction += Math.abs(total) >= Math.abs(value) ? (total - next) + value : (value - next) + total;
    total = next;
  }
  return total + correction;
}

export function descriptiveStatistics(input: string): StatisticsResult {
  if (input.length > 200_000) throw new StatisticsError('inputLimit');
  const tokens = input.split(/[\s,;]+/u).filter(Boolean);
  if (!tokens.length) throw new StatisticsError('empty');
  if (tokens.length > 10_000) throw new StatisticsError('countLimit');
  const values = tokens.map((token, index) => {
    if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(token)) throw new StatisticsError('syntax', index + 1);
    const value = Number(token), magnitude = Math.abs(value);
    const nonzeroMantissa = /[1-9]/.test(token.split(/[eE]/)[0]);
    if (!Number.isFinite(value) || magnitude > 1e100 || (magnitude !== 0 && magnitude < 1e-100) || (value === 0 && nonzeroMantissa)) throw new StatisticsError('range', index + 1);
    return value === 0 ? 0 : value;
  });
  // Shift before calculating the mean and residuals: datasets with a large
  // common offset retain their small variance. Magnitude/count limits bound sums.
  const n = values.length, origin = values[0], deltas = values.map(value => value - origin);
  const meanDelta = sum(deltas) / n;
  const squaredDeviations = sum(deltas.map(value => (value - meanDelta) ** 2));
  const sorted = [...values].sort((a, b) => a - b);
  const quantile = (p: number) => {
    const position = (n - 1) * p, lower = Math.floor(position), fraction = position - lower;
    return sorted[lower] + (sorted[Math.min(lower + 1, n - 1)] - sorted[lower]) * fraction;
  };
  const q1 = quantile(0.25), q3 = quantile(0.75), iqr = q3 - q1;
  const populationVariance = squaredDeviations / n, sampleVariance = n > 1 ? squaredDeviations / (n - 1) : null;
  return {
    count: n, sum: sum(values), mean: sum(values) / n, median: quantile(0.5), min: sorted[0], max: sorted[n - 1],
    range: sorted[n - 1] - sorted[0], q1, q3, iqr, populationVariance, populationStdDev: Math.sqrt(populationVariance),
    sampleVariance, sampleStdDev: sampleVariance === null ? null : Math.sqrt(sampleVariance),
    outliers: values.filter(value => value < q1 - 1.5 * iqr || value > q3 + 1.5 * iqr).length,
  };
}

/** Display at most 12 significant digits; calculations use unrounded doubles. */
export function statisticNumber(value: number): string {
  return String(Number(value.toPrecision(12)));
}
