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
  headers: string[];
  rows: Cell[][];
}
export type Analysis = {
  id: string;
  filename: string;
  row_count: number;
  column_count: number;
  audit_summary: Json;
  stats_report: Json;
  cleaning_log: Json;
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
