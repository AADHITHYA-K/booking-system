import type { ReactNode } from "react";

export type DataTableColumn<T> = {
  key: string;
  header: ReactNode;
  align?: "left" | "right";
  className?: string;
  render: (row: T, index: number) => ReactNode;
};

export function DataTable<T>({
  columns,
  data,
  rowKey,
  onRowClick,
  emptyState,
  embedded = false,
}: {
  columns: DataTableColumn<T>[];
  data: T[];
  rowKey: (row: T) => string;
  onRowClick?: (row: T) => void;
  emptyState?: ReactNode;
  embedded?: boolean;
}) {
  if (data.length === 0 && emptyState) {
    return embedded ? (
      <>{emptyState}</>
    ) : (
      <div className="rf-card overflow-hidden">{emptyState}</div>
    );
  }

  return (
    <div
      className={
        embedded
          ? "w-full overflow-x-auto bg-[var(--surface)]"
          : "rf-table-wrapper"
      }
    >
      <table className="rf-table">
        <thead>
          <tr>
            {columns.map((col) => (
              <th
                key={col.key}
                className={`${col.align === "right" ? "text-right" : ""} ${
                  col.className || ""
                }`}
              >
                {col.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {data.map((row, rowIndex) => (
            <tr
              key={rowKey(row)}
              onClick={onRowClick ? () => onRowClick(row) : undefined}
              className={onRowClick ? "cursor-pointer" : undefined}
            >
              {columns.map((col) => (
                <td
                  key={col.key}
                  className={`${col.align === "right" ? "text-right" : ""} ${
                    col.className || ""
                  }`}
                >
                  {col.render(row, rowIndex)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
