import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { test } from "node:test";
import * as XLSX from "xlsx";

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (
      context.parentURL?.endsWith(".ts") &&
      /^\.\.?\/[\w/-]+$/.test(specifier)
    )
      return nextResolve(specifier + ".ts", context);
    return nextResolve(specifier, context);
  },
});
const { generateStatsReport } = await import("../src/lib/stats.ts");
const {
  createExportSheets,
  createXlsx,
  createCsv,
  createJson,
  createDashboardHtml,
} = await import("../src/lib/exports.ts");
const { readAnalysis } = await import("../src/lib/analysis-data.ts");

const headers = [
  "Data",
  "Valor",
  "Cidade",
  "</script><script>globalThis.bad=true</script>",
];
const rows = Array.from({ length: 10 }, (_, i) => [
  "0" + ((i % 9) + 1) + "/01/2025",
  i + 1,
  i % 2 ? "SP" : "RJ",
  i === 0 ? "=1+1" : "Texto " + i,
]);
const report = generateStatsReport(headers, rows);
const analysis = {
  id: "1",
  filename: "<img src=x onerror=alert(1)>.csv",
  row_count: 10,
  column_count: 4,
  audit_summary: {},
  stats_report: report,
  cleaning_log: [],
  cleaned_data: { headers, rows },
  created_at: "2025-01-01T00:00:00Z",
};
const source = { analysis, report, data: { headers, rows }, log: [] };

test("XLSX includes all five sheets and preserves cleaned strings as literal values", async () => {
  assert.deepEqual(
    createExportSheets(source).map((sheet) => sheet.name),
    [
      "Dados_Limpos",
      "Resumo_Numerico",
      "Resumo_Categorico",
      "Correlacoes",
      "Log_Auditoria",
    ],
  );
  const wb = XLSX.read(await createXlsx(source), { type: "array" });
  assert.equal(
    XLSX.utils.sheet_to_json(wb.Sheets.Dados_Limpos, { header: 1 }).length,
    11,
  );
  assert.equal(wb.Sheets.Dados_Limpos.D2.t, "s");
  assert.equal(wb.Sheets.Dados_Limpos.D2.v, "=1+1");
  assert.equal(wb.Sheets.Dados_Limpos.D2.f, undefined);
});
test("CSV is UTF-8 with formula protection; JSON includes the cleaned rows and report", async () => {
  const csv = await createCsv({
    headers: ["X"],
    rows: [["=1+1"], ["  @SUM(1)"], [-3], ["-not formula"]],
  });
  assert.equal(csv.charCodeAt(0), 0xfeff);
  assert.match(csv, /'=1\+1/);
  assert.match(csv, /'  @SUM/);
  assert.match(csv, /\r?\n-3/);
  assert.deepEqual(JSON.parse(createJson(source)).cleaned_data.rows, rows);
});
test("HTML escapes spreadsheet text and embeds charts as safe JSON", () => {
  const html = createDashboardHtml(source, "dark");
  assert.ok(html.includes("echarts@6.1.0"));
  assert.ok(html.includes("&lt;img src=x onerror=alert(1)&gt;"));
  assert.ok(!html.includes("</script><script>globalThis.bad"));
  const json = html.match(
    /<script type="application\/json" id="chart-data">([\s\S]*?)<\/script>/,
  )[1];
  assert.equal(JSON.parse(json).length, 3);
  assert.ok(
    JSON.parse(json).some((group) => group.title === "Explorador numérico"),
  );
  assert.ok(html.includes("Resumo numérico"));
  assert.ok(html.includes("Frequências categóricas"));
});
test("legacy analyses are readable without cleaned data, and reports use observed boxplot whiskers", () => {
  assert.equal(
    readAnalysis({ ...analysis, stats_report: {}, cleaned_data: null }).report,
    null,
  );
  assert.equal(readAnalysis({ ...analysis, cleaned_data: null }).data, null);
  assert.equal(
    readAnalysis({ ...analysis, stats_report: report }).report.numeric[0]
      .whiskerLow,
    1,
  );
  assert.ok(
    createExportSheets({ ...source, data: null })[0].rows[0][0].includes(
      "indisponíveis",
    ),
  );
});
