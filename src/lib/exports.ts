import type { Analysis, Cell, CleaningLogEntry } from "@/types/dataset";
import type { StatsReport } from "./stats";
import type { CleanedData } from "./analysis-data";
import { formatPercent, formatStat } from "./analysis-data";
import { ruleLabels } from "./cleaner";
import {
  correlationChart,
  metricLabels,
  numericCharts,
  paretoChart,
  temporalChart,
  type ChartTheme,
  type TimeMetric,
} from "./chart-options";
import type { EChartsOption } from "echarts";

export type ExportSource = {
  analysis: Analysis;
  report: StatsReport | null;
  data: CleanedData | null;
  log: CleaningLogEntry[];
};
export type ExportFormat = "xlsx" | "csv" | "json" | "html";
type SheetRows = Cell[][];
export type ExportSheet = { name: string; rows: SheetRows };

function numericRows(report: StatsReport | null): SheetRows {
  const rows: SheetRows = [
    [
      "Coluna",
      "Contagem",
      "Nulos",
      "Nulos (%)",
      "Média",
      "Mediana",
      "Moda",
      "Mínimo",
      "Máximo",
      "Amplitude",
      "Variância",
      "Desvio padrão",
      "CV (%)",
      "P10",
      "Q1",
      "Q2",
      "Q3",
      "P90",
      "IQR",
      "Assimetria",
      "Limite inferior",
      "Limite superior",
      "Outliers",
    ],
  ];
  for (const n of report?.numeric ?? [])
    rows.push([
      n.column,
      n.count,
      n.nullCount,
      n.nullPercent,
      n.mean,
      n.median,
      n.mode.join(", "),
      n.min,
      n.max,
      n.range,
      n.variance,
      n.standardDeviation,
      n.cvPercent,
      n.p10,
      n.q1,
      n.q2,
      n.q3,
      n.p90,
      n.iqr,
      n.skewness,
      n.outliers.lowerBound,
      n.outliers.upperBound,
      n.outliers.count,
    ]);
  rows.push([], ["Histograma"], ["Coluna", "Início", "Fim", "Contagem"]);
  for (const n of report?.numeric ?? [])
    for (const bin of n.histogram)
      rows.push([n.column, bin.min, bin.max, bin.count]);
  rows.push([], ["Outliers"], ["Coluna", "Linha resultante", "Valor"]);
  for (const n of report?.numeric ?? [])
    for (const entry of n.outliers.values)
      rows.push([n.column, entry.rowIndex + 1, entry.value]);
  return rows;
}
function categoricalRows(report: StatsReport | null): SheetRows {
  const rows: SheetRows = [
    [
      "Coluna",
      "Categoria",
      "Contagem",
      "Relativo (%)",
      "Acumulado (%)",
      "Cardinalidade",
      "Nulos",
      "Agrupado",
    ],
  ];
  for (const cat of report?.categorical ?? []) {
    if (!cat.frequencies.length)
      rows.push([
        cat.column,
        null,
        0,
        null,
        null,
        cat.cardinality,
        cat.nullCount,
        false,
      ]);
    for (const item of cat.frequencies)
      rows.push([
        cat.column,
        item.value,
        item.count,
        item.relativePercent,
        item.cumulativePercent,
        cat.cardinality,
        cat.nullCount,
        item.isOther,
      ]);
  }
  return rows;
}
function correlationRows(report: StatsReport | null): SheetRows {
  const correlation = report?.correlation;
  const rows: SheetRows = [["Pearson", ...(correlation?.columns ?? [])]];
  for (const [i, column] of (correlation?.columns ?? []).entries())
    rows.push([column, ...(correlation?.matrix[i] ?? [])]);
  rows.push(
    [],
    ["Top 5 pares"],
    ["Coluna 1", "Coluna 2", "Pearson", "Pares válidos", "Classificação"],
  );
  for (const pair of correlation?.topPairs ?? [])
    rows.push([
      pair.firstColumn,
      pair.secondColumn,
      pair.correlation,
      pair.pairCount,
      pair.strength,
    ]);
  return rows;
}
function logRows(source: ExportSource): SheetRows {
  const summary = source.report?.summary;
  const rows: SheetRows = [
    ["Arquivo", source.analysis.filename],
    ["Data", source.analysis.created_at],
    ["Linhas antes", summary?.rowsBefore ?? source.analysis.row_count],
    ["Linhas depois", summary?.rowsAfter ?? null],
    ["Duplicatas removidas", summary?.duplicatesRemoved ?? null],
    ["Células limpas", summary?.cellsCleaned ?? null],
    ["Preenchimento antes (%)", summary?.fillBeforePercent ?? null],
    ["Preenchimento depois (%)", summary?.fillAfterPercent ?? null],
    [],
    ["Regra", "Coluna", "Células alteradas", "Linhas removidas"],
  ];
  for (const entry of source.log)
    rows.push([
      ruleLabels[entry.rule],
      entry.column,
      entry.changedCells,
      entry.removedRows,
    ]);
  return rows;
}
export function createExportSheets(source: ExportSource): ExportSheet[] {
  return [
    {
      name: "Dados_Limpos",
      rows: source.data
        ? [source.data.headers, ...source.data.rows]
        : [["Dados indisponíveis nesta análise anterior à Etapa 4."]],
    },
    { name: "Resumo_Numerico", rows: numericRows(source.report) },
    { name: "Resumo_Categorico", rows: categoricalRows(source.report) },
    { name: "Correlacoes", rows: correlationRows(source.report) },
    { name: "Log_Auditoria", rows: logRows(source) },
  ];
}
export async function createXlsx(source: ExportSource): Promise<ArrayBuffer> {
  const XLSX = await import("xlsx");
  const workbook = XLSX.utils.book_new();
  for (const sheet of createExportSheets(source)) {
    const worksheet = XLSX.utils.aoa_to_sheet(sheet.rows);
    XLSX.utils.book_append_sheet(workbook, worksheet, sheet.name);
  }
  return XLSX.write(workbook, {
    bookType: "xlsx",
    type: "array",
    compression: true,
  }) as ArrayBuffer;
}
export async function createCsv(data: CleanedData): Promise<string> {
  const Papa = (await import("papaparse")).default;
  return (
    "\uFEFF" +
    Papa.unparse([data.headers, ...data.rows], {
      delimiter: ";",
      escapeFormulae: /^[\s]*[=+\-@]|^[\t\r]/,
    })
  );
}
export function createJson(source: ExportSource): string {
  const { analysis, report, data, log } = source;
  return JSON.stringify(
    {
      id: analysis.id,
      filename: analysis.filename,
      created_at: analysis.created_at,
      audit_summary: analysis.audit_summary,
      stats_report: report,
      cleaning_log: log,
      cleaned_data: data,
    },
    null,
    2,
  );
}
type ChartPair = { title: string; dark: EChartsOption; light: EChartsOption };
type ChartChoice = { label: string; charts: ChartPair[] };
type ChartGroup = { title: string; choices: ChartChoice[] };
function pair(
  title: string,
  build: (theme: ChartTheme) => EChartsOption | null,
): ChartPair[] {
  const dark = build("dark"),
    light = build("light");
  return dark && light ? [{ title, dark, light }] : [];
}
function htmlChartGroups(report: StatsReport | null): ChartGroup[] {
  if (!report) return [];
  const groups: ChartGroup[] = [];
  if (report.numeric.length)
    groups.push({
      title: "Explorador numérico",
      choices: report.numeric.map((n) => ({
        label: n.column,
        charts: [
          ...pair(
            "Média vs. mediana",
            (theme) => numericCharts(n, theme).central,
          ),
          ...pair("Histograma", (theme) => numericCharts(n, theme).histogram),
          ...pair("Boxplot e outliers", (theme) => numericCharts(n, theme).box),
        ],
      })),
    });
  if (report.categorical.length)
    groups.push({
      title: "Pareto categórico",
      choices: report.categorical.map((n) => ({
        label: n.column,
        charts: pair("Frequências e % acumulado", (theme) =>
          paretoChart(n, theme),
        ),
      })),
    });
  if (report.correlation.columns.length >= 2)
    groups.push({
      title: "Correlação de Pearson",
      choices: [
        {
          label: "Matriz de correlação",
          charts: pair("Heatmap", (theme) =>
            correlationChart(report.correlation, theme),
          ),
        },
      ],
    });
  if (report.temporal.length)
    groups.push({
      title: "Série temporal",
      choices: report.temporal.flatMap((t) =>
        t.series.flatMap((s) =>
          (s.column === null
            ? (["count"] as TimeMetric[])
            : (["sum", "mean", "count"] as TimeMetric[])
          ).map((metric) => ({
            label:
              t.dateColumn +
              " · " +
              (s.column ?? "Linhas") +
              " · " +
              metricLabels[metric],
            charts: pair(metricLabels[metric] + " e média móvel", (theme) =>
              temporalChart(s, metric, theme),
            ),
          })),
        ),
      ),
    });
  return groups;
}
function htmlEscape(value: unknown): string {
  return String(value ?? "").replace(
    /[&<>"']/g,
    (char) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        char
      ]!,
  );
}
function scriptJson(value: unknown): string {
  return JSON.stringify(value).replace(
    /[<>&\u2028\u2029]/g,
    (char) => "\\u" + char.charCodeAt(0).toString(16).padStart(4, "0"),
  );
}
function htmlSummaryTable(
  title: string,
  headers: string[],
  rows: (string | number | null)[][],
): string {
  if (!rows.length) return "";
  const head = headers
    .map((value) => "<th>" + htmlEscape(value) + "</th>")
    .join("");
  const body = rows
    .map(
      (row) =>
        "<tr>" +
        row
          .map((value) => "<td>" + htmlEscape(value ?? "—") + "</td>")
          .join("") +
        "</tr>",
    )
    .join("");
  return (
    '<section class="panel"><h2>' +
    htmlEscape(title) +
    '</h2><div class="table-wrap"><table><thead><tr>' +
    head +
    "</tr></thead><tbody>" +
    body +
    "</tbody></table></div></section>"
  );
}
export function createDashboardHtml(
  source: ExportSource,
  theme: ChartTheme,
): string {
  const summary = source.report?.summary;
  const kpis = [
    [
      "Linhas antes",
      formatStat(summary?.rowsBefore ?? source.analysis.row_count, 0),
    ],
    ["Linhas depois", formatStat(summary?.rowsAfter, 0)],
    ["Duplicatas removidas", formatStat(summary?.duplicatesRemoved, 0)],
    ["Células limpas", formatStat(summary?.cellsCleaned, 0)],
    [
      "Preenchimento antes → depois",
      formatPercent(summary?.fillBeforePercent) +
        " → " +
        formatPercent(summary?.fillAfterPercent),
    ],
  ];
  const cards = kpis
    .map(
      ([label, value]) =>
        '<div class="kpi"><small>' +
        htmlEscape(label) +
        "</small><strong>" +
        htmlEscape(value) +
        "</strong></div>",
    )
    .join("");
  const log = source.log
    .map(
      (entry) =>
        "<tr><td>" +
        htmlEscape(ruleLabels[entry.rule]) +
        "</td><td>" +
        htmlEscape(entry.column) +
        "</td><td>" +
        entry.changedCells +
        "</td><td>" +
        entry.removedRows +
        "</td></tr>",
    )
    .join("");
  const details = [
    htmlSummaryTable(
      "Resumo numérico",
      ["Coluna", "Válidos", "Média", "Mediana", "Q1", "Q3", "Outliers"],
      (source.report?.numeric ?? []).map((n) => [
        n.column,
        n.count,
        formatStat(n.mean),
        formatStat(n.median),
        formatStat(n.q1),
        formatStat(n.q3),
        n.outliers.count,
      ]),
    ),
    htmlSummaryTable(
      "Frequências categóricas",
      ["Coluna", "Categoria", "Contagem", "Relativo", "Acumulado"],
      (source.report?.categorical ?? []).flatMap((c) =>
        c.frequencies.map((f) => [
          c.column,
          f.isOther ? "Outros (agrupado)" : String(f.value),
          f.count,
          formatPercent(f.relativePercent),
          formatPercent(f.cumulativePercent),
        ]),
      ),
    ),
    htmlSummaryTable(
      "Top 5 pares de correlação",
      ["Coluna 1", "Coluna 2", "Pearson", "Pares válidos", "Classificação"],
      (source.report?.correlation.topPairs ?? []).map((pair) => [
        pair.firstColumn,
        pair.secondColumn,
        formatStat(pair.correlation, 3),
        pair.pairCount,
        pair.strength,
      ]),
    ),
    htmlSummaryTable(
      "Variação do último período",
      ["Data", "Indicador", "Soma", "Média", "Contagem"],
      (source.report?.temporal ?? []).flatMap((t) =>
        t.series.map((s) => [
          t.dateColumn,
          s.column ?? "Linhas",
          formatPercent(s.lastPeriodChangePercent.sum),
          formatPercent(s.lastPeriodChangePercent.mean),
          formatPercent(s.lastPeriodChangePercent.count),
        ]),
      ),
    ),
  ].join("");
  return `<!doctype html>
<html lang="pt-BR" data-theme="${theme}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Limpex — ${htmlEscape(source.analysis.filename)}</title>
<style>
:root{color-scheme:light;--canvas:#f5f7f5;--panel:#fff;--fg:#192923;--muted:#597066;--border:#dce3df;--accent:#216b4c}
[data-theme=dark]{color-scheme:dark;--canvas:#101614;--panel:#18201d;--fg:#e8f0eb;--muted:#a3b7ab;--border:#2b3832;--accent:#79d9a0}
*{box-sizing:border-box}body{margin:0;background:var(--canvas);color:var(--fg);font:14px/1.5 "Segoe UI",Arial,sans-serif}main{max-width:1240px;margin:auto;padding:32px 20px}header{display:flex;justify-content:space-between;align-items:start;gap:16px;flex-wrap:wrap;margin-bottom:24px}h1,h2,h3,p{margin:0}h1{font-size:30px;overflow-wrap:anywhere}h2{font-size:20px}h3{font-size:15px}small,p{color:var(--muted)}button,select,input{background:var(--panel);color:var(--fg);border:1px solid var(--border);border-radius:7px;padding:9px;max-width:100%}button{cursor:pointer}button:focus-visible,select:focus-visible,input:focus-visible{outline:2px solid var(--accent);outline-offset:3px}.kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:10px}.kpi,.panel{background:var(--panel);border:1px solid var(--border);border-radius:12px;padding:18px}.kpi strong{display:block;font-size:23px;margin-top:7px;color:var(--accent)}section{margin-top:18px}.section-head{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px;margin-bottom:12px}.charts{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,280px),1fr));gap:12px}.chart{height:300px;width:100%}.chart-card{min-width:0;padding:12px;background:var(--canvas);border:1px solid var(--border);border-radius:8px}.table-wrap{overflow:auto}table{border-collapse:collapse;white-space:nowrap;width:100%}td,th{padding:10px;text-align:left;border-bottom:1px solid var(--border)}th{color:var(--muted)}#chart-error{padding:12px;color:var(--muted)}@media(max-width:550px){main{padding:18px 12px}h1{font-size:25px}.kpi strong{font-size:20px}}
</style></head><body><main>
<header><div><small>Limpex · Relatório estatístico</small><h1>${htmlEscape(source.analysis.filename)}</h1><p>${htmlEscape(new Date(source.analysis.created_at).toLocaleDateString("pt-BR"))}</p></div><button id="theme-toggle" type="button">Alternar tema</button></header>
<div class="kpis">${cards}</div><p id="chart-error" hidden>Os gráficos precisam do ECharts via CDN. Os indicadores continuam disponíveis.</p><div id="chart-groups"></div>
${details}
<section class="panel"><div class="section-head"><h2>Log da limpeza</h2><input id="log-filter" aria-label="Filtrar log" placeholder="Buscar regra ou coluna"></div><div class="table-wrap"><table><thead><tr><th>Regra</th><th>Coluna</th><th>Células</th><th>Linhas removidas</th></tr></thead><tbody id="log-rows">${log || '<tr><td colspan="4">Nenhuma regra aplicada.</td></tr>'}</tbody></table></div></section>
</main>
<script type="application/json" id="chart-data">${scriptJson(htmlChartGroups(source.report))}</script>
<script src="https://cdn.jsdelivr.net/npm/echarts@6.1.0/dist/echarts.min.js" referrerpolicy="no-referrer"></script>
<script>
(function(){
var theme=document.documentElement.dataset.theme;
var groups=JSON.parse(document.getElementById("chart-data").textContent);
var root=document.getElementById("chart-groups"), states=[];
function node(tag,text,cls){var el=document.createElement(tag);if(text!=null)el.textContent=text;if(cls)el.className=cls;return el;}
function redraw(state){state.instances.forEach(function(entry){entry.observer.disconnect();entry.chart.dispose()});state.instances=[];state.body.replaceChildren();var choice=state.group.choices[Number(state.select.value)];if(!choice||!choice.charts.length){state.body.append(node("p","Dados insuficientes para o gráfico."));return;}choice.charts.forEach(function(item){var card=node("div",null,"chart-card"),plot=node("div",null,"chart");card.append(node("h3",item.title),plot);state.body.append(card);if(typeof echarts!=="undefined"){var chart=echarts.init(plot);chart.setOption(item[theme]);var observer=new ResizeObserver(function(){chart.resize()});observer.observe(plot);state.instances.push({chart:chart,observer:observer});}});}
groups.forEach(function(group){var panel=node("section",null,"panel"),head=node("div",null,"section-head"),select=node("select"),body=node("div",null,"charts");select.setAttribute("aria-label",group.title);group.choices.forEach(function(choice,index){var option=node("option",choice.label);option.value=String(index);select.append(option)});head.append(node("h2",group.title),select);panel.append(head,body);root.append(panel);var state={group:group,select:select,body:body,instances:[]};states.push(state);select.addEventListener("change",function(){redraw(state)});redraw(state);});
if(typeof echarts==="undefined"&&groups.length)document.getElementById("chart-error").hidden=false;
if(!groups.length){var empty=node("section","Nenhum relatório estatístico disponível.","panel");root.append(empty);}
document.getElementById("theme-toggle").addEventListener("click",function(){theme=theme==="dark"?"light":"dark";document.documentElement.dataset.theme=theme;states.forEach(redraw);});
document.getElementById("log-filter").addEventListener("input",function(event){var q=event.target.value.toLocaleLowerCase("pt-BR");document.querySelectorAll("#log-rows tr").forEach(function(row){row.hidden=!row.textContent.toLocaleLowerCase("pt-BR").includes(q)});});
})();
</script></body></html>`;
}
function download(content: BlobPart, mime: string, filename: string) {
  const url = URL.createObjectURL(new Blob([content], { type: mime }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export async function exportAnalysis(
  source: ExportSource,
  format: ExportFormat,
  theme: ChartTheme,
) {
  const basename =
    source.analysis.filename
      .replace(/\.[^.]+$/, "")
      .replace(/[\\/:*?"<>|\u0000-\u001f]/g, "_") || "limpex";
  const filename = basename + "-limpex." + format;
  switch (format) {
    case "xlsx":
      download(
        await createXlsx(source),
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        filename,
      );
      break;
    case "csv":
      if (!source.data)
        throw new Error(
          "Os dados resultantes não estão disponíveis nesta análise.",
        );
      download(
        await createCsv(source.data),
        "text/csv;charset=utf-8",
        filename,
      );
      break;
    case "json":
      download(createJson(source), "application/json;charset=utf-8", filename);
      break;
    case "html":
      download(
        createDashboardHtml(source, theme),
        "text/html;charset=utf-8",
        filename,
      );
      break;
  }
}
