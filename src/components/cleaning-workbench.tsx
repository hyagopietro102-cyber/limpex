"use client";
import { useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  Check,
  ClipboardPaste,
  Database,
  Layers3,
  RotateCcw,
  Save,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import Link from "next/link";
import { auditRows } from "@/lib/audit";
import { generateStatsReport } from "@/lib/stats";
import {
  cleanRows,
  inferRules,
  parsePastedRules,
  readExamples,
  readRules,
  ruleKey,
  ruleKinds,
  ruleLabels,
} from "@/lib/cleaner";
import { list, save } from "@/lib/storage";
import { supabase } from "@/lib/supabase";
import type {
  CleaningExample,
  CleaningResult,
  CleaningRule,
  CleaningTemplate,
  ColumnType,
  Dataset,
  Json,
} from "@/types/dataset";
import { DatasetTable, type PreviewMode } from "./dataset-table";

const typeLabels: Record<ColumnType, string> = {
  number: "Número",
  currency_br: "Moeda BR",
  date: "Data",
  category: "Categoria",
  text: "Texto",
  boolean: "Booleano",
};
const formatNumber = (value: number) => value.toLocaleString("pt-BR");
function uniqueRules(rules: CleaningRule[]) {
  return Array.from(
    new Map(rules.map((rule) => [ruleKey(rule), rule])).values(),
  );
}
function message(error: unknown) {
  return error instanceof Error
    ? error.message
    : "Não foi possível concluir a operação.";
}

export function CleaningWorkbench({ dataset }: { dataset: Dataset }) {
  const rawRows = dataset.rows;
  const { headers } = dataset;
  const audit = useMemo(() => auditRows(headers, rawRows), [headers, rawRows]);
  const [rules, setRules] = useState<CleaningRule[]>([]);
  const [exampleRules, setExampleRules] = useState<CleaningRule[]>([]);
  const [examples, setExamples] = useState<CleaningExample[]>([]);
  const [column, setColumn] = useState(headers[0] ?? "");
  const [before, setBefore] = useState("");
  const [after, setAfter] = useState("");
  const [pasted, setPasted] = useState("");
  const [generalize, setGeneralize] = useState(false);
  const [mode, setMode] = useState<PreviewMode>("raw");
  const [applied, setApplied] = useState<CleaningResult | null>(null);
  const [appliedSignature, setAppliedSignature] = useState("");
  const [templates, setTemplates] = useState<CleaningTemplate[]>([]);
  const [templateId, setTemplateId] = useState("");
  const [templateName, setTemplateName] = useState("");
  const [storageMode, setStorageMode] = useState("local");
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");
  const [busy, setBusy] = useState(false);
  const [analysisId] = useState(() => crypto.randomUUID());
  const [savedAnalysis, setSavedAnalysis] = useState(false);
  const allRules = useMemo(
    () => uniqueRules([...rules, ...exampleRules]),
    [rules, exampleRules],
  );
  const signature = JSON.stringify(allRules.map(ruleKey));
  const originalResult = useMemo(
    () => cleanRows(rawRows, headers, []),
    [rawRows, headers],
  );
  const evaluation = useMemo(() => {
    try {
      return { result: cleanRows(rawRows, headers, allRules), error: "" };
    } catch (error) {
      return { result: originalResult, error: message(error) };
    }
  }, [rawRows, headers, allRules, originalResult]);
  const result = evaluation.result;
  const displayed =
    mode === "cleaned"
      ? (applied ?? originalResult)
      : mode === "diff"
        ? result
        : originalResult;
  const unavailableColumns = [
    ...new Set(
      allRules.flatMap((rule) =>
        rule.column && !headers.includes(rule.column) ? [rule.column] : [],
      ),
    ),
  ];
  const pending = !!applied && appliedSignature !== signature;

  useEffect(() => {
    let live = true;
    list("cleaning_templates")
      .then((data) => {
        if (live) setTemplates(data);
      })
      .catch(() => {
        if (live) setError("Não foi possível carregar os templates.");
      });
    supabase?.auth
      .getSession()
      .then(({ data }) => {
        if (live && data.session) setStorageMode("Supabase");
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);

  function editRules(next: CleaningRule[]) {
    setRules(uniqueRules(next));
    setMode("diff");
    setFeedback("");
    setError("");
  }
  function toggle(kind: (typeof ruleKinds)[number]) {
    const active = rules.some((rule) => rule.kind === kind && !rule.column);
    editRules(
      active
        ? rules.filter((rule) => rule.kind !== kind || rule.column)
        : [...rules, { kind }],
    );
  }
  function addExample() {
    try {
      const next = [...examples, { column, before, after }];
      inferRules(next);
      setExamples(next);
      setBefore("");
      setAfter("");
      setFeedback("Exemplo adicionado. Gere as regras para visualizar.");
      setError("");
    } catch (error) {
      setError(message(error));
    }
  }
  function generate() {
    try {
      setExampleRules(inferRules(examples, generalize));
      setMode("diff");
      setFeedback(
        "Regras dos exemplos geradas. Confira as alterações na prévia.",
      );
      setError("");
    } catch (error) {
      setError(message(error));
    }
  }
  function paste() {
    try {
      const parsed = parsePastedRules(pasted, column);
      const next = [...examples, ...parsed.examples];
      const inferred = inferRules(next, generalize);
      setExamples(next);
      setExampleRules(inferred);
      editRules([...rules, ...parsed.rules]);
      setPasted("");
      setFeedback("Regras reconhecidas. Confira a prévia.");
    } catch (error) {
      setError(message(error));
    }
  }
  function removeRule(rule: CleaningRule) {
    const key = ruleKey(rule);
    editRules(rules.filter((item) => ruleKey(item) !== key));
    setExampleRules((previous) =>
      previous.filter((item) => ruleKey(item) !== key),
    );
  }
  function removeExample(index: number) {
    const next = examples.filter((_, i) => i !== index);
    setExamples(next);
    setExampleRules(inferRules(next, generalize));
    setMode("diff");
  }
  function loadTemplate() {
    const template = templates.find((item) => item.id === templateId);
    if (!template) return;
    try {
      const loadedRules = readRules(template.rules_json);
      const loadedExamples = readExamples(template.examples_json);
      const loadedKeys = new Set(loadedRules.map(ruleKey));
      const generalized = inferRules(loadedExamples, true);
      const usesGeneralization = generalized.some(
        (rule) => rule.kind !== "replace" && loadedKeys.has(ruleKey(rule)),
      );
      const inferred = inferRules(loadedExamples, usesGeneralization).filter(
        (rule) => loadedKeys.has(ruleKey(rule)),
      );
      const inferredKeys = new Set(inferred.map(ruleKey));
      setGeneralize(usesGeneralization);
      setExampleRules(inferred);
      setExamples(loadedExamples);
      editRules(loadedRules.filter((rule) => !inferredKeys.has(ruleKey(rule))));
      setTemplateName(template.name);
      setFeedback(
        "Template carregado. Confira o escopo das colunas e a prévia.",
      );
    } catch (error) {
      setError("Template incompatível: " + message(error));
    }
  }
  async function saveTemplate() {
    if (!templateName.trim() || !allRules.length || busy || evaluation.error)
      return;
    setBusy(true);
    setError("");
    try {
      const item: CleaningTemplate = {
        id: crypto.randomUUID(),
        name: templateName.trim(),
        description: "Template de limpeza",
        rules_json: allRules,
        examples_json: examples,
        created_at: new Date().toISOString(),
      };
      await save("cleaning_templates", item);
      setTemplates((previous) => [item, ...previous]);
      setTemplateId(item.id);
      setFeedback("Template salvo em " + storageMode + ".");
    } catch (error) {
      setError(message(error));
    } finally {
      setBusy(false);
    }
  }
  async function connectStorage() {
    if (!supabase || busy) return;
    setBusy(true);
    setError("");
    try {
      const { error } = await supabase.auth.signInAnonymously();
      if (error) throw error;
      setStorageMode("Supabase");
      setSavedAnalysis(false);
      setTemplates(await list("cleaning_templates"));
      setTemplateId("");
      setFeedback(
        "Sessão privada ativada. Os templates locais continuam neste navegador.",
      );
    } catch (error) {
      setError("Não foi possível conectar ao Supabase: " + message(error));
    } finally {
      setBusy(false);
    }
  }
  function apply() {
    if (evaluation.error || !allRules.length || unavailableColumns.length)
      return;
    setApplied(result);
    setSavedAnalysis(false);
    setAppliedSignature(signature);
    setMode("cleaned");
    setFeedback("Limpeza aplicada. Você pode reverter a qualquer momento.");
  }
  function revert() {
    setApplied(null);
    setSavedAnalysis(false);
    setAppliedSignature("");
    setMode("raw");
    setFeedback(
      "Dados restaurados para a versão original. As regras continuam disponíveis.",
    );
  }
  async function saveAnalysis() {
    if (busy || pending) return;
    setBusy(true);
    setError("");
    try {
      const summary: Json = {
        initial: audit,
        cleaned: applied ? auditRows(headers, applied.cleanedRows) : null,
        sheetName: dataset.sheetName ?? null,
      };
      await save("analyses", {
        id: analysisId,
        filename: dataset.filename,
        row_count: rawRows.length,
        column_count: headers.length,
        audit_summary: summary,
        stats_report: generateStatsReport(headers, rawRows, applied),
        cleaning_log: applied?.cleaningLog ?? [],
        cleaned_data: { headers, rows: applied?.cleanedRows ?? rawRows },
        created_at: new Date().toISOString(),
      });
      setSavedAnalysis(true);
      setFeedback("Análise salva em " + storageMode + ".");
    } catch (error) {
      setError(message(error));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="workbench">
      <div className="audit-metrics">
        <div className="panel metric">
          <span>Linhas de origem</span>
          <strong>{formatNumber(audit.rowCount)}</strong>
          <small>{headers.length} colunas</small>
        </div>
        <div className="panel metric">
          <span>Células ausentes</span>
          <strong>{formatNumber(audit.missingCells)}</strong>
          <small>Nulos e falsos vazios</small>
        </div>
        <div className="panel metric">
          <span>Duplicatas</span>
          <strong>{formatNumber(audit.duplicateRows)}</strong>
          <small>Linhas repetidas</small>
        </div>
        <div className="panel metric">
          <span>Tipos inferidos</span>
          <strong>{new Set(audit.columns.map((col) => col.type)).size}</strong>
          <small>Em {headers.length} colunas</small>
        </div>
      </div>
      <section className="panel audit-panel">
        <div className="section-heading">
          <div>
            <h2>Auditoria inicial</h2>
            <p>Diagnóstico por coluna na planilha original.</p>
          </div>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Coluna</th>
                <th>Tipo inferido</th>
                <th>Nulos</th>
                <th>Falsos vazios</th>
                <th>Cardinalidade</th>
                <th>Preenchimento</th>
              </tr>
            </thead>
            <tbody>
              {audit.columns.map((col) => (
                <tr key={col.name}>
                  <td className="audit-col">{col.name}</td>
                  <td>
                    <span className="type-pill">{typeLabels[col.type]}</span>
                  </td>
                  <td>{col.nulls}</td>
                  <td>{col.falseEmpties}</td>
                  <td>{col.cardinality}</td>
                  <td>
                    <div className="completion">
                      <span>
                        {Math.round((1 - col.missing / audit.rowCount) * 100)}%
                      </span>
                      <i>
                        <b
                          style={{
                            width:
                              (1 - col.missing / audit.rowCount) * 100 + "%",
                          }}
                        />
                      </i>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <div className="cleaning-layout">
        <section className="panel cleaning-sidebar">
          <div className="section-heading">
            <div>
              <h2>Regras de limpeza</h2>
              <p>Selecione transformações para todas as colunas.</p>
            </div>
          </div>
          <div className="rule-options">
            {ruleKinds.map((kind) => (
              <label key={kind} className="rule-option">
                <input
                  type="checkbox"
                  checked={rules.some(
                    (rule) => rule.kind === kind && !rule.column,
                  )}
                  onChange={() => toggle(kind)}
                />
                <span>{ruleLabels[kind]}</span>
              </label>
            ))}
          </div>
          <div className="rule-section">
            <h3>
              Regras em uso <span className="type-pill">{allRules.length}</span>
            </h3>
            {allRules.length ? (
              <ol className="rule-list">
                {allRules.map((rule) => (
                  <li key={JSON.stringify(rule)}>
                    <div>
                      <strong>{ruleLabels[rule.kind]}</strong>
                      <small>
                        {rule.column ?? "Todas as colunas"}
                        {rule.kind === "replace" &&
                          " · " + rule.before + " → " + rule.after}
                      </small>
                    </div>
                    <button
                      className="icon-button"
                      aria-label={"Remover " + ruleLabels[rule.kind]}
                      onClick={() => removeRule(rule)}
                    >
                      <X size={15} />
                    </button>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="muted-hint">Nenhuma regra selecionada.</p>
            )}
          </div>
        </section>
        <section className="panel examples-panel">
          <div className="section-heading">
            <div>
              <h2>Limpeza por exemplos</h2>
              <p>Ensine a transformação usando valores antes e depois.</p>
            </div>
            <Sparkles size={20} />
          </div>
          <div className="examples-body">
            <label className="field-label">
              Coluna
              <select
                aria-label="Coluna"
                value={column}
                onChange={(e) => setColumn(e.target.value)}
              >
                {headers.map((header) => (
                  <option key={header}>{header}</option>
                ))}
              </select>
            </label>
            <div className="pair-fields">
              <label className="field-label">
                Antes
                <input
                  value={before}
                  onChange={(e) => setBefore(e.target.value)}
                  placeholder="Ex.: S. Paulo"
                />
              </label>
              <ArrowRight className="pair-arrow" size={17} />
              <label className="field-label">
                Depois
                <input
                  value={after}
                  onChange={(e) => setAfter(e.target.value)}
                  placeholder="Ex.: São Paulo"
                />
              </label>
            </div>
            <button
              className="secondary"
              disabled={before === after}
              onClick={addExample}
            >
              Adicionar exemplo
            </button>
            {examples.length > 0 && (
              <div className="example-list">
                {examples.map((example, i) => (
                  <div key={i} className="example-row">
                    <small>{example.column}</small>
                    <span>
                      {example.before || "“”"} <ArrowRight size={13} />{" "}
                      {example.after || "“”"}
                    </span>
                    <button
                      className="icon-button"
                      aria-label={"Excluir exemplo " + (i + 1)}
                      onClick={() => removeExample(i)}
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                ))}
              </div>
            )}
            <label className="inline-check">
              <input
                type="checkbox"
                checked={generalize}
                onChange={(e) => setGeneralize(e.target.checked)}
              />{" "}
              Inferir transformação comum quando inequívoca
            </label>
            <button
              className="primary"
              disabled={!examples.length}
              onClick={generate}
            >
              <Sparkles size={15} /> Gerar regras dos exemplos
            </button>
            <div className="paste-box">
              <h3>
                <ClipboardPaste size={17} /> Colar texto ou regras
              </h3>
              <p>
                Uma regra por linha, aplicada à coluna selecionada. Use pares
                como <code>SP → São Paulo</code> ou comandos <code>trim</code>,{" "}
                <code>moeda br</code>, <code>datas</code>,{" "}
                <code>normalizar texto</code>, <code>nulos</code>,{" "}
                <code>duplicatas</code>. Use aspas duplas para preservar espaços
                ou cole duas colunas separadas por tabulação.
              </p>
              <textarea
                aria-label="Texto ou regras"
                value={pasted}
                onChange={(e) => setPasted(e.target.value)}
                rows={4}
                placeholder={"SP -> São Paulo\ntrim"}
              />
              <button
                className="secondary"
                disabled={!pasted.trim()}
                onClick={paste}
              >
                Interpretar texto
              </button>
            </div>
          </div>
        </section>
      </div>
      {error && (
        <p role="alert" className="error panel">
          {error}
        </p>
      )}
      {evaluation.error && (
        <p role="alert" className="error panel">
          {evaluation.error}
        </p>
      )}
      {unavailableColumns.length > 0 && (
        <p role="alert" className="error panel">
          Colunas ausentes no arquivo: {unavailableColumns.join(", ")}. Remova
          estas regras antes de aplicar.
        </p>
      )}
      <section className="panel diff-panel">
        <div className="section-heading">
          <div>
            <h2>Prévia e alterações</h2>
            <p>
              {formatNumber(result.changedCells)} células alteradas ·{" "}
              {formatNumber(result.removedRows)} linhas a remover ·{" "}
              {formatNumber(result.cleanedRows.length)} linhas resultantes
            </p>
          </div>
          <div className="action-group">
            <button className="secondary" disabled={!applied} onClick={revert}>
              <RotateCcw size={16} /> Reverter
            </button>
            <button
              className="primary"
              disabled={
                !allRules.length ||
                !!evaluation.error ||
                unavailableColumns.length > 0
              }
              onClick={apply}
            >
              <Check size={17} /> Aplicar limpeza
            </button>
          </div>
        </div>
        <div
          className="diff-tabs"
          role="group"
          aria-label="Visualização da planilha"
        >
          {(
            [
              { id: "raw", label: "Original" },
              { id: "diff", label: "Alterações" },
              { id: "cleaned", label: "Limpo" },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              className={mode === tab.id ? "selected" : ""}
              aria-pressed={mode === tab.id}
              disabled={tab.id === "cleaned" && !applied}
              onClick={() => setMode(tab.id)}
            >
              {tab.label}
            </button>
          ))}
          <span className="diff-key">
            <i /> Alterada <i className="removed-key" /> Removida
          </span>
        </div>
        {pending && (
          <p className="workbench-notice">
            Há regras novas desde a última aplicação. Aplique novamente ou
            reverta para salvar.
          </p>
        )}
        <DatasetTable headers={headers} rows={displayed.diff} mode={mode} />
        {result.cleaningLog.length > 0 && (
          <details className="cleaning-log">
            <summary>
              Registro das transformações ({result.cleaningLog.length})
            </summary>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Regra</th>
                    <th>Coluna</th>
                    <th>Células</th>
                    <th>Linhas removidas</th>
                  </tr>
                </thead>
                <tbody>
                  {result.cleaningLog.map((entry, i) => (
                    <tr key={i}>
                      <td>{ruleLabels[entry.rule]}</td>
                      <td>{entry.column}</td>
                      <td>{entry.changedCells}</td>
                      <td>{entry.removedRows}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        )}
      </section>
      <section className="panel template-panel">
        <div className="section-heading">
          <div>
            <h2>
              <Layers3 size={19} /> Templates de limpeza
            </h2>
            <p>Salve regras e exemplos para reutilizar em outras planilhas.</p>
          </div>
          <span className="status-tag">
            <Database size={13} /> {storageMode}
          </span>
        </div>
        <div className="template-controls">
          <div>
            <label className="field-label">
              Carregar template
              <select
                aria-label="Carregar template"
                value={templateId}
                onChange={(e) => setTemplateId(e.target.value)}
              >
                <option value="">Selecione um template</option>
                {templates.map((template) => (
                  <option key={template.id} value={template.id}>
                    {template.name}
                  </option>
                ))}
              </select>
            </label>
            <button
              className="secondary"
              disabled={!templateId || busy}
              onClick={loadTemplate}
            >
              Carregar
            </button>
          </div>
          <div>
            <label className="field-label">
              Nome do novo template
              <input
                maxLength={120}
                value={templateName}
                onChange={(e) => setTemplateName(e.target.value)}
                placeholder="Ex.: Padronização de vendas"
              />
            </label>
            <button
              className="secondary"
              disabled={
                !templateName.trim() ||
                !allRules.length ||
                busy ||
                !!evaluation.error
              }
              onClick={() => void saveTemplate()}
            >
              <Save size={16} /> Salvar template
            </button>
          </div>
        </div>
        {storageMode === "local" && supabase && (
          <div className="template-note">
            <p>
              Armazenamento local. Ative uma sessão privada para salvar no
              Supabase.
            </p>
            <button
              className="secondary"
              disabled={busy}
              onClick={() => void connectStorage()}
            >
              Ativar sessão privada
            </button>
          </div>
        )}
      </section>
      <div className="save-footer">
        <div aria-live="polite">
          {feedback ||
            "Salve a auditoria e o registro da limpeza no histórico."}
        </div>
        <button
          className="primary"
          disabled={busy || pending}
          onClick={() => void saveAnalysis()}
        >
          <Save size={16} /> Salvar análise
        </button>
        {savedAnalysis && (
          <Link href={"/analises/" + analysisId} className="primary">
            Abrir dashboard <ArrowRight size={16} />
          </Link>
        )}
        <Link href="/analises" className="secondary">
          Ver histórico
        </Link>
      </div>
    </div>
  );
}
