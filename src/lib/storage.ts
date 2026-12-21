import { supabase } from "./supabase";
import type { Analysis, CleaningTemplate } from "@/types/dataset";
type Collections = { analyses: Analysis; cleaning_templates: CleaningTemplate };
export type AnalysisListItem = Pick<
  Analysis,
  | "id"
  | "filename"
  | "row_count"
  | "column_count"
  | "created_at"
  | "audit_summary"
>;
const memory = new Map<string, string>();
const storageKey = (table: keyof Collections) => "limpex.v1." + table;
function read<K extends keyof Collections>(table: K): Collections[K][] {
  try {
    return JSON.parse(
      memory.get(table) ?? localStorage.getItem(storageKey(table)) ?? "[]",
    );
  } catch {
    return JSON.parse(memory.get(table) ?? "[]");
  }
}
function write<K extends keyof Collections>(table: K, rows: Collections[K][]) {
  const value = JSON.stringify(rows);
  try {
    localStorage.setItem(storageKey(table), value);
    memory.delete(table);
  } catch {
    memory.set(table, value);
  }
}
async function hasSession() {
  return !!(await supabase?.auth.getSession())?.data.session;
}
export async function listAnalyses(): Promise<AnalysisListItem[]> {
  if (supabase && (await hasSession())) {
    const result = await supabase
      .from("analyses")
      .select("id,filename,row_count,column_count,created_at,audit_summary")
      .order("created_at", { ascending: false });
    if (result.error) throw result.error;
    return result.data ?? [];
  }
  return read("analyses").map(
    ({ id, filename, row_count, column_count, created_at, audit_summary }) => ({
      id,
      filename,
      row_count,
      column_count,
      created_at,
      audit_summary,
    }),
  );
}
export async function getAnalysis(id: string): Promise<Analysis | null> {
  if (supabase && (await hasSession())) {
    const result = await supabase
      .from("analyses")
      .select("*")
      .eq("id", id)
      .maybeSingle();
    if (result.error) throw result.error;
    return result.data;
  }
  return read("analyses").find((item) => item.id === id) ?? null;
}
export async function list<K extends keyof Collections>(
  table: K,
): Promise<Collections[K][]> {
  if (supabase && (await hasSession())) {
    const { data, error } = await supabase
      .from(table)
      .select("*")
      .order("created_at", { ascending: false });
    if (error) throw error;
    return (data ?? []) as unknown as Collections[K][];
  }
  return read(table);
}
export async function save<K extends keyof Collections>(
  table: K,
  item: Collections[K],
) {
  if (supabase && (await hasSession())) {
    const { error } =
      table === "analyses"
        ? await supabase.from("analyses").upsert(item as Analysis)
        : await supabase
            .from("cleaning_templates")
            .upsert(item as CleaningTemplate);
    if (error) throw error;
    return;
  }
  write(table, [item, ...read(table).filter((row) => row.id !== item.id)]);
}
export async function remove<K extends keyof Collections>(
  table: K,
  id: string,
) {
  if (supabase && (await hasSession())) {
    const { error } =
      table === "analyses"
        ? await supabase.from("analyses").delete().eq("id", id)
        : await supabase.from("cleaning_templates").delete().eq("id", id);
    if (error) throw error;
    return;
  }
  write(
    table,
    read(table).filter((row) => row.id !== id),
  );
}
