import {
  cellKey,
  inferType,
  isMissing,
  isoDate,
  parseCurrencyBR,
} from "./audit";
import type { Cell, CleaningResult, ColumnType } from "@/types/dataset";

type NullableNumber = number | null;
type Rows = readonly (readonly Cell[])[];
type AppliedCleaning = Pick<
  CleaningResult,
  "cleanedRows" | "removedRows" | "changedCells"
>;
type NumericSeries = { name: string; values: readonly NullableNumber[] };

export type StatsSummary = {
  rowsBefore: number;
  rowsAfter: number;
  duplicatesRemoved: number;
  cellsCleaned: number;
  fillBeforePercent: NullableNumber;
  fillAfterPercent: NullableNumber;
};
export type HistogramBin = { min: number; max: number; count: number };
export type NumericStats = {
  column: string;
  count: number;
  nullCount: number;
  nullPercent: NullableNumber;
  mean: NullableNumber;
  median: NullableNumber;
  mode: number[];
  min: NullableNumber;
  max: NullableNumber;
  range: NullableNumber;
  variance: NullableNumber;
  standardDeviation: NullableNumber;
  cvPercent: NullableNumber;
  p10: NullableNumber;
  q1: NullableNumber;
  q2: NullableNumber;
  q3: NullableNumber;
  p90: NullableNumber;
  iqr: NullableNumber;
  skewness: NullableNumber;
  whiskerLow?: NullableNumber;
  whiskerHigh?: NullableNumber;
  outliers: {
    lowerBound: NullableNumber;
    upperBound: NullableNumber;
    count: number;
    values: { rowIndex: number; value: number }[];
  };
  histogram: HistogramBin[];
};
export type CategoryFrequency = {
  value: Exclude<Cell, null>;
  isOther: boolean;
  count: number;
  relativePercent: number;
  cumulativePercent: number;
};
export type CategoricalStats = {
  column: string;
  count: number;
  nullCount: number;
  nullPercent: NullableNumber;
  cardinality: number;
  frequencies: CategoryFrequency[];
};
export type CorrelationPair = {
  firstColumn: string;
  secondColumn: string;
  correlation: number;
  pairCount: number;
  strength: "fraca" | "moderada" | "forte";
};
export type CorrelationReport = {
  columns: string[];
  matrix: NullableNumber[][];
  pairCounts: number[][];
  topPairs: CorrelationPair[];
};
type TemporalMetrics = {
  sum: NullableNumber;
  mean: NullableNumber;
  count: NullableNumber;
};
export type TemporalPoint = {
  period: string;
  sum: NullableNumber;
  mean: NullableNumber;
  count: number;
  movingAverage3: TemporalMetrics;
};
export type TemporalSeries = {
  column: string | null;
  points: TemporalPoint[];
  lastPeriodChangePercent: TemporalMetrics;
};
export type TemporalReport = {
  dateColumn: string;
  granularity: "day" | "month";
  series: TemporalSeries[];
};
export type StatsReport = {
  summary: StatsSummary;
  numeric: NumericStats[];
  categorical: CategoricalStats[];
  correlation: CorrelationReport;
  temporal: TemporalReport[];
};

const isFiniteNumber = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value);
const finite = (value: number): NullableNumber =>
  Number.isFinite(value) ? value : null;
function percentage(numerator: number, denominator: number): NullableNumber {
  return denominator > 0 ? finite((numerator * 100) / denominator) : null;
}
function isPresent(value: Cell): boolean {
  return (
    !isMissing(value) && (typeof value !== "number" || isFiniteNumber(value))
  );
}

/** Matches the numeric forms accepted by the initial audit; leading-zero text remains text. */
export function parseNumericCell(value: Cell): NullableNumber {
  if (isFiniteNumber(value)) return value;
  if (typeof value !== "string" || isMissing(value)) return null;
  const currency = parseCurrencyBR(value);
  if (currency !== null) return currency;
  const text = value.trim();
  if (/^[+-]?(?:0|[1-9]\d*)(?:[.,]\d+)?$/.test(text)) {
    return finite(Number(text.replace(",", ".")));
  }
  if (/^[+-]?[1-9]\d{0,2}(?:\.\d{3})+,\d+$/.test(text)) {
    return finite(Number(text.replace(/\./g, "").replace(",", ".")));
  }
  return null;
}

