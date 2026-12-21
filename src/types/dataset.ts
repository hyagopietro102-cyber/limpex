export type Json =
  | string
  | number
  | boolean
  | null
  | Json[]
  | { [key: string]: Json | undefined };
export type Cell = string | number | boolean | null;
export interface Dataset {
  filename: string;
  sheetName?: string;
  headers: string[];
  rows: Cell[][];
}
export type ColumnType =
  "number" | "currency_br" | "date" | "category" | "text" | "boolean";
export type ColumnAudit = {
  name: string;
  type: ColumnType;
  nulls: number;
  falseEmpties: number;
  missing: number;
  cardinality: number;
};
export type AuditSummary = {
  rowCount: number;
  columnCount: number;
  missingCells: number;
  duplicateRows: number;
  columns: ColumnAudit[];
};
export type CleaningRule =
  | {
      kind:
        | "trim"
        | "currency_br"
        | "date"
        | "normalize_text"
        | "lower"
        | "upper"
        | "nulls"
        | "deduplicate";
      column?: string;
    }
  | { kind: "replace"; column: string; before: string; after: string };
export type CleaningExample = { column: string; before: string; after: string };
export type CleaningLogEntry = {
  rule: CleaningRule["kind"];
  column: string;
  changedCells: number;
  removedRows: number;
};
export type DiffRow = {
  index: number;
  original: Cell[];
  values: Cell[];
  changedColumns: number[];
  removed: boolean;
};
export type CleaningResult = {
  cleanedRows: Cell[][];
  cleaningLog: CleaningLogEntry[];
  diff: DiffRow[];
  changedCells: number;
  removedRows: number;
};
export type Analysis = {
  id: string;
  filename: string;
  row_count: number;
  column_count: number;
  audit_summary: Json;
  stats_report: Json;
  cleaning_log: Json;
  cleaned_data: Json | null;
  created_at: string;
};
export type CleaningTemplate = {
  id: string;
  name: string;
  description: string;
  rules_json: Json;
  examples_json: Json;
  created_at: string;
};
type Table<T> = {
  Row: T & { owner_id: string };
  Insert: T & { owner_id?: string };
  Update: Partial<T & { owner_id: string }>;
  Relationships: [];
};
export type Database = {
  public: {
    Tables: {
      analyses: Table<Analysis>;
      cleaning_templates: Table<CleaningTemplate>;
    };
    Views: Record<never, never>;
    Functions: Record<never, never>;
    Enums: Record<never, never>;
    CompositeTypes: Record<never, never>;
  };
};
