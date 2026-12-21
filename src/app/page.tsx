"use client";
import { useRef, useState } from "react";
import {
  ArrowRight,
  FileSpreadsheet,
  Grid3X3,
  LoaderCircle,
  ShieldCheck,
  UploadCloud,
} from "lucide-react";
import { PageHeading } from "@/components/page-heading";
import { CleaningWorkbench } from "@/components/cleaning-workbench";
import { openFile, type WorkbookSource } from "@/lib/parser";
import type { Dataset } from "@/types/dataset";

export default function Home() {
  const input = useRef<HTMLInputElement>(null);
  const [source, setSource] = useState<WorkbookSource | null>(null);
  const [dataset, setDataset] = useState<Dataset | null>(null);
  const [sheet, setSheet] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [drag, setDrag] = useState(false);
  function selectSheet(workbook: WorkbookSource, name: string) {
    setSheet(name);
    setDataset(null);
    setError("");
    try {
      setDataset(workbook.readSheet(name));
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : "Não foi possível ler esta aba.",
      );
    }
  }
  async function importFile(file?: File) {
    if (!file || busy) return;
    setBusy(true);
    setError("");
    setDataset(null);
    setSource(null);
    try {
      const workbook = await openFile(file);
      setSource(workbook);
      selectSheet(workbook, workbook.sheets[0] ?? "");
    } catch (error) {
      setError(
        error instanceof Error ? error.message : "Não foi possível importar.",
      );
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  }
  function reset() {
    setSource(null);
    setDataset(null);
    setSheet("");
    setError("");
  }
  return (
    <>
      <PageHeading
        title="Nova análise"
        description={
          dataset
            ? "Audite os dados e prepare sua limpeza personalizada."
            : "Importe uma planilha para começar a trabalhar com seus dados."
        }
      />
      <div className="steps">
        <span className={"step " + (!dataset ? "current" : "")}>
          <span>1</span> Importação
        </span>
        <i />
        <span className={"step " + (dataset ? "current" : "")}>
          <span>2</span> Auditoria e limpeza
        </span>
      </div>
      {source && (
        <div className="panel source-controls">
          <div>
            <FileSpreadsheet size={19} />
            <strong>{source.filename}</strong>
            {source.encoding && (
              <small>
                {source.encoding} · Separador:{" "}
                {source.separator === "\t"
                  ? "tabulação"
                  : source.separator === ";"
                    ? "ponto e vírgula"
                    : source.separator === ","
                      ? "vírgula"
                      : source.separator}
              </small>
            )}
          </div>
          {source.sheets.length > 0 && (
            <label className="inline-check">
              Aba da planilha
              <select
                aria-label="Aba da planilha"
                value={sheet}
                onChange={(e) => selectSheet(source, e.target.value)}
              >
                {source.sheets.map((name) => (
                  <option key={name}>{name}</option>
                ))}
              </select>
            </label>
          )}
          <button className="secondary" onClick={reset}>
            Novo arquivo
          </button>
        </div>
      )}
      {error && (
        <p className="error panel" role="alert">
          {error}
        </p>
      )}
      {dataset ? (
        <CleaningWorkbench
          key={dataset.filename + "|" + sheet}
          dataset={dataset}
        />
      ) : (
        <>
          {!source && (
            <div className="upload-layout">
              <section className="panel import-panel">
                <div className="section-heading">
                  <div>
                    <h2>Arquivo de origem</h2>
                    <p>
                      Selecione uma planilha com cabeçalho na primeira linha.
                    </p>
                  </div>
                  <FileSpreadsheet size={20} />
                </div>
                <div
                  className={"drop-zone " + (drag ? "dragging" : "")}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDrag(true);
                  }}
                  onDragLeave={() => setDrag(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDrag(false);
                    void importFile(e.dataTransfer.files[0]);
                  }}
                >
                  <input
                    ref={input}
                    type="file"
                    accept=".xlsx,.xls,.csv"
                    hidden
                    onChange={(e) => void importFile(e.target.files?.[0])}
                  />
                  <span className="upload-icon">
                    {busy ? (
                      <LoaderCircle className="spin" />
                    ) : (
                      <UploadCloud size={30} />
                    )}
                  </span>
                  <h3>
                    {busy ? "Lendo planilha…" : "Arraste seu arquivo aqui"}
                  </h3>
                  <p>ou selecione um arquivo do seu computador</p>
                  <button
                    className="primary"
                    disabled={busy}
                    onClick={() => input.current?.click()}
                  >
                    Escolher arquivo <ArrowRight size={16} />
                  </button>
                  <span className="format">XLSX · XLS · CSV</span>
                </div>
              </section>
              <aside className="panel info-panel">
                <h2>Antes de importar</h2>
                <div className="info-row">
                  <Grid3X3 />
                  <div>
                    <strong>10 a 5.000 linhas</strong>
                    <p>Inclua uma linha de cabeçalho e dados tabulares.</p>
                  </div>
                </div>
                <div className="info-row">
                  <FileSpreadsheet />
                  <div>
                    <strong>Abas e separadores</strong>
                    <p>
                      Escolha a aba do Excel. O separador e a codificação do CSV
                      são detectados automaticamente.
                    </p>
                  </div>
                </div>
                <div className="info-row">
                  <ShieldCheck />
                  <div>
                    <strong>Privacidade dos dados</strong>
                    <p>
                      A planilha e a limpeza são processadas no navegador. Ao
                      salvar, os dados resultantes e a auditoria ficam no
                      armazenamento escolhido para reabrir e exportar.
                    </p>
                  </div>
                </div>
              </aside>
            </div>
          )}
          <section className="panel preview">
            <div className="section-heading">
              <div>
                <h2>Prévia da planilha</h2>
                <p>
                  {source
                    ? "Selecione uma aba válida para continuar."
                    : "Os dados aparecerão aqui após a importação."}
                </p>
              </div>
            </div>
            <div className="grid-empty">
              <Grid3X3 size={24} />
              <span>Nenhuma planilha importada</span>
            </div>
          </section>
        </>
      )}
    </>
  );
}
