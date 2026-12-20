import type { Cell, ColumnType, AuditSummary } from "@/types/dataset";

const emptyTokens = new Set(["", "n/a", "n/i", "-", "sem info"]);
export function isMissing(value: Cell): boolean {
  return (
    value === null ||
    (typeof value === "string" &&
      emptyTokens.has(value.trim().toLocaleLowerCase("pt-BR")))
  );
}
export function parseCurrencyBR(value: Cell): number | null {
  if (typeof value !== "string") return null;
  const match = value
    .trim()
    .match(/^(-?)R\$\s*(-?)\s*((?:\d{1,3}(?:\.\d{3})+|\d+)(?:,\d{1,2})?)$/i);
  if (!match || (match[1] && match[2])) return null;
  const number = Number(
    (match[1] || match[2]) + match[3].replace(/\./g, "").replace(",", "."),
  );
  return Number.isFinite(number) ? number : null;
}
export function isoDate(value: Cell): string | null {
  if (typeof value !== "string") return null;
  const text = value.trim();
  const br = text.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  const iso = br
    ? [br[3], br[2], br[1]]
    : text.match(/^(\d{4})-(\d{2})-(\d{2})$/)?.slice(1);
  if (!iso) return null;
  const [year, month, day] = iso;
  const normalized = [year, month, day].join("-");
  const date = new Date(normalized + "T00:00:00Z");
  return !Number.isNaN(date.getTime()) &&
    date.toISOString().slice(0, 10) === normalized
    ? normalized
    : null;
}
function isNumber(value: Cell): boolean {
  if (typeof value === "number") return Number.isFinite(value);
  if (typeof value !== "string") return false;
  return (
    /^[+-]?(?:0|[1-9]\d*)(?:[.,]\d+)?$/.test(value.trim()) ||
    /^[+-]?[1-9]\d{0,2}(?:\.\d{3})+,\d+$/.test(value.trim())
  );
}
function isBoolean(value: Cell): boolean {
  return (
    typeof value === "boolean" ||
    (typeof value === "string" &&
      /^(true|false|sim|não|nao|verdadeiro|falso)$/i.test(value.trim()))
  );
}
export function cellKey(value: Cell): string {
  return JSON.stringify(value);
}
export function rowKey(row: readonly Cell[]): string {
  return JSON.stringify(row);
}
export function inferType(values: Cell[]): ColumnType {
  const present = values.filter((value) => !isMissing(value));
  if (!present.length) return "text";
  if (present.every(isBoolean)) return "boolean";
  if (present.every((value) => isoDate(value) !== null)) return "date";
  if (
    present.some((value) => parseCurrencyBR(value) !== null) &&
    present.every((value) => parseCurrencyBR(value) !== null || isNumber(value))
  )
    return "currency_br";
  if (present.every(isNumber)) return "number";
  const unique = new Set(present.map(cellKey)).size;
  return unique <= 20 && unique / present.length <= 0.5 ? "category" : "text";
}

export function auditRows(
  headers: string[],
  rows: readonly (readonly Cell[])[],
): AuditSummary {
  const seen = new Set<string>();
  let duplicateRows = 0;
  for (const row of rows) {
    const key = rowKey(row);
    if (seen.has(key)) duplicateRows++;
    else seen.add(key);
  }
  const columns = headers.map((name, index) => {
    const values = rows.map((row) => row[index] ?? null);
    const nulls = values.filter((value) => value === null).length;
    const falseEmpties = values.filter(
      (value) => value !== null && isMissing(value),
    ).length;
    const cardinality = new Set(
      values.filter((value) => !isMissing(value)).map(cellKey),
    ).size;
    return {
      name,
      type: inferType(values),
      nulls,
      falseEmpties,
      missing: nulls + falseEmpties,
      cardinality,
    };
  });
  return {
    rowCount: rows.length,
    columnCount: headers.length,
    missingCells: columns.reduce((total, col) => total + col.missing, 0),
    duplicateRows,
    columns,
  };
}
