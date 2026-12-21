import type { EChartsOption } from "echarts";
import type {
  NumericStats,
  CategoricalStats,
  CorrelationReport,
  TemporalSeries,
} from "./stats";
import { formatStat } from "./analysis-data";

export type ChartTheme = "dark" | "light";
export type TimeMetric = "sum" | "mean" | "count";
export const metricLabels: Record<TimeMetric, string> = {
  sum: "Soma",
  mean: "Média",
  count: "Contagem",
};

function colors(theme: ChartTheme) {
  return theme === "dark"
    ? {
        text: "#E8F0EB",
        muted: "#A3B7AB",
        grid: "#33443B",
        accent: "#79D9A0",
        secondary: "#8FB6D9",
        outlier: "#F7AE70",
        negative: "#A64549",
        neutral: "#34443C",
        positive: "#27734D",
      }
    : {
        text: "#192923",
        muted: "#526A5F",
        grid: "#DCE3DF",
        accent: "#216B4C",
        secondary: "#4778A2",
        outlier: "#B65D29",
        negative: "#B6464A",
        neutral: "#EEF2EF",
        positive: "#227D52",
      };
}
function base(theme: ChartTheme): EChartsOption {
  const c = colors(theme);
  return {
    backgroundColor: "transparent",
    animation: false,
    textStyle: { color: c.text, fontFamily: "Segoe UI, Arial, sans-serif" },
    color: [c.accent, c.secondary, c.outlier],
    tooltip: { trigger: "axis", renderMode: "richText", confine: true },
    aria: { enabled: true },
    grid: { left: 12, right: 17, top: 28, bottom: 20, containLabel: true },
    legend: { textStyle: { color: c.muted }, top: 0 },
  };
}
function categoryAxis(data: string[], theme: ChartTheme, rotate = 0) {
  const c = colors(theme);
  return {
    type: "category" as const,
    data,
    axisLine: { lineStyle: { color: c.grid } },
    axisLabel: {
      color: c.muted,
      rotate,
      overflow: "truncate" as const,
      width: 100,
    },
    axisTick: { show: false },
  };
}
function valueAxis(theme: ChartTheme, extra: object = {}) {
  const c = colors(theme);
  return {
    type: "value" as const,
    axisLabel: { color: c.muted },
    splitLine: { lineStyle: { color: c.grid } },
    ...extra,
  };
}
export function numericCharts(
  stats: NumericStats,
  theme: ChartTheme,
): {
  central: EChartsOption;
  histogram: EChartsOption;
  box: EChartsOption | null;
} {
  const c = colors(theme);
  const central: EChartsOption = {
    ...base(theme),
    legend: { show: false },
    xAxis: categoryAxis(["Média", "Mediana"], theme),
    yAxis: valueAxis(theme),
    series: [
      {
        type: "bar",
        name: "Valor",
        barMaxWidth: 76,
        data: [
          {
            value: stats.mean,
            itemStyle: { color: c.accent },
            label: { formatter: formatStat(stats.mean) },
          },
          {
            value: stats.median,
            itemStyle: { color: c.secondary },
            label: { formatter: formatStat(stats.median) },
          },
        ],
        label: { show: true, position: "top", color: c.text },
      },
    ],
  };
  const binNames = stats.histogram.map((bin) => {
    const width = bin.max - bin.min;
    const digits =
      width > 0 && Number.isFinite(width)
        ? Math.min(12, Math.max(2, Math.ceil(-Math.log10(width)) + 1))
        : 2;
    const edge = (value: number) =>
      value !== 0 && Math.abs(value) < 1e-12
        ? value.toExponential(3)
        : formatStat(value, digits);
    return edge(bin.min) + " – " + edge(bin.max);
  });
  const histogram: EChartsOption = {
    ...base(theme),
    legend: { show: false },
    grid: { left: 29, right: 18, top: 20, bottom: 52, containLabel: true },
    xAxis: categoryAxis(binNames, theme, binNames.length > 5 ? 28 : 0),
    yAxis: valueAxis(theme, { minInterval: 1 }),
    series: [
      {
        type: "bar",
        name: "Frequência",
        data: stats.histogram.map((bin) => bin.count),
        barCategoryGap: "8%",
        itemStyle: { color: c.accent },
      },
    ],
  };
  // Reports saved in Etapa 3 lack observed whiskers. Use the recorded fences clipped to extrema.
  const low =
    stats.whiskerLow ??
    (stats.min === null
      ? null
      : Math.max(stats.min, stats.outliers.lowerBound ?? stats.min));
  const high =
    stats.whiskerHigh ??
    (stats.max === null
      ? null
      : Math.min(stats.max, stats.outliers.upperBound ?? stats.max));
  const boxValues = [low, stats.q1, stats.q2, stats.q3, high];
  const box: EChartsOption | null = boxValues.every((value) => value !== null)
    ? {
        ...base(theme),
        tooltip: { trigger: "item", renderMode: "richText", confine: true },
        xAxis: categoryAxis([stats.column], theme),
        yAxis: valueAxis(theme, { scale: true }),
        series: [
          {
            type: "boxplot",
            name: "Distribuição",
            data: [boxValues as number[]],
            itemStyle: {
              color: theme === "dark" ? "#294639" : "#DCEFE3",
              borderColor: c.accent,
              borderWidth: 2,
            },
          },
          {
            type: "scatter",
            name: "Outliers",
            data: stats.outliers.values.map((item) => [0, item.value]),
            symbolSize: 7,
            itemStyle: { color: c.outlier },
          },
        ],
      }
    : null;
  return { central, histogram, box };
}
export function paretoChart(
  stats: CategoricalStats,
  theme: ChartTheme,
): EChartsOption {
  const c = colors(theme);
  const labels = stats.frequencies.map((item) =>
    item.isOther ? "Outros (agrupado)" : String(item.value),
  );
  return {
    ...base(theme),
    grid: { left: 12, right: 26, top: 36, bottom: 48, containLabel: true },
    xAxis: categoryAxis(labels, theme, labels.length > 5 ? 30 : 0),
    yAxis: [
      valueAxis(theme, { name: "Contagem", minInterval: 1 }),
      valueAxis(theme, {
        min: 0,
        max: 100,
        axisLabel: { color: c.muted, formatter: "{value}%" },
        splitLine: { show: false },
      }),
    ],
    series: [
      {
        type: "bar",
        name: "Contagem",
        data: stats.frequencies.map((item) => item.count),
        itemStyle: { color: c.accent },
        barMaxWidth: 45,
      },
      {
        type: "line",
        name: "% acumulado",
        yAxisIndex: 1,
        data: stats.frequencies.map((item) => item.cumulativePercent),
        symbolSize: 6,
        itemStyle: { color: c.secondary },
        lineStyle: { width: 2 },
      },
    ],
  };
}
export function correlationChart(
  report: CorrelationReport,
  theme: ChartTheme,
): EChartsOption {
  const c = colors(theme),
    labels = report.columns;
  const data = report.matrix.flatMap((row, y) =>
    row.flatMap((value, x) =>
      value === null
        ? []
        : [
            {
              value: [x, y, Number(value.toFixed(3))],
              label: {
                color:
                  theme === "dark" || Math.abs(value) >= 0.7
                    ? "#ffffff"
                    : "#172720",
              },
            },
          ],
    ),
  );
  return {
    ...base(theme),
    legend: { show: false },
    grid: { left: 16, right: 16, top: 16, bottom: 74, containLabel: true },
    tooltip: { trigger: "item", renderMode: "richText", confine: true },
    xAxis: {
      ...categoryAxis(labels, theme, labels.length > 5 ? 32 : 0),
      splitArea: { show: true },
    },
    yAxis: {
      ...categoryAxis(labels, theme),
      inverse: true,
      splitArea: { show: true },
    },
    visualMap: {
      min: -1,
      max: 1,
      orient: "horizontal",
      left: "center",
      bottom: 2,
      calculable: true,
      textStyle: { color: c.muted },
      inRange: { color: [c.negative, c.neutral, c.positive] },
    },
    dataZoom:
      labels.length > 12
        ? [
            { type: "inside", xAxisIndex: 0, startValue: 0, endValue: 11 },
            { type: "inside", yAxisIndex: 0, startValue: 0, endValue: 11 },
          ]
        : undefined,
    series: [
      {
        type: "heatmap",
        name: "Pearson",
        data,
        label: {
          show: labels.length <= 8,
          color: theme === "dark" ? "#ffffff" : "#172720",
          formatter: "{@[2]}",
        },
        itemStyle: { borderColor: c.grid, borderWidth: 1 },
      },
    ],
  };
}
export function temporalChart(
  series: TemporalSeries,
  metric: TimeMetric,
  theme: ChartTheme,
): EChartsOption {
  const c = colors(theme);
  return {
    ...base(theme),
    grid: {
      left: 12,
      right: 16,
      top: 38,
      bottom: series.points.length > 20 ? 56 : 24,
      containLabel: true,
    },
    xAxis: categoryAxis(
      series.points.map((point) =>
        point.period.length === 10
          ? point.period.slice(8) +
            "/" +
            point.period.slice(5, 7) +
            "/" +
            point.period.slice(2, 4)
          : point.period.slice(5) + "/" + point.period.slice(0, 4),
      ),
      theme,
      series.points.length > 6 ? 27 : 0,
    ),
    yAxis: valueAxis(theme, { scale: true }),
    dataZoom:
      series.points.length > 20
        ? [
            { type: "inside" },
            {
              type: "slider",
              height: 14,
              bottom: 2,
              textStyle: { color: c.muted },
            },
          ]
        : undefined,
    series: [
      {
        type: "line",
        name: metricLabels[metric],
        data: series.points.map((point) => point[metric]),
        symbolSize: 5,
        itemStyle: { color: c.accent },
        lineStyle: { width: 2 },
        connectNulls: false,
      },
      {
        type: "line",
        name: "Média móvel (3)",
        data: series.points.map((point) => point.movingAverage3[metric]),
        symbol: "none",
        itemStyle: { color: c.secondary },
        lineStyle: { width: 2, type: "dashed" },
        connectNulls: false,
      },
    ],
  };
}