function fillPercent(rows: Rows, columnCount: number): NullableNumber {
  let filled = 0;
  for (const row of rows) {
    for (let index = 0; index < columnCount; index++) {
      if (isPresent(row[index] ?? null)) filled++;
    }
  }
  return percentage(filled, rows.length * columnCount);
}

function interpolate(low: number, high: number, fraction: number): number {
  // The weighted form avoids overflowing the subtraction for opposite extreme values.
  const distance = high - low;
  return Number.isFinite(distance)
    ? low + distance * fraction
    : low * (1 - fraction) + high * fraction;
}

/** Linear interpolation on sorted values (the inclusive percentile convention). */
function percentile(
  sorted: readonly number[],
  fraction: number,
): NullableNumber {
  if (!sorted.length) return null;
  const position = (sorted.length - 1) * fraction;
  const lower = Math.floor(position);
  return finite(
    interpolate(sorted[lower], sorted[Math.ceil(position)], position - lower),
  );
}

function numericScale(values: readonly number[]): number {
  return (
    values.reduce((scale, value) => Math.max(scale, Math.abs(value)), 0) || 1
  );
}

function scaledOffset(value: number, origin: number, scale: number): number {
  const difference = value - origin;
  return Number.isFinite(difference)
    ? difference / scale
    : value / scale - origin / scale;
}

function compensatedSum(values: readonly number[]): number {
  let sum = 0;
  let correction = 0;
  for (const value of values) {
    const next = sum + value;
    correction +=
      Math.abs(sum) >= Math.abs(value)
        ? sum - next + value
        : value - next + sum;
    sum = next;
  }
  return sum + correction;
}

/** Population moments. Scaling avoids overflow; centering preserves small differences on a large baseline. */
function moments(values: readonly number[]) {
  if (!values.length) {
    return {
      mean: null,
      variance: null,
      standardDeviation: null,
      cvPercent: null,
      skewness: null,
    };
  }
  const scale = numericScale(values);
  const normalized = values.map((value) => value / scale);
  const mean = compensatedSum(normalized) / values.length;
  const offsets = values.map((value) => scaledOffset(value, values[0], scale));
  const center = compensatedSum(offsets) / values.length;
  const variance =
    offsets.reduce((sum, value) => sum + (value - center) ** 2, 0) /
    values.length;
  const deviation = Math.sqrt(variance);
  const standardDeviation = finite(deviation * scale);
  const skewness =
    deviation > 0
      ? finite(
          offsets.reduce(
            (sum, value) => sum + ((value - center) / deviation) ** 3,
            0,
          ) / values.length,
        )
      : null;
  return {
    mean: finite(mean * scale),
    variance:
      standardDeviation === null ? null : finite(standardDeviation ** 2),
    standardDeviation,
    cvPercent: mean === 0 ? null : finite((deviation / Math.abs(mean)) * 100),
    skewness,
  };
}

function modes(sorted: readonly number[]): number[] {
  const counts = new Map<number, number>();
  let maxCount = 1;
  for (const value of sorted) {
    const count = (counts.get(value) ?? 0) + 1;
    counts.set(value, count);
    maxCount = Math.max(maxCount, count);
  }
  return maxCount === 1
    ? []
    : [...counts]
        .filter(([, count]) => count === maxCount)
        .map(([value]) => value);
}

