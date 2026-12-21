import { z } from "zod";
import type { Analysis, CleaningLogEntry } from "@/types/dataset";
import type { StatsReport } from "./stats";
import { ruleLabels } from "./cleaner";

const number = z.number().nullable();
const cell = z.union([z.string(), z.number(), z.boolean(), z.null()]);
const metrics = z.object({ sum: number, mean: number, count: number });
const numeric = z.object({
  column: z.string(),
  count: z.number(),
  nullCount: z.number(),
  nullPercent: number,
  mean: number,
  median: number,
  mode: z.array(z.number()),
  min: number,
  max: number,
  range: number,
  variance: number,
  standardDeviation: number,
  cvPercent: number,
  p10: number,
  q1: number,
  q2: number,
  q3: number,
  p90: number,
  iqr: number,
  skewness: number,
  whiskerLow: number.optional(),
  whiskerHigh: number.optional(),
  outliers: z.object({
    lowerBound: number,
    upperBound: number,
    count: z.number(),
    values: z.array(z.object({ rowIndex: z.number(), value: z.number() })),
  }),
  histogram: z.array(
    z.object({ min: z.number(), max: z.number(), count: z.number() }),
  ),
});
const categorical = z.object({
  column: z.string(),
  count: z.number(),
  nullCount: z.number(),
  nullPercent: number,
  cardinality: z.number(),
  frequencies: z.array(
    z.object({
      value: z.union([z.string(), z.number(), z.boolean()]),
      isOther: z.boolean(),
      count: z.number(),
      relativePercent: z.number(),
      cumulativePercent: z.number(),
    }),
  ),
});
const reportSchema = z.object({
  summary: z.object({
    rowsBefore: z.number(),
    rowsAfter: z.number(),
    duplicatesRemoved: z.number(),
    cellsCleaned: z.number(),
    fillBeforePercent: number,
    fillAfterPercent: number,
  }),
  numeric: z.array(numeric),
  categorical: z.array(categorical),
  correlation: z.object({
    columns: z.array(z.string()),
    matrix: z.array(z.array(number)),
    pairCounts: z.array(z.array(z.number())),
    topPairs: z.array(
      z.object({
        firstColumn: z.string(),
        secondColumn: z.string(),
        correlation: z.number(),
        pairCount: z.number(),
        strength: z.enum(["fraca", "moderada", "forte"]),
      }),
    ),
  }),
  temporal: z.array(
    z.object({
      dateColumn: z.string(),
      granularity: z.enum(["day", "month"]),
      series: z.array(
        z.object({
          column: z.string().nullable(),
          points: z.array(
            z.object({
              period: z.string(),
              sum: number,
              mean: number,
              count: z.number(),
              movingAverage3: metrics,
            }),
          ),
          lastPeriodChangePercent: metrics,
        }),
      ),
    }),
  ),
});
const dataSchema = z
  .object({
    headers: z.array(z.string()).min(1),
    rows: z.array(z.array(cell)).max(5000),
  })
  .refine((data) =>
    data.rows.every((row) => row.length === data.headers.length),
  );
const logSchema = z.array(
  z.object({
    rule: z.string().refine((rule) => Object.hasOwn(ruleLabels, rule)),
    column: z.string(),
    changedCells: z.number(),
    removedRows: z.number(),
  }),
);
export type CleanedData = z.infer<typeof dataSchema>;

export function readAnalysis(analysis: Analysis): {
  report: StatsReport | null;
  data: CleanedData | null;
  log: CleaningLogEntry[];
} {
  const report = reportSchema.safeParse(analysis.stats_report);
  const data = dataSchema.safeParse(analysis.cleaned_data);
  const log = logSchema.safeParse(analysis.cleaning_log);
  return {
    report: report.success ? report.data : null,
    data: data.success ? data.data : null,
    log: log.success ? (log.data as CleaningLogEntry[]) : [],
  };
}
export function formatStat(
  value: number | null | undefined,
  digits = 2,
): string {
  return typeof value === "number" && Number.isFinite(value)
    ? value.toLocaleString("pt-BR", { maximumFractionDigits: digits })
    : "—";
}
export function formatPercent(value: number | null | undefined): string {
  return value == null ? "—" : formatStat(value, 1) + "%";
}
