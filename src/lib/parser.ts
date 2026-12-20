import type { Cell, Dataset } from "@/types/dataset";

export type WorkbookSource = {
  filename: string;
  sheets: string[];
  encoding?: string;
  separator?: string;
  readSheet: (name: string) => Dataset;
};

function decodeCsv(bytes: Uint8Array): { text: string; encoding: string } {
  const bom =
    bytes[0] === 0xff && bytes[1] === 0xfe
      ? "utf-16le"
      : bytes[0] === 0xfe && bytes[1] === 0xff
        ? "utf-16be"
        : null;
  if (bom) return { text: new TextDecoder(bom).decode(bytes), encoding: bom };
  // UTF-16 without BOM commonly has zero bytes in one byte position.
  const sample = bytes.subarray(0, 1024);
  let even = 0,
    odd = 0;
  for (let i = 0; i < sample.length; i++) {
    if (sample[i] === 0) i % 2 ? odd++ : even++;
  }
  if (
    sample.length >= 8 &&
    Math.max(even, odd) > sample.length / 4 &&
    Math.min(even, odd) < sample.length / 12
  ) {
    const encoding = odd > even ? "utf-16le" : "utf-16be";
    return { text: new TextDecoder(encoding).decode(bytes), encoding };
  }
  try {
    return {
      text: new TextDecoder("utf-8", { fatal: true }).decode(bytes),
      encoding: "UTF-8",
    };
  } catch {
    return {
      text: new TextDecoder("windows-1252").decode(bytes),
      encoding: "Windows-1252",
    };
  }
}

function toDataset(
  filename: string,
  rows: Cell[][],
  sheetName?: string,
): Dataset {
  const [header, ...data] = rows;
  if (!header?.length || data.length < 10 || data.length > 5000) {
    throw new Error(
      "A planilha deve conter cabeçalho e de 10 a 5.000 linhas de dados.",
    );
  }
  const width = data.reduce(
    (max, row) => Math.max(max, row.length),
    header.length,
  );
  const used = new Set<string>();
  const headers = Array.from({ length: width }, (_, index) => {
    const base = String(header[index] ?? "").trim() || "Coluna " + (index + 1);
    let name = base;
    for (let suffix = 2; used.has(name); suffix++)
      name = base + " (" + suffix + ")";
    used.add(name);
    return name;
  });
  return {
    filename,
    sheetName,
    headers,
    rows: data.map((row) =>
      Array.from({ length: width }, (_, i) => row[i] ?? null),
    ),
  };
}

export async function openFile(file: File): Promise<WorkbookSource> {
  if (!/\.(csv|xlsx|xls)$/i.test(file.name))
    throw new Error("Escolha um arquivo .xlsx, .xls ou .csv.");
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (/\.csv$/i.test(file.name)) {
    const Papa = (await import("papaparse")).default;
    const { text, encoding } = decodeCsv(bytes);
    const parsed = Papa.parse<string[]>(text, {
      skipEmptyLines: "greedy",
      delimitersToGuess: [",", ";", "\t", "|"],
    });
    const error = parsed.errors.find(
      (issue) => issue.code !== "UndetectableDelimiter",
    );
    if (error) throw new Error("CSV inválido: " + error.message);
    const dataset = toDataset(file.name, parsed.data);
    return {
      filename: file.name,
      sheets: [],
      encoding,
      separator: parsed.meta.delimiter,
      readSheet: () => dataset,
    };
  }
  const XLSX = await import("xlsx");
  const workbook = XLSX.read(bytes, {
    type: "array",
    cellDates: true,
    cellNF: true,
  });
  if (!workbook.SheetNames.length)
    throw new Error("O arquivo não contém abas.");
  return {
    filename: file.name,
    sheets: workbook.SheetNames,
    readSheet(name) {
      const sheet = workbook.Sheets[name];
      if (!workbook.SheetNames.includes(name) || !sheet)
        throw new Error("Aba inválida.");
      const rows = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
        header: 1,
        defval: null,
        blankrows: false,
        raw: true,
      });
      const formatted = XLSX.utils.sheet_to_json<string[]>(sheet, {
        header: 1,
        defval: "",
        blankrows: false,
        raw: false,
      });
      const values = rows.map((row, i) =>
        row.map((value, j): Cell => {
          if (value instanceof Date) return value.toISOString().slice(0, 10);
          if (typeof value === "number" && /R\$/.test(formatted[i]?.[j] ?? ""))
            return formatted[i][j];
          if (
            typeof value === "number" ||
            typeof value === "boolean" ||
            typeof value === "string"
          )
            return value;
          return value == null ? null : String(value);
        }),
      );
      return toDataset(file.name, values, name);
    },
  };
}

export async function parseFile(
  file: File,
  sheetName?: string,
): Promise<Dataset> {
  const source = await openFile(file);
  return source.readSheet(sheetName ?? source.sheets[0] ?? "");
}