/** Sturges' bins. The last bin is closed at the upper edge; all others are half-open. */
function histogram(sorted: readonly number[]): HistogramBin[] {
  if (!sorted.length) return [];
  const min = sorted[0],
    max = sorted[sorted.length - 1];
  if (min === max) return [{ min, max, count: sorted.length }];
  const binCount = Math.ceil(Math.log2(sorted.length) + 1);
  const edges = [min];
  for (let index = 1; index < binCount; index++) {
    const edge = interpolate(min, max, index / binCount);
    if (edge > edges[edges.length - 1] && edge < max) edges.push(edge);
  }
  edges.push(max);
  const bins = edges
    .slice(1)
    .map((high, index) => ({ min: edges[index], max: high, count: 0 }));
  for (const value of sorted) {
    const index = bins.findIndex((bin) => value < bin.max);
    bins[index < 0 ? bins.length - 1 : index].count++;
  }
  return bins;
}

export function describeNumeric(
  column: string,
  cells: readonly Cell[],
): NumericStats {
  const entries = cells.flatMap((cell, rowIndex) => {
    const value = parseNumericCell(cell);
    return value === null ? [] : [{ rowIndex, value }];
  });
  const sorted = entries.map((entry) => entry.value).sort((a, b) => a - b);
  const count = sorted.length;
  const min = sorted[0] ?? null,
    max = sorted[count - 1] ?? null;
  const q1 = percentile(sorted, 0.25),
    q2 = percentile(sorted, 0.5),
    q3 = percentile(sorted, 0.75);
  const iqr = q1 === null || q3 === null ? null : finite(q3 - q1);
  const lowerBound =
    q1 === null || iqr === null ? null : finite(q1 - 1.5 * iqr);
  const upperBound =
    q3 === null || iqr === null ? null : finite(q3 + 1.5 * iqr);
  const outliers = entries.filter(
    ({ value }) =>
      (lowerBound !== null && value < lowerBound) ||
      (upperBound !== null && value > upperBound),
  );
  const inliers = sorted.filter(
    (value) =>
      (lowerBound === null || value >= lowerBound) &&
      (upperBound === null || value <= upperBound),
  );
  return {
    column,
    count,
    nullCount: cells.length - count,
    nullPercent: percentage(cells.length - count, cells.length),
    ...moments(sorted),
    median: q2,
    mode: modes(sorted),
    min,
    max,
    range: min === null || max === null ? null : finite(max - min),
    p10: percentile(sorted, 0.1),
    q1,
    q2,
    q3,
    p90: percentile(sorted, 0.9),
    iqr,
    whiskerLow: inliers[0] ?? null,
    whiskerHigh: inliers[inliers.length - 1] ?? null,
    outliers: {
      lowerBound,
      upperBound,
      count: outliers.length,
      values: outliers,
    },
    histogram: histogram(sorted),
  };
}

export function describeCategorical(
  column: string,
  cells: readonly Cell[],
): CategoricalStats {
  const groups = new Map<
    string,
    { value: Exclude<Cell, null>; count: number }
  >();
  let count = 0;
  for (const value of cells) {
    if (value === null || !isPresent(value)) continue;
    const key = cellKey(value);
    const group = groups.get(key);
    if (group) group.count++;
    else groups.set(key, { value, count: 1 });
    count++;
  }
  const ordered = [...groups.values()].sort((a, b) => b.count - a.count);
  const visible = ordered
    .slice(0, 15)
    .map((group) => ({ ...group, isOther: false }));
  if (ordered.length > 15) {
    visible.push({
      value: "Outros",
      count: ordered.slice(15).reduce((sum, group) => sum + group.count, 0),
      isOther: true,
    });
  }
  let cumulative = 0;
  const frequencies = visible.map((group) => {
    cumulative += group.count;
    return {
      ...group,
      relativePercent: (group.count / count) * 100,
      cumulativePercent: (cumulative / count) * 100,
    };
  });
  return {
    column,
    count,
    nullCount: cells.length - count,
    nullPercent: percentage(cells.length - count, cells.length),
    cardinality: groups.size,
    frequencies,
  };
}

