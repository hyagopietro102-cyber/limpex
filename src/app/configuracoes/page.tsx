"use client";
import { useState, useEffect } from "react";
import { useTheme } from "next-themes";
import * as RadioGroup from "@radix-ui/react-radio-group";
import { Moon, Sun, Monitor, Database, CheckCircle2 } from "lucide-react";
import { PageHeading } from "@/components/page-heading";
import { supabase } from "@/lib/supabase";
export default function Config() {
  const { theme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  const [status, setStatus] = useState("Verificando…");
  const [session, setSession] = useState(false);
  const [busy, setBusy] = useState(false);
  const [anonymousEnabled, setAnonymousEnabled] = useState(false);
  useEffect(() => {
    setMounted(true);
    if (!supabase) {
      setStatus("Modo local · credenciais ausentes");
      return;
    }
    supabase.auth
      .getSession()
      .then(async ({ data }) => {
        setSession(!!data.session);
        if (!data.session) {
          const response = await fetch(
            process.env.NEXT_PUBLIC_SUPABASE_URL + "/auth/v1/settings",
            { headers: { apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY! } },
          );
          if (!response.ok) throw new Error("Conexão indisponível");
          const settings = await response.json();
          const enabled = settings.external?.anonymous_users === true;
          setAnonymousEnabled(enabled);
          setStatus(
            enabled
              ? "Conectado · modo local"
              : "Conectado · sessão anônima desativada",
          );
          return;
        }
        const result = await supabase!.from("analyses").select("id").limit(1);
        setStatus(
          result.error
            ? "Configurado · banco indisponível"
            : "Conectado · sessão privada",
        );
      })
      .catch(() => setStatus("Banco indisponível"));
  }, []);
  async function connect() {
    if (!supabase) return;
    setBusy(true);
    try {
      const { error } = await supabase.auth.signInAnonymously();
      if (error) throw error;
      setSession(true);
      setStatus("Conectado · sessão privada");
    } catch {
      setStatus("Sessão anônima indisponível · modo local");
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <PageHeading
        title="Configurações"
        description="Personalize seu ambiente e confira a conexão de dados."
      />
      <section className="panel settings-panel">
        <h2>Aparência</h2>
        <p>Escolha como o Limpex deve aparecer no seu dispositivo.</p>
        <RadioGroup.Root
          className="theme-options"
          aria-label="Tema"
          value={mounted ? theme : "dark"}
          onValueChange={setTheme}
        >
          {[
            { id: "dark", label: "Escuro", Icon: Moon },
            { id: "light", label: "Claro", Icon: Sun },
            { id: "system", label: "Sistema", Icon: Monitor },
          ].map(({ id, label, Icon }) => (
            <RadioGroup.Item
              key={id}
              value={id}
              className={
                "theme-option " + (mounted && theme === id ? "selected" : "")
              }
            >
              <Icon size={23} />
              <span>{label}</span>
              {mounted && theme === id && <CheckCircle2 size={16} />}
            </RadioGroup.Item>
          ))}
        </RadioGroup.Root>
      </section>
      <section className="panel settings-panel">
        <h2>Conexão Supabase</h2>
        <p>Armazenamento de metadados e templates.</p>
        <div className="connection">
          <Database size={23} />
          <div>
            <strong>{status}</strong>
            <p>
              {session
                ? "Registros vinculados à sessão privada."
                : "Os registros locais permanecem neste navegador."}
            </p>
          </div>
        </div>
        {supabase && !session && anonymousEnabled && (
          <button
            className="secondary"
            disabled={busy}
            onClick={() => void connect()}
          >
            {busy ? "Conectando…" : "Ativar sessão privada"}
          </button>
        )}
      </section>
    </>
  );
}
