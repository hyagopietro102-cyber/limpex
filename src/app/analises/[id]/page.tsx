"use client";
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { LoaderCircle, FileQuestion } from "lucide-react";
import { getAnalysis } from "@/lib/storage";
import type { Analysis } from "@/types/dataset";
import { AnalysisDashboard } from "@/components/analysis-dashboard";

export default function AnalysisPage() {
  const { id } = useParams<{ id: string }>();
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    setAnalysis(null);
    if (
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        id,
      )
    ) {
      setLoading(false);
      return;
    }
    getAnalysis(id)
      .then((result) => {
        if (active) setAnalysis(result);
      })
      .catch(() => {
        if (active) setError("Não foi possível carregar a análise.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [id, attempt]);
  if (loading)
    return (
      <section className="panel empty" role="status">
        <LoaderCircle className="spin" size={27} />
        <h2>Carregando análise…</h2>
      </section>
    );
  if (error || !analysis)
    return (
      <section className="panel empty">
        <FileQuestion size={30} />
        <h2>{error || "Análise não encontrada"}</h2>
        <p>
          {error
            ? "Verifique a conexão e tente novamente."
            : "O registro pode ter sido excluído ou pertencer a outra sessão."}
        </p>
        {error && (
          <button className="primary" onClick={() => setAttempt((n) => n + 1)}>
            Tentar novamente
          </button>
        )}
        <Link href="/analises" className="secondary">
          Voltar ao histórico
        </Link>
      </section>
    );
  return <AnalysisDashboard key={analysis.id} analysis={analysis} />;
}