function pearsonPair(
  left: readonly NullableNumber[],
  right: readonly NullableNumber[],
) {
  const pairs: [number, number][] = [];
  let leftScale = 0,
    rightScale = 0;
  for (let index = 0; index < Math.min(left.length, right.length); index++) {
    const x = left[index],
      y = right[index];
    if (!isFiniteNumber(x) || !isFiniteNumber(y)) continue;
    pairs.push([x, y]);
    leftScale = Math.max(leftScale, Math.abs(x));
    rightScale = Math.max(rightScale, Math.abs(y));
  }
  const pairCount = pairs.length;
  if (pairCount < 2 || leftScale === 0 || rightScale === 0)
    return { correlation: null, pairCount };
  const [originX, originY] = pairs[0];
  const normalized = pairs.map(([x, y]) => [
    scaledOffset(x, originX, leftScale),
    scaledOffset(y, originY, rightScale),
  ]);
  const meanX = normalized.reduce((sum, [x]) => sum + x, 0) / pairCount;
  const meanY = normalized.reduce((sum, [, y]) => sum + y, 0) / pairCount;
  let covariance = 0,
    varianceX = 0,
    varianceY = 0;
  for (const [x, y] of normalized) {
    const dx = x - meanX,
      dy = y - meanY;
    covariance += dx * dy;
    varianceX += dx * dx;
    varianceY += dy * dy;
  }
  const denominator = Math.sqrt(varianceX) * Math.sqrt(varianceY);
  const correlation =
    denominator > 0
      ? finite(Math.max(-1, Math.min(1, covariance / denominator)))
      : null;
  return { correlation, pairCount };
}

function strength(correlation: number): CorrelationPair["strength"] {
  const magnitude = Math.abs(correlation);
  return magnitude < 0.3 ? "fraca" : magnitude < 0.7 ? "moderada" : "forte";
}

export function pearsonCorrelation(
  series: readonly NumericSeries[],
): CorrelationReport {
  const matrix: NullableNumber[][] = series.map(() => series.map(() => null));
  const pairCounts = series.map(() => series.map(() => 0));
  const pairs: CorrelationPair[] = [];
  for (let i = 0; i < series.length; i++) {
    for (let j = i; j < series.length; j++) {
      const { correlation, pairCount } = pearsonPair(
        series[i].values,
        series[j].values,
      );
      matrix[i][j] = matrix[j][i] =
        i === j && correlation !== null ? 1 : correlation;
      pairCounts[i][j] = pairCounts[j][i] = pairCount;
      if (i !== j && correlation !== null) {
        pairs.push({
          firstColumn: series[i].name,
          secondColumn: series[j].name,
          correlation,
          pairCount,
          strength: strength(correlation),
        });
      }
    }
  }
  pairs.sort((a, b) => Math.abs(b.correlation) - Math.abs(a.correlation));
  return {
    columns: series.map((item) => item.name),
    matrix,
    pairCounts,
    topPairs: pairs.slice(0, 5),
  };
}

function average(values: readonly NullableNumber[]): NullableNumber {
  if (!values.length || !values.every(isFiniteNumber)) return null;
  const scale = numericScale(values);
  return finite(
    (compensatedSum(values.map((value) => value / scale)) / values.length) *
      scale,
  );
}

function aggregate(values: readonly number[]): {
  sum: NullableNumber;
  mean: NullableNumber;
  count: number;
} {
  if (!values.length) return { sum: null, mean: null, count: 0 };
  const scale = numericScale(values);
  const normalizedSum = compensatedSum(values.map((value) => value / scale));
  return {
    sum: finite(normalizedSum * scale),
    mean: finite((normalizedSum / values.length) * scale),
    count: values.length,
  };
}

function variation(
  current: NullableNumber,
  previous: NullableNumber,
): NullableNumber {
  if (current === null || previous === null || previous === 0) return null;
  return finite((current / Math.abs(previous) - Math.sign(previous)) * 100);
}

