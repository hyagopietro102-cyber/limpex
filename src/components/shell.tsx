"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ThemeProvider, useTheme } from "next-themes";
import {
  ScanLine,
  Plus,
  History,
  Layers3,
  Settings2,
  Sun,
  Moon,
  PanelTop,
  Database,
} from "lucide-react";
const links = [
  { href: "/", label: "Nova análise", icon: Plus },
  { href: "/analises", label: "Histórico", icon: History },
  { href: "/templates", label: "Templates", icon: Layers3 },
  { href: "/configuracoes", label: "Configurações", icon: Settings2 },
];
function Frame({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const current = links.find(
    (link) =>
      link.href === path ||
      (link.href !== "/" && path.startsWith(link.href + "/")),
  );
  const { setTheme } = useTheme();
  return (
    <div className="workspace">
      <aside className="sidebar">
        <Link href="/" className="brand">
          <span className="brand-icon">
            <ScanLine size={22} />
          </span>
          <span>
            limpex<span className="brand-dot">.</span>
          </span>
        </Link>
        <div className="nav-label">WORKSPACE</div>
        <nav>
          {links.map(({ href, label, icon: Icon }) => (
            <Link
              key={href}
              className={"nav-link " + (current?.href === href ? "active" : "")}
              href={href}
              aria-current={current?.href === href ? "page" : undefined}
            >
              <Icon size={18} />
              <span>{label}</span>
            </Link>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="workspace-status">
            <Database size={15} />
            <span>Ambiente de dados</span>
          </div>
          <span className="version">Limpex · v0.1</span>
        </div>
      </aside>
      <div className="main-area">
        <header className="topbar">
          <div className="breadcrumb">
            <PanelTop size={16} />
            <span>Workspace</span>
            <span className="slash">/</span>
            <strong>
              {path.startsWith("/analises/") ? "Dashboard" : current?.label}
            </strong>
          </div>
          <div className="theme-mini">
            <button
              aria-label="Tema claro"
              title="Tema claro"
              onClick={() => setTheme("light")}
            >
              <Sun size={17} />
            </button>
            <button
              aria-label="Tema escuro"
              title="Tema escuro"
              onClick={() => setTheme("dark")}
            >
              <Moon size={17} />
            </button>
          </div>
        </header>
        <main>{children}</main>
      </div>
    </div>
  );
}
export function Shell({ children }: { children: React.ReactNode }) {
  return (
    <ThemeProvider attribute="class" defaultTheme="dark" enableSystem>
      <Frame>{children}</Frame>
    </ThemeProvider>
  );
}
