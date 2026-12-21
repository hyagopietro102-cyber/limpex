"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import {
  History,
  Plus,
  Search,
  Trash2,
  FileSpreadsheet,
  ArrowUpRight,
} from "lucide-react";
import { PageHeading } from "@/components/page-heading";
import { listAnalyses, remove, type AnalysisListItem } from "@/lib/storage";

function analysisStatus(analysis: AnalysisListItem): string {
  const summary = analysis.audit_summary;
  if (
    summary &&
    typeof summary === "object" &&
    !Array.isArray(summary) &&
    summary.initial
  ) {
    return summary.cleaned ? "Limpo" : "Auditado";
  }
  return "Importado";
}
export default function Analises() {
  const [rows, setRows] = useState<AnalysisListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    setLoading(true);
    setError("");
    listAnalyses()
      .then(setRows)
      .catch(() => setError("Não foi possível carregar o histórico."))
      .finally(() => setLoading(false));
  }, [attempt]);
  const filtered = rows.filter((r) =>
    r.filename.toLowerCase().includes(query.toLowerCase()),
  );
  async function erase(id: string) {
    if (!confirm("Excluir esta importação?")) return;
    try {
      await remove("analyses", id);
      setRows((r) => r.filter((x) => x.id !== id));
    } catch {
      setError("Falha ao excluir.");
    }
  }
  return (
    <>
      <PageHeading
        title="Histórico de análises"
        description="Acompanhe as planilhas que você importou."
        action={
          <Link className="primary" href="/">
            <Plus size={17} /> Nova análise
          </Link>
        }
      />
      <section className="panel">
        <div className="section-heading">
          <div>
            <h2>Importações</h2>
            <p>{rows.length} registros</p>
          </div>
          <label className="search">
            <Search size={16} />
            <input
              placeholder="Buscar arquivo"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
        </div>
        {error && (
          <p role="alert" className="error">
            {error}
            <button
              className="secondary"
              onClick={() => setAttempt((n) => n + 1)}
            >
              Tentar novamente
            </button>
          </p>
        )}
        {loading ? (
          <p className="empty">Carregando…</p>
        ) : filtered.length ? (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Arquivo</th>
                  <th>Linhas</th>
                  <th>Colunas</th>
                  <th>Data</th>
                  <th>Status</th>
                  <th>Ações</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((r) => (
                  <tr key={r.id}>
                    <td>
                      <span className="file-name">
                        <FileSpreadsheet size={16} />
                        {r.filename}
                      </span>
                    </td>
                    <td>{r.row_count}</td>
                    <td>{r.column_count}</td>
                    <td>
                      {new Date(r.created_at).toLocaleDateString("pt-BR")}
                    </td>
                    <td>
                      <span className="status-tag">{analysisStatus(r)}</span>
                    </td>
                    <td>
                      <div className="history-actions">
                        <Link
                          className="secondary"
                          href={"/analises/" + r.id}
                          aria-label={"Abrir " + r.filename}
                        >
                          Abrir <ArrowUpRight size={14} />
                        </Link>
                        <button
                          aria-label={"Excluir " + r.filename}
                          className="icon-button"
                          onClick={() => void erase(r.id)}
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : error ? null : (
          <div className="empty">
            <History size={30} />
            <h3>{query ? "Nenhum resultado" : "Seu histórico começa aqui"}</h3>
            <p>
              {query
                ? "Tente outro termo de busca."
                : "Importe sua primeira planilha para criar um registro."}
            </p>
            {!query && (
              <Link href="/" className="secondary">
                Importar planilha
              </Link>
            )}
          </div>
        )}
      </section>
    </>
  );
}
