import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { test } from "node:test";

// Node can strip TypeScript types; resolve the app's extensionless imports for these tests.
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (
      context.parentURL?.endsWith(".ts") &&
      /^\.\.?\/[\w/-]+$/.test(specifier)
    ) {
      return nextResolve(specifier + ".ts", context);
    }
    return nextResolve(specifier, context);
  },
});
const {
  generateStatsReport,
  describeNumeric,
  describeCategorical,
  pearsonCorrelation,
  buildTemporalReport,
} = await import("../src/lib/stats.ts");

const close = (actual, expected, tolerance = 1e-10) =>
  assert.ok(
    Math.abs(actual - expected) <= tolerance,
    `${actual} != ${expected}`,
  );

test("summary uses original and actually applied cleaning, without mutating inputs", () => {
  const headers = ["Valor", "Cidade"];
  const raw = [
    [1, "SP"],
    [1, "SP"],
    [null, "N/A"],
    [3, "RJ"],
  ];
  const cleaned = [
    [1, "SP"],
    [2, "N/A"],
    [3, "RJ"],
  ];
  const before = JSON.stringify(raw);
  const result = generateStatsReport(headers, raw, {
    cleanedRows: cleaned,
    removedRows: 1,
    changedCells: 1,
  });
  assert.deepEqual(result.summary, {
    rowsBefore: 4,
    rowsAfter: 3,
    duplicatesRemoved: 1,
    cellsCleaned: 1,
    fillBeforePercent: 75,
    fillAfterPercent: (100 * 5) / 6,
  });
  assert.equal(JSON.stringify(raw), before);
  assert.equal(result.numeric[0].count, 3);
  assert.equal(result.numeric[0].mean, 2);
});

test("descriptive statistics, percentiles, histogram and multiple modes", () => {
  const result = describeNumeric("X", [
    1,
    2,
    2,
    3,
    4,
    100,
    null,
    NaN,
    Infinity,
    "N/A",
  ]);
  assert.equal(result.count, 6);
  assert.equal(result.nullCount, 4);
  assert.equal(result.nullPercent, 40);
  close(result.mean, 112 / 6);
  assert.equal(result.median, 2.5);
  assert.deepEqual(result.mode, [2]);
  assert.equal(result.min, 1);
  assert.equal(result.max, 100);
  assert.equal(result.range, 99);
  close(
    result.variance,
    [1, 2, 2, 3, 4, 100].reduce((sum, n) => sum + (n - 112 / 6) ** 2, 0) / 6,
  );
  close(result.standardDeviation, Math.sqrt(result.variance));
  close(
    result.cvPercent,
    (result.standardDeviation / Math.abs(result.mean)) * 100,
  );
  assert.equal(result.p10, 1.5);
  assert.equal(result.q1, 2);
  assert.equal(result.q2, 2.5);
  assert.equal(result.q3, 3.75);
  assert.equal(result.p90, 52);
  assert.equal(result.iqr, 1.75);
  assert.ok(result.skewness > 0);
  assert.deepEqual(result.outliers, {
    lowerBound: -0.625,
    upperBound: 6.375,
    count: 1,
    values: [{ rowIndex: 5, value: 100 }],
  });
  assert.equal(
    result.histogram.reduce((sum, bin) => sum + bin.count, 0),
    result.count,
  );
  assert.deepEqual(describeNumeric("X", [1, 1, 2, 2, 3]).mode, [1, 2]);
  assert.deepEqual(describeNumeric("X", [1, 2, 3]).mode, []);
});

test("single, empty, constant, zero mean and extreme data have no non-finite JSON numbers", () => {
  const empty = describeNumeric("X", [null, "N/I", NaN, Infinity]);
  assert.equal(empty.count, 0);
  assert.equal(empty.mean, null);
  assert.equal(empty.nullPercent, 100);
  assert.equal(empty.variance, null);
  assert.deepEqual(empty.histogram, []);
  const single = describeNumeric("X", [5]);
  assert.equal(single.variance, 0);
  assert.equal(single.skewness, null);
  assert.equal(single.histogram[0].count, 1);
  assert.equal(describeNumeric("X", [-1, 1]).cvPercent, null);
  assert.equal(describeNumeric("X", [7, 7, 7]).standardDeviation, 0);
  assert.equal(
    describeNumeric("X", ["R$ 1.250,50", "1.000,25", "12,25"]).mean,
    (1250.5 + 1000.25 + 12.25) / 3,
  );
  const huge = describeNumeric("X", [-Number.MAX_VALUE, Number.MAX_VALUE]);
  function finite(value) {
    if (typeof value === "number") assert.ok(Number.isFinite(value));
    if (value && typeof value === "object")
      Object.values(value).forEach(finite);
  }
  finite(huge);
  assert.equal(huge.range, null);
  assert.equal(
    huge.histogram.reduce((sum, b) => sum + b.count, 0),
    2,
  );
});

test("categorical frequencies use valid denominator, group top 15 plus Outros", () => {
  const values = [
    ...Array.from({ length: 17 }, (_, i) => "Categoria " + i),
    "Categoria 0",
    "Categoria 0",
    null,
    "N/A",
  ];
  const result = describeCategorical("C", values);
  assert.equal(result.count, 19);
  assert.equal(result.nullCount, 2);
  assert.equal(result.cardinality, 17);
  assert.equal(result.frequencies.length, 16);
  assert.equal(result.frequencies[0].count, 3);
  close(result.frequencies[0].relativePercent, (3 / 19) * 100);
  assert.deepEqual(result.frequencies.at(-1), {
    value: "Outros",
    isOther: true,
    count: 2,
    relativePercent: (2 / 19) * 100,
    cumulativePercent: 100,
  });
});