function temporalSeries(
  column: string | null,
  periods: { period: string; indices: number[] }[],
  values?: readonly NullableNumber[],
): TemporalSeries {
  const aggregates = periods.map(({ period, indices }) => ({
    period,
    ...(values
      ? aggregate(indices.map((index) => values[index]).filter(isFiniteNumber))
      : { sum: null, mean: null, count: indices.length }),
  }));
  const points = aggregates.map((point, index): TemporalPoint => {
    const window = index < 2 ? [] : aggregates.slice(index - 2, index + 1);
    return {
      ...point,
      movingAverage3: {
        sum: average(window.map((item) => item.sum)),
        mean: average(window.map((item) => item.mean)),
        count: average(window.map((item) => item.count)),
      },
    };
  });
  const previous = points[points.length - 2],
    last = points[points.length - 1];
  return {
    column,
    points,
    lastPeriodChangePercent: {
      sum: last && previous ? variation(last.sum, previous.sum) : null,
      mean: last && previous ? variation(last.mean, previous.mean) : null,
      count: last && previous ? variation(last.count, previous.count) : null,
    },
  };
}

/** Day for a span of at most 90 days, month otherwise. Only observed periods are aggregated. */
export function buildTemporalReport(
  dateColumn: string,
  dates: readonly Cell[],
  numericSeries: readonly NumericSeries[],
): TemporalReport {
  const parsed = dates
    .flatMap((date, index) => {
      const iso = isoDate(date);
      return iso === null ? [] : [{ iso, index }];
    })
    .sort((a, b) => a.iso.localeCompare(b.iso));
  const span = parsed.length
    ? (Date.parse(parsed[parsed.length - 1].iso) - Date.parse(parsed[0].iso)) /
      86400000
    : 0;
  const granularity = span > 90 ? "month" : "day";
  const groups = new Map<string, number[]>();
  for (const { iso, index } of parsed) {
    const key = granularity === "month" ? iso.slice(0, 7) : iso;
    const indices = groups.get(key);
    if (indices) indices.push(index);
    else groups.set(key, [index]);
  }
  const periods = [...groups].map(([period, indices]) => ({ period, indices }));
  return {
    dateColumn,
    granularity,
    series: [
      temporalSeries(null, periods),
      ...numericSeries.map((series) =>
        temporalSeries(series.name, periods, series.values),
      ),
    ],
  };
}

function columnType(cells: Cell[], original: Cell[]): ColumnType {
  // NaN/Infinity are missing for statistics, even if a caller supplies them directly.
  const valid = cells.map((value) => (isPresent(value) ? value : null));
  return valid.some((value) => value !== null)
    ? inferType(valid)
    : inferType(original.map((value) => (isPresent(value) ? value : null)));
}

/** Generates a JSON-safe report from the original data and the explicitly applied cleaning. */
export function generateStatsReport(
  headers: readonly string[],
  rawRows: Rows,
  cleaning?: AppliedCleaning | null,
): StatsReport {
  const rows = cleaning?.cleanedRows ?? rawRows;
  const columns = headers.map((name, index) => {
    const cells = rows.map((row) => row[index] ?? null);
    const original = rawRows.map((row) => row[index] ?? null);
    return { name, cells, type: columnType(cells, original) };
  });
  const numericColumns = columns.filter(
    (column) => column.type === "number" || column.type === "currency_br",
  );
  const numericSeries = numericColumns.map((column) => ({
    name: column.name,
    values: column.cells.map(parseNumericCell),
  }));
  return {
    summary: {
      rowsBefore: rawRows.length,
      rowsAfter: rows.length,
      duplicatesRemoved: cleaning?.removedRows ?? 0,
      cellsCleaned: cleaning?.changedCells ?? 0,
      fillBeforePercent: fillPercent(rawRows, headers.length),
      fillAfterPercent: fillPercent(rows, headers.length),
    },
    numeric: numericColumns.map((column) =>
      describeNumeric(column.name, column.cells),
    ),
    categorical: columns
      .filter(
        (column) =>
          column.type === "category" ||
          column.type === "text" ||
          column.type === "boolean",
      )
      .map((column) => describeCategorical(column.name, column.cells)),
    correlation: pearsonCorrelation(numericSeries),
    temporal: columns
      .filter((column) => column.type === "date")
      .map((column) =>
        buildTemporalReport(column.name, column.cells, numericSeries),
      ),
  };
}
