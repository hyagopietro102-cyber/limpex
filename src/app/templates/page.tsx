"use client";
import { useEffect, useState } from "react";
import { Layers3, Plus, Trash2, Search } from "lucide-react";
import { PageHeading } from "@/components/page-heading";
import { list, save, remove } from "@/lib/storage";
import type { CleaningTemplate } from "@/types/dataset";
export default function Templates() {
  const [rows, setRows] = useState<CleaningTemplate[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState<CleaningTemplate | null>(null);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [busy, setBusy] = useState(false);
  const [query, setQuery] = useState("");
  const [attempt, setAttempt] = useState(0);
  const filtered = rows.filter((row) =>
    (row.name + " " + row.description)
      .toLocaleLowerCase("pt-BR")
      .includes(query.toLocaleLowerCase("pt-BR")),
  );
  useEffect(() => {
    setLoading(true);
    setError("");
    list("cleaning_templates")
      .then(setRows)
      .catch(() => setError("Não foi possível carregar os templates."))
      .finally(() => setLoading(false));
  }, [attempt]);
  function open(row?: CleaningTemplate) {
    setEditing(
      row ?? {
        id: crypto.randomUUID(),
        name: "",
        description: "",
        rules_json: [],
        examples_json: [],
        created_at: new Date().toISOString(),
      },
    );
    setName(row?.name ?? "");
    setDescription(row?.description ?? "");
  }
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!editing || !name.trim()) return;
    setBusy(true);
    try {
      const item = {
        ...editing,
        name: name.trim(),
        description: description.trim(),
      };
      await save("cleaning_templates", item);
      setRows((r) => [item, ...r.filter((x) => x.id !== item.id)]);
      setEditing(null);
    } catch {
      setError("Falha ao salvar o template.");
    } finally {
      setBusy(false);
    }
  }
  async function erase(id: string) {
    if (!confirm("Excluir este template?")) return;
    try {
      await remove("cleaning_templates", id);
      setRows((r) => r.filter((x) => x.id !== id));
    } catch {
      setError("Falha ao excluir.");
    }
  }
  return (
    <>
      <PageHeading
        title="Templates de limpeza"
        description="Organize estruturas reutilizáveis para suas futuras regras de limpeza."
        action={
          <button className="primary" onClick={() => open()}>
            <Plus size={17} /> Novo template
          </button>
        }
      />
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
      {editing && (
        <form className="panel form-panel" onSubmit={submit}>
          <h2>{editing.name ? "Editar template" : "Novo template"}</h2>
          <label>
            Nome
            <input
              required
              maxLength={120}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </label>
          <label>
            Descrição
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </label>
          <div className="form-actions">
            <button
              className="secondary"
              type="button"
              onClick={() => setEditing(null)}
            >
              Cancelar
            </button>
            <button className="primary" disabled={busy} type="submit">
              Salvar template
            </button>
          </div>
        </form>
      )}
      <section className="panel">
        <div className="section-heading">
          <div>
            <h2>Biblioteca de templates</h2>
            <p>{rows.length} templates</p>
          </div>
          <label className="search">
            <Search size={16} />
            <input
              aria-label="Buscar template"
              placeholder="Buscar template"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
        </div>
        {loading ? (
          <p className="empty">Carregando…</p>
        ) : filtered.length ? (
          <div className="template-list">
            {filtered.map((row) => (
              <div className="template-row" key={row.id}>
                <Layers3 size={20} />
                <div>
                  <h3>{row.name}</h3>
                  <p>{row.description || "Sem descrição"}</p>
                  <small className="template-count">
                    {Array.isArray(row.rules_json) ? row.rules_json.length : 0}{" "}
                    regras ·{" "}
                    {Array.isArray(row.examples_json)
                      ? row.examples_json.length
                      : 0}{" "}
                    exemplos
                  </small>
                </div>
                <button className="secondary" onClick={() => open(row)}>
                  Editar
                </button>
                <button
                  className="icon-button"
                  aria-label={"Excluir " + row.name}
                  onClick={() => void erase(row.id)}
                >
                  <Trash2 size={17} />
                </button>
              </div>
            ))}
          </div>
        ) : error ? null : (
          <div className="empty">
            <Layers3 size={30} />
            <h3>{query ? "Nenhum resultado" : "Nenhum template criado"}</h3>
            <p>
              {query
                ? "Tente outro termo de busca."
                : "Crie uma estrutura para reutilizar em suas análises."}
            </p>
            {!query && (
              <button className="secondary" onClick={() => open()}>
                Criar template
              </button>
            )}
          </div>
        )}
      </section>
    </>
  );
}
