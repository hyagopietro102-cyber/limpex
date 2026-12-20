"use client";
import { useRef, useState } from "react";
import {
  UploadCloud,
  FileSpreadsheet,
  CheckCircle2,
  ArrowRight,
  Grid3X3,
  ShieldCheck,
  FileText,
  X,
  LoaderCircle,
} from "lucide-react";
import { parseFile } from "@/lib/parse";
import { save } from "@/lib/storage";
import { PageHeading } from "@/components/page-heading";
import type { Dataset } from "@/types/dataset";
import { useRouter } from "next/navigation";
export default function Home() {
  const input = useRef<HTMLInputElement>(null);
  const router = useRouter();
  const [dataset, setDataset] = useState<Dataset | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [drag, setDrag] = useState(false);
  async function importFile(file?: File) {
    if (!file || busy) return;
    setBusy(true);
    setError("");
    setDataset(null);
    try {
      setDataset(await parseFile(file));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Não foi possível importar.");
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  }
  async function register() {
    if (!dataset || busy) return;
    setBusy(true);
    setError("");
    try {
      await save("analyses", {
        id: crypto.randomUUID(),
        filename: dataset.filename,
        row_count: dataset.rows.length,
        column_count: dataset.headers.length,
        audit_summary: {},
        stats_report: {},
        cleaning_log: [],
        created_at: new Date().toISOString(),
      });
      router.push("/analises");
    } catch {
      setError("Não foi possível salvar a importação.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <PageHeading
        title="Nova análise"
        description="Importe uma planilha para começar a trabalhar com seus dados."
      />
      <div className="steps">
        <span className="step current">
          <span>1</span> Importação
        </span>
        <i />
        <span className="step">
          <span>2</span> Revisão dos dados
        </span>
      </div>
      <div className="upload-layout">
        <section className="panel import-panel">
          <div className="section-heading">
            <div>
              <h2>Arquivo de origem</h2>
              <p>Selecione uma planilha com cabeçalho na primeira linha.</p>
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
            <h3>{busy ? "Lendo planilha…" : "Arraste seu arquivo aqui"}</h3>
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
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          {dataset && (
            <div className="file-result">
              <CheckCircle2 size={20} />
              <div>
                <strong>{dataset.filename}</strong>
                <small>
                  {dataset.rows.length} linhas · {dataset.headers.length}{" "}
                  colunas
                </small>
              </div>
              <button
                className="icon-button"
                aria-label="Remover arquivo"
                onClick={() => setDataset(null)}
              >
                <X size={18} />
              </button>
            </div>
          )}
        </section>
        <aside className="panel info-panel">
          <h2>Antes de importar</h2>
          <div className="info-row">
            <Grid3X3 />
            <div>
              <strong>10 a 5.000 linhas</strong>
              <p>
                Inclua uma linha de cabeçalho e mantenha os dados em formato
                tabular.
              </p>
            </div>
          </div>
          <div className="info-row">
            <FileText />
            <div>
              <strong>Primeira aba</strong>
              <p>Arquivos Excel são lidos a partir da primeira planilha.</p>
            </div>
          </div>
          <div className="info-row">
            <ShieldCheck />
            <div>
              <strong>Privacidade dos dados</strong>
              <p>
                O arquivo é processado no seu navegador. Apenas metadados são
                salvos nesta etapa.
              </p>
            </div>
          </div>
        </aside>
      </div>
      <section className="panel preview">
        <div className="section-heading">
          <div>
            <h2>Prévia da planilha</h2>
            <p>
              {dataset
                ? "Até 8 primeiras linhas de dados."
                : "Os dados aparecerão aqui após a importação."}
            </p>
          </div>
          {dataset && (
            <button className="primary" onClick={register} disabled={busy}>
              Salvar importação <ArrowRight size={16} />
            </button>
          )}
        </div>
        <div className="table-wrap">
          {dataset ? (
            <table>
              <thead>
                <tr>
                  <th>#</th>
                  {dataset.headers.map((h, i) => (
                    <th key={i}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {dataset.rows.slice(0, 8).map((r, i) => (
                  <tr key={i}>
                    <td>{i + 1}</td>
                    {r.map((v, j) => (
                      <td key={j}>{v === null ? "—" : String(v)}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <div className="grid-empty">
              <Grid3X3 size={24} />
              <span>Nenhuma planilha importada</span>
            </div>
          )}
        </div>
      </section>
    </>
  );
}
