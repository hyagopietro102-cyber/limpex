import { z } from "zod";
import type {
  Cell,
  CleaningRule,
  CleaningExample,
  CleaningResult,
} from "@/types/dataset";
import { isMissing, isoDate, parseCurrencyBR, rowKey } from "./audit";

export const ruleLabels = {
  trim: "Remover espaços nas pontas",
  currency_br: "Converter moeda brasileira",
  date: "Padronizar datas",
  normalize_text: "Normalizar texto",
  lower: "Converter em minúsculas",
  upper: "Converter em maiúsculas",
  nulls: "Converter vazios em nulo",
  deduplicate: "Remover linhas duplicadas",
  replace: "Substituição exata",
} as const;
export const ruleKinds = [
  "trim",
  "currency_br",
  "date",
  "normalize_text",
  "lower",
  "upper",
  "nulls",
  "deduplicate",
] as const;
const ruleSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.enum(ruleKinds), column: z.string().optional() }),
  z.object({
    kind: z.literal("replace"),
    column: z.string(),
    before: z.string(),
    after: z.string(),
  }),
]);
const exampleSchema = z.object({
  column: z.string(),
  before: z.string(),
  after: z.string(),
});
export function readRules(value: unknown): CleaningRule[] {
  return z.array(ruleSchema).parse(value);
}
export function readExamples(value: unknown): CleaningExample[] {
  return z.array(exampleSchema).parse(value);
}

export function ruleKey(rule: CleaningRule): string {
  return JSON.stringify([
    rule.kind,
    rule.column ?? null,
    ...(rule.kind === "replace" ? [rule.before, rule.after] : []),
  ]);
}

function transform(
  value: Cell,
  kind: Exclude<CleaningRule["kind"], "replace" | "deduplicate">,
): Cell {
  if (kind === "nulls") return isMissing(value) ? null : value;
  if (typeof value !== "string") return value;
  switch (kind) {
    case "trim":
      return value.trim();
    case "currency_br":
      return parseCurrencyBR(value) ?? value;
    case "date":
      return isoDate(value) ?? value;
    case "normalize_text":
      return value.normalize("NFC").trim().replace(/\s+/g, " ");
    case "lower":
      return value.toLocaleLowerCase("pt-BR");
    case "upper":
      return value.toLocaleUpperCase("pt-BR");
  }
}

export function inferRules(
  examples: CleaningExample[],
  generalize = false,
): CleaningRule[] {
  const groups = new Map<string, Map<string, string>>();
  for (const { column, before, after } of examples) {
    if (!column) throw new Error("Selecione uma coluna para os exemplos.");
    const group = groups.get(column) ?? new Map<string, string>();
    if (group.has(before) && group.get(before) !== after)
      throw new Error("Exemplos conflitantes para a mesma entrada.");
    group.set(before, after);
    groups.set(column, group);
  }
  const rules: CleaningRule[] = [];
  for (const [column, pairs] of groups) {
    const changed = [...pairs].filter(([before, after]) => before !== after);
    const candidates = (
      [
        "trim",
        "normalize_text",
        "lower",
        "upper",
        "currency_br",
        "date",
      ] as const
    ).filter((kind) =>
      [...pairs].every(
        ([before, after]) => String(transform(before, kind)) === after,
      ),
    );
    if (generalize && changed.length >= 2 && candidates.length === 1) {
      rules.push({ kind: candidates[0], column });
    } else
      for (const [before, after] of changed)
        rules.push({ kind: "replace", column, before, after });
  }
  return rules;
}

export function parsePastedRules(
  text: string,
  column: string,
): { rules: CleaningRule[]; examples: CleaningExample[] } {
  const rules: CleaningRule[] = [],
    examples: CleaningExample[] = [];
  const aliases: Record<string, (typeof ruleKinds)[number]> = {
    trim: "trim",
    "remover espaços": "trim",
    "moeda br": "currency_br",
    currency_br: "currency_br",
    datas: "date",
    date: "date",
    "normalizar texto": "normalize_text",
    normalize_text: "normalize_text",
    minúsculas: "lower",
    lower: "lower",
    maiúsculas: "upper",
    upper: "upper",
    nulos: "nulls",
    nulls: "nulls",
    duplicatas: "deduplicate",
    deduplicate: "deduplicate",
  };
  for (const [index, line] of text.split(/\r?\n/).entries()) {
    if (!line.trim()) continue;
    const arrow =
      line.match(/^(.*?)\s*(?:->|→)\s*(.*)$/) ??
      line.match(/^([^\t]*)\t([^\t]*)$/);
    if (arrow) {
      if (!column)
        throw new Error("Selecione a coluna para os exemplos colados.");
      examples.push({
        column,
        before: parseExampleText(arrow[1]),
        after: parseExampleText(arrow[2]),
      });
      continue;
    }
    const command = line.trim().toLocaleLowerCase("pt-BR");
    const kind = Object.hasOwn(aliases, command) ? aliases[command] : undefined;
    if (!kind)
      throw new Error(
        "Regra não reconhecida na linha " + (index + 1) + ": " + line.trim(),
      );
    rules.push(kind === "deduplicate" || !column ? { kind } : { kind, column });
  }
  return { rules, examples };
}

