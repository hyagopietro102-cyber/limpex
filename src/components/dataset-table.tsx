"use client";
import { useMemo, useState } from "react";
import {
  tableFeatures,
  useTable,
  createPaginatedRowModel,
  rowPaginationFeature,
  type PaginationState,
} from "@tanstack/react-table";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { Cell, DiffRow } from "@/types/dataset";

const features = tableFeatures({
  rowPaginationFeature,
  paginatedRowModel: createPaginatedRowModel(),
});
export type PreviewMode = "raw" | "diff" | "cleaned";
function show(value: Cell) {
  return value === null ? "∅ nulo" : value === "" ? "“” vazio" : String(value);
}

export function DatasetTable({
  headers,
  rows,
  mode,
}: {
  headers: string[];
  rows: DiffRow[];
  mode: PreviewMode;
}) {
  const [pagination, setPagination] = useState<PaginationState>({
    pageIndex: 0,
    pageSize: 10,
  });
  const [onlyChanges, setOnlyChanges] = useState(false);
  const data = useMemo(
    () =>
      rows
        .filter((row) => mode !== "cleaned" || !row.removed)
        .filter(
          (row) =>
            !(mode === "diff" && onlyChanges) ||
            row.removed ||
            row.changedColumns.length > 0,
        ),
    [rows, mode, onlyChanges],
  );
  const columns = useMemo(
    () => [
      {
        id: "row_number",
        header: "#",
        accessorFn: (row: DiffRow) => row.index + 1,
      },
      ...headers.map((header, i) => ({
        id: "col_" + i,
        header,
        accessorFn: (row: DiffRow) =>
          mode === "raw" ? row.original[i] : row.values[i],
      })),
    ],
    [headers, mode],
  );
  const pageCount = Math.max(1, Math.ceil(data.length / pagination.pageSize));
  const pageIndex = Math.min(pagination.pageIndex, pageCount - 1);
  const table = useTable({
    features,
    data,
    columns,
    state: { pagination: { ...pagination, pageIndex } },
    onPaginationChange: setPagination,
    getRowId: (row) => String(row.index),
    autoResetPageIndex: false,
  });
  return (
    <>
      <div className="table-toolbar">
        <span>{data.length.toLocaleString("pt-BR")} linhas exibíveis</span>
        {mode === "diff" && (
          <label className="inline-check">
            <input
              type="checkbox"
              checked={onlyChanges}
              onChange={(e) => {
                setOnlyChanges(e.target.checked);
                setPagination((p) => ({ ...p, pageIndex: 0 }));
              }}
            />{" "}
            Somente alterações
          </label>
        )}
        <label className="inline-check">
          Por página{" "}
          <select
            value={pagination.pageSize}
            onChange={(e) =>
              setPagination({ pageIndex: 0, pageSize: Number(e.target.value) })
            }
          >
            <option>10</option>
            <option>25</option>
            <option>50</option>
          </select>
        </label>
      </div>
      <div
        className="table-wrap data-grid"
        tabIndex={0}
        aria-label="Prévia dos dados"
      >
        <table>
          <thead>
            {table.getHeaderGroups().map((group) => (
              <tr key={group.id}>
                {group.headers.map((header) => (
                  <th key={header.id}>
                    <table.FlexRender header={header} />
                  </th>
                ))}
              </tr>
            ))}
          </thead>
          <tbody>
            {table.getRowModel().rows.map((row) => (
              <tr
                key={row.id}
                className={
                  mode === "diff" && row.original.removed ? "removed-row" : ""
                }
              >
                {row.getAllCells().map((cell, i) => {
                  if (i === 0)
                    return (
                      <td key={cell.id} className="row-index">
                        {row.original.index + 1}
                        {mode === "diff" && row.original.removed && (
                          <small className="removed-label">Excluída</small>
                        )}
                      </td>
                    );
                  const changed =
                    mode === "diff" &&
                    row.original.changedColumns.includes(i - 1);
                  const value =
                    mode === "raw"
                      ? row.original.original[i - 1]
                      : row.original.values[i - 1];
                  return (
                    <td
                      key={cell.id}
                      className={changed ? "diff-cell" : ""}
                      title={show(value)}
                    >
                      {changed ? (
                        <>
                          <del>{show(row.original.original[i - 1])}</del>
                          <span className="diff-after">{show(value)}</span>
                        </>
                      ) : (
                        show(value)
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
        {data.length === 0 && (
          <p className="table-empty">
            Nenhuma linha corresponde a esta visualização.
          </p>
        )}
      </div>
      <div className="table-pagination">
        <span>
          Página {pageIndex + 1} de {pageCount}
        </span>
        <div>
          <button
            className="secondary"
            aria-label="Página anterior"
            disabled={pageIndex === 0}
            onClick={() =>
              setPagination((p) => ({ ...p, pageIndex: pageIndex - 1 }))
            }
          >
            <ChevronLeft size={16} />
          </button>
          <button
            className="secondary"
            aria-label="Próxima página"
            disabled={pageIndex >= pageCount - 1}
            onClick={() =>
              setPagination((p) => ({ ...p, pageIndex: pageIndex + 1 }))
            }
          >
            <ChevronRight size={16} />
          </button>
        </div>
      </div>
    </>
  );
}