test("Pearson uses pairwise valid values, constant columns return null and strongest pairs rank first", () => {
  const report = pearsonCorrelation([
    { name: "X", values: [1, 2, 3, 4, null] },
    { name: "Y", values: [2, 4, 6, 8, 10] },
    { name: "Z", values: [4, 3, 2, 1, 0] },
    { name: "Const", values: [3, 3, 3, 3, 3] },
  ]);
  close(report.matrix[0][1], 1);
  close(report.matrix[0][2], -1);
  assert.equal(report.matrix[0][3], null);
  assert.equal(report.matrix[3][3], null);
  assert.equal(report.pairCounts[0][1], 4);
  assert.equal(report.topPairs.length, 3);
  assert.ok(report.topPairs.every((pair) => pair.strength === "forte"));
});

test("small variations on a large numeric baseline retain their precision", () => {
  const values = [1e15, 1e15 + 1, 1e15 + 2];
  const report = describeNumeric("X", values);
  close(report.variance, 2 / 3);
  close(report.skewness, 0);
  close(
    pearsonCorrelation([
      { name: "X", values },
      { name: "Y", values: [2e15, 2e15 + 2, 2e15 + 4] },
    ]).matrix[0][1],
    1,
  );
});

test("correlation classifies moderate and weak coefficients and returns at most five pairs", () => {
  const x = [-2, -1, 0, 1, 2];
  const y = [-1, 2, 0, -2, 1];
  const mixed = x.map((value, index) => value + Math.sqrt(3) * y[index]);
  const report = pearsonCorrelation([
    { name: "X", values: x },
    { name: "Y", values: y },
    { name: "M", values: mixed },
  ]);
  close(report.matrix[0][1], 0);
  close(report.matrix[0][2], 0.5);
  assert.equal(
    report.topPairs.find(
      (pair) => pair.firstColumn === "X" && pair.secondColumn === "Y",
    ).strength,
    "fraca",
  );
  assert.equal(
    report.topPairs.find(
      (pair) => pair.firstColumn === "X" && pair.secondColumn === "M",
    ).strength,
    "moderada",
  );
  assert.equal(
    pearsonCorrelation(
      Array.from({ length: 5 }, (_, index) => ({
        name: String(index),
        values: x,
      })),
    ).topPairs.length,
    5,
  );
});

test("empty reports and a zero previous temporal metric have defined null behavior", () => {
  const empty = generateStatsReport([], []);
  assert.equal(empty.summary.fillBeforePercent, null);
  assert.equal(empty.summary.fillAfterPercent, null);
  assert.deepEqual(empty.correlation.matrix, []);
  const series = buildTemporalReport(
    "Data",
    ["2025-01-01", "2025-01-02"],
    [{ name: "X", values: [0, 2] }],
  ).series[1];
  assert.equal(series.lastPeriodChangePercent.sum, null);
  assert.equal(series.lastPeriodChangePercent.mean, null);
  assert.equal(series.lastPeriodChangePercent.count, 0);
  const missing = buildTemporalReport(
    "Data",
    ["2025-01-01", "2025-01-02"],
    [{ name: "X", values: [null, 2] }],
  ).series[1];
  assert.equal(missing.points[0].sum, null);
  assert.equal(missing.points[0].mean, null);
  assert.equal(missing.points[0].count, 0);
});

test("temporal groups chronologically, uses valid numeric counts, three observed periods and change", () => {
  const dates = [
    "03/01/2025",
    "2025-01-01",
    "02/01/2025",
    "2025-01-01",
    "invalid",
    "2025-01-03",
  ];
  const result = buildTemporalReport("Data", dates, [
    { name: "Valor", values: [8, 2, 4, 2, 999, null] },
  ]);
  assert.equal(result.granularity, "day");
  const metric = result.series.find((series) => series.column === "Valor");
  assert.deepEqual(
    metric.points.map((point) => [
      point.period,
      point.sum,
      point.mean,
      point.count,
    ]),
    [
      ["2025-01-01", 4, 2, 2],
      ["2025-01-02", 4, 4, 1],
      ["2025-01-03", 8, 8, 1],
    ],
  );
  assert.equal(metric.points[0].movingAverage3.sum, null);
  close(metric.points[2].movingAverage3.sum, 16 / 3);
  close(metric.points[2].movingAverage3.mean, 14 / 3);
  close(metric.points[2].movingAverage3.count, 4 / 3);
  close(metric.lastPeriodChangePercent.sum, 100);
  close(metric.lastPeriodChangePercent.mean, 100);
  assert.equal(metric.lastPeriodChangePercent.count, 0);
  const counts = result.series.find((series) => series.column === null);
  assert.deepEqual(
    counts.points.map((point) => point.count),
    [2, 1, 2],
  );
  const monthly = buildTemporalReport(
    "Data",
    ["2025-01-01", "2025-06-02", "2025-06-03"],
    [],
  );
  assert.equal(monthly.granularity, "month");
  assert.deepEqual(
    monthly.series[0].points.map((point) => [point.period, point.count]),
    [
      ["2025-01", 1],
      ["2025-06", 2],
    ],
  );
});