function parseExampleText(text: string): string {
  const value = text.trim();
  if (!value.startsWith('"')) return value;
  try {
    const parsed = JSON.parse(value);
    if (typeof parsed === "string") return parsed;
  } catch {}
  throw new Error(
    "Use aspas duplas válidas para preservar espaços no exemplo.",
  );
}

function replaceValue(before: Cell, after: string): Cell {
  if (
    typeof before === "number" &&
    /^[+-]?(?:0|[1-9]\d*)(?:\.\d+)?$/.test(after)
  ) {
    const number = Number(after);
    if (Number.isFinite(number)) return number;
  }
  if (typeof before === "boolean" && /^(true|false)$/i.test(after))
    return after.toLowerCase() === "true";
  return after;
}

export function cleanRows(
  rawRows: readonly (readonly Cell[])[],
  headers: string[],
  rules: CleaningRule[],
): CleaningResult {
  const working = rawRows.map((row) => [...row]);
  const log: CleaningResult["cleaningLog"] = [];
  const replacements = rules.filter((rule) => rule.kind === "replace");
  // Exact pairs are evaluated against original cells, once, so A -> B and B -> C do not cascade.
  if (replacements.length) {
    const lookup = new Map<string, Map<string, string>>();
    for (const rule of replacements) {
      const map = lookup.get(rule.column) ?? new Map<string, string>();
      if (map.has(rule.before) && map.get(rule.before) !== rule.after)
        throw new Error("Substituições conflitantes.");
      map.set(rule.before, rule.after);
      lookup.set(rule.column, map);
    }
    for (const [column, map] of lookup) {
      const index = headers.indexOf(column);
      if (index < 0) {
        log.push({ rule: "replace", column, changedCells: 0, removedRows: 0 });
        continue;
      }
      let changedCells = 0;
      for (const row of working) {
        const before = row[index];
        if (before !== null && map.has(String(before))) {
          const after = replaceValue(before, map.get(String(before))!);
          if (!Object.is(before, after)) {
            row[index] = after;
            changedCells++;
          }
        }
      }
      log.push({ rule: "replace", column, changedCells, removedRows: 0 });
    }
  }
  for (const rule of rules) {
    if (rule.kind === "replace" || rule.kind === "deduplicate") continue;
    const indices = rule.column
      ? [headers.indexOf(rule.column)].filter((i) => i >= 0)
      : headers.map((_, i) => i);
    let changedCells = 0;
    for (const row of working)
      for (const i of indices) {
        const before = row[i],
          after = transform(before, rule.kind);
        if (!Object.is(before, after)) {
          row[i] = after;
          changedCells++;
        }
      }
    log.push({
      rule: rule.kind,
      column: rule.column ?? "Todas",
      changedCells,
      removedRows: 0,
    });
  }
  const removed = new Set<number>(),
    seen = new Set<string>();
  if (rules.some((rule) => rule.kind === "deduplicate")) {
    for (const [index, row] of working.entries()) {
      const key = rowKey(row);
      if (seen.has(key)) removed.add(index);
      else seen.add(key);
    }
    log.push({
      rule: "deduplicate",
      column: "Todas",
      changedCells: 0,
      removedRows: removed.size,
    });
  }
  const diff = working.map((values, index) => {
    const original = [...rawRows[index]];
    const changedColumns = values.flatMap((value, col) =>
      Object.is(value, original[col]) ? [] : [col],
    );
    return {
      index,
      original,
      values,
      changedColumns,
      removed: removed.has(index),
    };
  });
  return {
    cleanedRows: working.filter((_, index) => !removed.has(index)),
    cleaningLog: log,
    diff,
    changedCells: diff.reduce((sum, row) => sum + row.changedColumns.length, 0),
    removedRows: removed.size,
  };
}
