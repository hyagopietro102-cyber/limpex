"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { useTheme } from "next-themes";
import {
  ArrowLeft,
  BarChart3,
  ChartNoAxesCombined,
  Download,
  FileSpreadsheet,
  Filter,
  History,
  Layers3,
  LoaderCircle,
  TrendingUp,
} from "lucide-react";
import { EChart } from "./echart";
import { formatPercent, formatStat, readAnalysis } from "@/lib/analysis-data";
import {
  correlationChart,
  metricLabels,
  numericCharts,
  paretoChart,
  temporalChart,
  type ChartTheme,
  type TimeMetric,
} from "@/lib/chart-options";
import { ruleLabels } from "@/lib/cleaner";
import type { Analysis, CleaningLogEntry } from "@/types/dataset";
import type {
  CategoricalStats,
  CorrelationReport,
  NumericStats,
  StatsReport,
  TemporalReport,
} from "@/lib/stats";
import type { ExportFormat } from "@/lib/exports";

function EmptyChart({ message }: { message: string }) {
  return (
    <div className="chart-empty">
      <BarChart3 size={26} />
      <p>{message}</p>
    </div>
  );
}
function SectionHead({
  title,
  description,
  controls,
}: {
  title: string;
  description: string;
  controls?: React.ReactNode;
}) {
  return (
    <div className="section-heading dashboard-section-heading">
      <div>
        <h2>{title}</h2>
        <p>{description}</p>
      </div>
      {controls}
    </div>
  );
}
function ChartCard({
  title,
  children,
  subtitle,
}: {
  title: string;
  children: React.ReactNode;
  subtitle?: string;
}) {
  return (
    <div className="chart-card">
      <div className="chart-card-title">
        <h3>{title}</h3>
        {subtitle && <small>{subtitle}</small>}
      </div>
      {children}
    </div>
  );
}
function NumericExplorer({
  columns,
  theme,
}: {
  columns: NumericStats[];
  theme: ChartTheme;
}) {
  const [selected, setSelected] = useState(0);
  const stats = columns[selected] ?? columns[0];
  const options = useMemo(
    () => (stats ? numericCharts(stats, theme) : null),
    [stats, theme],
  );
  return (
    <section className="panel dashboard-section">
      <SectionHead
        title="Explorador numérico"
        description="Tendência central, distribuição e valores atípicos."
        controls={
          columns.length > 0 && (
            <label className="dashboard-control">
              Coluna numérica
              <select
                aria-label="Coluna numérica"
                value={selected}
                onChange={(e) => setSelected(Number(e.target.value))}
              >
                {columns.map((col, index) => (
                  <option key={index} value={index}>
                    {col.column}
                  </option>
                ))}
              </select>
            </label>
          )
        }
      />
      {stats && options ? (
        <>
          <div className="stat-strip">
            <div>
              <small>Valores válidos</small>
              <strong>{formatStat(stats.count, 0)}</strong>
            </div>
            <div>
              <small>Média</small>
              <strong>{formatStat(stats.mean)}</strong>
            </div>
            <div>
              <small>Mediana</small>
              <strong>{formatStat(stats.median)}</strong>
            </div>
            <div>
              <small>Desvio padrão</small>
              <strong>{formatStat(stats.standardDeviation)}</strong>
            </div>
            <div>
              <small>Outliers</small>
              <strong>{formatStat(stats.outliers.count, 0)}</strong>
            </div>
          </div>
          <div className="chart-grid three">
            <ChartCard title="Média vs. mediana">
              {stats.count ? (
                <EChart label="Média versus mediana" option={options.central} />
              ) : (
                <EmptyChart message="Nenhum valor numérico válido." />
              )}
            </ChartCard>
            <ChartCard
              title="Histograma"
              subtitle={stats.histogram.length + " intervalos"}
            >
              {stats.histogram.length ? (
                <EChart
                  label="Histograma de frequência"
                  option={options.histogram}
                />
              ) : (
                <EmptyChart message="Nenhum intervalo disponível." />
              )}
            </ChartCard>
            <ChartCard
              title="Boxplot e outliers"
              subtitle={
                stats.whiskerLow === undefined
                  ? "Limites estimados (relatório anterior)"
                  : undefined
              }
            >
              {options.box ? (
                <EChart label="Boxplot e outliers" option={options.box} />
              ) : (
                <EmptyChart message="Dados insuficientes para calcular os quartis." />
              )}
            </ChartCard>
          </div>
          <details className="stat-details">
            <summary>Estatísticas completas de {stats.column}</summary>
            <div className="detail-grid">
              {[
                ["Nulos", formatStat(stats.nullCount, 0)],
                ["Nulos (%)", formatPercent(stats.nullPercent)],
                [
                  "Moda",
                  stats.mode.length
                    ? stats.mode.map((n) => formatStat(n)).join(", ")
                    : "—",
                ],
                ["Mínimo", formatStat(stats.min)],
                ["Máximo", formatStat(stats.max)],
                ["Amplitude", formatStat(stats.range)],
                ["Variância", formatStat(stats.variance)],
                ["CV", formatPercent(stats.cvPercent)],
                ["P10", formatStat(stats.p10)],
                ["Q1", formatStat(stats.q1)],
                ["Q2", formatStat(stats.q2)],
                ["Q3", formatStat(stats.q3)],
                ["P90", formatStat(stats.p90)],
                ["IQR", formatStat(stats.iqr)],
                ["Assimetria", formatStat(stats.skewness)],
                ["Limite inferior", formatStat(stats.outliers.lowerBound)],
                ["Limite superior", formatStat(stats.outliers.upperBound)],
              ].map(([label, value]) => (
                <div key={label}>
                  <small>{label}</small>
                  <strong>{value}</strong>
                </div>
              ))}
            </div>
          </details>
        </>
      ) : (
        <EmptyChart message="Nenhuma coluna numérica identificada nesta análise." />
      )}
    </section>
  );
}
function CategoricalExplorer({
  columns,
  theme,
}: {
  columns: CategoricalStats[];
  theme: ChartTheme;
}) {
  const [selected, setSelected] = useState(0);
  const stats = columns[selected] ?? columns[0];
  const option = useMemo(
    () => (stats ? paretoChart(stats, theme) : null),
    [stats, theme],
  );
  return (
    <section className="panel dashboard-section">
      <SectionHead
        title="Explorador categórico"
        description="Frequências e curva de Pareto."
        controls={
          columns.length > 0 && (
            <label className="dashboard-control">
              Coluna categórica
              <select
                aria-label="Coluna categórica"
                value={selected}
                onChange={(e) => setSelected(Number(e.target.value))}
              >
                {columns.map((col, index) => (
                  <option key={index} value={index}>
                    {col.column}
                  </option>
                ))}
              </select>
            </label>
          )
        }
      />
      {stats && option ? (
        <>
          <div className="stat-strip compact">
            <div>
              <small>Categorias distintas</small>
              <strong>{formatStat(stats.cardinality, 0)}</strong>
            </div>
            <div>
              <small>Valores válidos</small>
              <strong>{formatStat(stats.count, 0)}</strong>
            </div>
            <div>
              <small>Nulos</small>
              <strong>{formatPercent(stats.nullPercent)}</strong>
            </div>
          </div>
          {stats.frequencies.length ? (
            <ChartCard title="Pareto" subtitle="Top 15 categorias + Outros">
              <EChart label="Gráfico de Pareto" option={option} height={330} />
            </ChartCard>
          ) : (
            <EmptyChart message="Nenhuma categoria com valores válidos." />
          )}
          <details className="stat-details">
            <summary>Ver frequências</summary>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Categoria</th>
                    <th>Contagem</th>
                    <th>Relativo</th>
                    <th>Acumulado</th>
                  </tr>
                </thead>
                <tbody>
                  {stats.frequencies.map((item, i) => (
                    <tr key={i}>
                      <td>
                        {item.isOther
                          ? "Outros (agrupado)"
                          : String(item.value)}
                      </td>
                      <td>{formatStat(item.count, 0)}</td>
                      <td>{formatPercent(item.relativePercent)}</td>
                      <td>{formatPercent(item.cumulativePercent)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        </>
      ) : (
        <EmptyChart message="Nenhuma coluna categórica identificada." />
      )}
    </section>
  );
}
function CorrelationExplorer({
  report,
  theme,
}: {
  report: CorrelationReport;
  theme: ChartTheme;
}) {
  const option = useMemo(
    () => correlationChart(report, theme),
    [report, theme],
  );
  return (
    <section className="panel dashboard-section">
      <SectionHead
        title="Correlação"
        description="Coeficientes de Pearson entre colunas numéricas."
      />
      {report.columns.length >= 2 && report.topPairs.length > 0 ? (
        <>
          <ChartCard title="Matriz de correlação" subtitle="−1 a +1">
            <EChart
              label="Heatmap de correlação de Pearson"
              option={option}
              height={Math.min(
                560,
                Math.max(330, report.columns.length * 26 + 110),
              )}
            />
          </ChartCard>
          <div className="correlation-pairs">
            <h3>Top 5 pares</h3>
            {report.topPairs.map((item, i) => (
              <div className="correlation-row" key={i}>
                <div>
                  <strong>
                    {item.firstColumn} × {item.secondColumn}
                  </strong>
                  <small>
                    {item.pairCount} pares válidos · {item.strength}
                  </small>
                </div>
                <span
                  className={
                    "correlation-value " +
                    (item.correlation < 0 ? "negative" : "")
                  }
                >
                  {item.correlation > 0 ? "+" : ""}
                  {formatStat(item.correlation, 3)}
                </span>
              </div>
            ))}
          </div>
        </>
      ) : (
        <EmptyChart message="São necessárias duas colunas numéricas com variância e pares válidos." />
      )}
    </section>
  );
}
function TemporalExplorer({
  reports,
  theme,
}: {
  reports: TemporalReport[];
  theme: ChartTheme;
}) {
  const [dateIndex, setDateIndex] = useState(0);
  const [seriesIndex, setSeriesIndex] = useState(0);
  const [metric, setMetric] = useState<TimeMetric>("sum");
  const report = reports[dateIndex] ?? reports[0];
  const series = report?.series[seriesIndex] ?? report?.series[0];
  const actualMetric = series?.column === null ? "count" : metric;
  const option = useMemo(
    () => (series ? temporalChart(series, actualMetric, theme) : null),
    [series, actualMetric, theme],
  );
  return (
    <section className="panel dashboard-section">
      <SectionHead
        title="Série temporal"
        description="Evolução por período e média móvel de três períodos."
      />
      {report && series && option ? (
        <>
          <div className="temporal-controls">
            <label className="dashboard-control">
              Coluna de data
              <select
                aria-label="Coluna de data"
                value={dateIndex}
                onChange={(e) => {
                  setDateIndex(Number(e.target.value));
                  setSeriesIndex(0);
                }}
              >
                {reports.map((item, index) => (
                  <option key={index} value={index}>
                    {item.dateColumn}
                  </option>
                ))}
              </select>
            </label>
            <label className="dashboard-control">
              Indicador
              <select
                aria-label="Indicador temporal"
                value={seriesIndex}
                onChange={(e) => setSeriesIndex(Number(e.target.value))}
              >
                {report.series.map((item, index) => (
                  <option key={index} value={index}>
                    {item.column ?? "Quantidade de linhas"}
                  </option>
                ))}
              </select>
            </label>
            <label className="dashboard-control">
              Agregação
              <select
                aria-label="Agregação temporal"
                value={actualMetric}
                disabled={series.column === null}
                onChange={(e) => setMetric(e.target.value as TimeMetric)}
              >
                {(series.column === null
                  ? ["count"]
                  : ["sum", "mean", "count"]
                ).map((key) => (
                  <option key={key} value={key}>
                    {metricLabels[key as TimeMetric]}
                  </option>
                ))}
              </select>
            </label>
            <div className="temporal-summary">
              <small>Variação do último período</small>
              <strong>
                {formatPercent(series.lastPeriodChangePercent[actualMetric])}
              </strong>
            </div>
          </div>
          {series.points.length ? (
            <ChartCard
              title={
                metricLabels[actualMetric] +
                " por " +
                (report.granularity === "day" ? "dia" : "mês")
              }
              subtitle={series.points.length + " períodos observados"}
            >
              <EChart
                label="Série temporal e média móvel"
                option={option}
                height={335}
              />
            </ChartCard>
          ) : (
            <EmptyChart message="Nenhuma data válida disponível." />
          )}
        </>
      ) : (
        <EmptyChart message="Nenhuma coluna de data identificada nesta análise." />
      )}
    </section>
  );
}
function CleaningLog({ log }: { log: CleaningLogEntry[] }) {
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState("");
  const rules = [...new Set(log.map((entry) => entry.rule))];
  const filtered = log.filter(
    (entry) =>
      (!kind || entry.rule === kind) &&
      [ruleLabels[entry.rule], entry.column].some((value) =>
        value
          .toLocaleLowerCase("pt-BR")
          .includes(query.toLocaleLowerCase("pt-BR")),
      ),
  );
  return (
    <section className="panel dashboard-section">
      <SectionHead
        title="Log de auditoria e limpeza"
        description={log.length + " registros de transformação"}
        controls={
          log.length > 0 && (
            <div className="log-controls">
              <label className="search">
                <Filter size={16} />
                <input
                  aria-label="Filtrar log"
                  placeholder="Buscar regra ou coluna"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
              </label>
              <select
                aria-label="Filtrar por regra"
                value={kind}
                onChange={(e) => setKind(e.target.value)}
              >
                <option value="">Todas as regras</option>
                {rules.map((rule) => (
                  <option key={rule} value={rule}>
                    {ruleLabels[rule]}
                  </option>
                ))}
              </select>
            </div>
          )
        }
      />
      {filtered.length ? (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Regra</th>
                <th>Coluna</th>
                <th>Células alteradas</th>
                <th>Linhas removidas</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((entry, index) => (
                <tr key={index}>
                  <td>{ruleLabels[entry.rule]}</td>
                  <td>{entry.column}</td>
                  <td>{formatStat(entry.changedCells, 0)}</td>
                  <td>{formatStat(entry.removedRows, 0)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="table-empty">
          {log.length
            ? "Nenhum registro corresponde ao filtro."
            : "Nenhuma regra de limpeza foi aplicada."}
        </div>
      )}
    </section>
  );
}
function Metrics({
  report,
  analysis,
}: {
  report: StatsReport | null;
  analysis: Analysis;
}) {
  const summary = report?.summary;
  return (
    <div className="dashboard-kpis">
      <div className="panel dashboard-kpi">
        <span>
          <FileSpreadsheet size={16} /> Linhas
        </span>
        <strong>
          {formatStat(summary?.rowsAfter ?? analysis.row_count, 0)}
        </strong>
        <small>
          {formatStat(summary?.rowsBefore ?? analysis.row_count, 0)} antes da
          limpeza
        </small>
      </div>
      <div className="panel dashboard-kpi">
        <span>
          <Layers3 size={16} /> Duplicatas removidas
        </span>
        <strong>{formatStat(summary?.duplicatesRemoved, 0)}</strong>
        <small>Linhas repetidas excluídas</small>
      </div>
      <div className="panel dashboard-kpi">
        <span>
          <ChartNoAxesCombined size={16} /> Células limpas
        </span>
        <strong>{formatStat(summary?.cellsCleaned, 0)}</strong>
        <small>{analysis.column_count} colunas na planilha</small>
      </div>
      <div className="panel dashboard-kpi quality-kpi">
        <span>
          <TrendingUp size={16} /> Preenchimento
        </span>
        <strong>{formatPercent(summary?.fillAfterPercent)}</strong>
        <small>
          {formatPercent(summary?.fillBeforePercent)} antes da limpeza
        </small>
        {summary?.fillAfterPercent != null && (
          <div className="quality-meter" aria-hidden="true">
            <i style={{ width: summary.fillAfterPercent + "%" }} />
          </div>
        )}
      </div>
    </div>
  );
}
export function AnalysisDashboard({ analysis }: { analysis: Analysis }) {
  const { resolvedTheme } = useTheme();
  const theme: ChartTheme = resolvedTheme === "light" ? "light" : "dark";
  const { report, data, log } = useMemo(
    () => readAnalysis(analysis),
    [analysis],
  );
  const [exporting, setExporting] = useState<ExportFormat | null>(null);
  const [error, setError] = useState("");
  async function download(format: ExportFormat) {
    if (exporting) return;
    setExporting(format);
    setError("");
    try {
      const { exportAnalysis } = await import("@/lib/exports");
      await exportAnalysis({ analysis, report, data, log }, format, theme);
    } catch (error) {
      setError(
        error instanceof Error ? error.message : "Não foi possível exportar.",
      );
    } finally {
      setExporting(null);
    }
  }
  return (
    <div className="analysis-dashboard">
      <Link href="/analises" className="dashboard-back">
        <ArrowLeft size={16} /> Histórico de análises
      </Link>
      <div className="dashboard-heading">
        <div>
          <div className="dashboard-eyebrow">Relatório estatístico</div>
          <h1>{analysis.filename}</h1>
          <p>
            {new Date(analysis.created_at).toLocaleDateString("pt-BR")} ·{" "}
            {analysis.column_count} colunas ·{" "}
            {report ? "Análise concluída" : "Registro anterior"}
          </p>
        </div>
        <div className="export-bar" aria-label="Exportar análise">
          {(["xlsx", "csv", "json", "html"] as const).map((format) => (
            <button
              key={format}
              className={format === "xlsx" ? "primary" : "secondary"}
              disabled={!!exporting || (format === "csv" && !data)}
              onClick={() => void download(format)}
              aria-label={"Exportar " + format.toUpperCase()}
            >
              {exporting === format ? (
                <LoaderCircle className="spin" size={15} />
              ) : (
                <Download size={15} />
              )}{" "}
              {format.toUpperCase()}
            </button>
          ))}
        </div>
      </div>
      {error && (
        <p role="alert" className="error panel">
          {error}
        </p>
      )}
      {!data && (
        <p className="dashboard-notice">
          Esta análise foi salva antes da persistência das planilhas
          resultantes. Os relatórios disponíveis podem ser exportados. Para
          obter os dados em CSV, importe e salve a planilha novamente.
        </p>
      )}
      <Metrics report={report} analysis={analysis} />
      {report ? (
        <>
          <NumericExplorer columns={report.numeric} theme={theme} />
          <div className="dashboard-split">
            <CategoricalExplorer columns={report.categorical} theme={theme} />
            <CorrelationExplorer report={report.correlation} theme={theme} />
          </div>
          <TemporalExplorer reports={report.temporal} theme={theme} />
        </>
      ) : (
        <section className="panel dashboard-section">
          <div className="empty">
            <History size={28} />
            <h2>Relatório estatístico indisponível</h2>
            <p>Esta importação foi criada antes do motor estatístico.</p>
            <Link href="/" className="primary">
              Nova análise
            </Link>
          </div>
        </section>
      )}
      <CleaningLog log={log} />
    </div>
  );
}
