import type { Cell, Dataset } from "@/types/dataset";
import { z } from "zod";
const accepted = z
  .string()
  .regex(/\.(csv|xlsx|xls)$/i, "Escolha um arquivo .xlsx, .xls ou .csv.");
export async function parseFile(file: File): Promise<Dataset> {
  const validation = accepted.safeParse(file.name);
  if (!validation.success) throw new Error(validation.error.issues[0].message);
  let rows: Cell[][];
  if (/\.csv$/i.test(file.name)) {
    const Papa = (await import("papaparse")).default;
    const result = Papa.parse<Cell[]>(await file.text(), {
      skipEmptyLines: "greedy",
    });
    if (result.errors.length)
      throw new Error("CSV inválido: " + result.errors[0].message);
    rows = result.data;
  } else {
    const XLSX = await import("xlsx");
    const workbook = XLSX.read(await file.arrayBuffer(), { type: "array" });
    const sheet = workbook.Sheets[workbook.SheetNames[0]];
    if (!sheet) throw new Error("O arquivo não contém abas.");
    rows = XLSX.utils.sheet_to_json<Cell[]>(sheet, {
      header: 1,
      defval: null,
      blankrows: false,
      raw: false,
    });
  }
  const [header, ...data] = rows;
  if (!header || header.length === 0 || data.length < 10 || data.length > 5000)
    throw new Error(
      "A planilha deve conter cabeçalho e de 10 a 5.000 linhas de dados.",
    );
  const width = Math.max(header.length, ...data.map((row) => row.length));
  return {
    filename: file.name,
    headers: Array.from(
      { length: width },
      (_, i) => String(header[i] ?? "").trim() || "Coluna " + (i + 1),
    ),
    rows: data.map((row) =>
      Array.from({ length: width }, (_, i) => row[i] ?? null),
    ),
  };
}
