export interface Column<T> {
  header: string;
  cell: (row: T) => React.ReactNode;
  className?: string;
  isActions?: boolean;
}

interface TableProps<T> {
  columns: Column<T>[];
  rows: T[];
  rowKey: (row: T) => string;
  onRowClick?: (row: T) => void;
}

export function Table<T>({ columns, rows, rowKey, onRowClick }: TableProps<T>) {
  const fieldColumns = columns.filter((col) => !col.isActions);
  const actionColumns = columns.filter((col) => col.isActions);

  return (
    <>
      <div className="hidden overflow-x-auto rounded-lg border bg-card text-card-foreground shadow-sm md:block">
        <table className="w-full caption-bottom text-left text-sm">
          <thead className="border-b bg-muted/50">
            <tr>
              {columns.map((col) => (
                <th key={col.header} className={`h-12 px-4 text-left align-middle font-medium text-muted-foreground ${col.className ?? ""}`}>
                  {col.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="[&_tr:last-child]:border-0">
            {rows.map((row) => (
              <tr
                key={rowKey(row)}
                onClick={() => onRowClick?.(row)}
                className={`border-b transition-colors hover:bg-accent ${onRowClick ? "cursor-pointer" : ""}`}
              >
                {columns.map((col) => (
                  <td key={col.header} className={`p-4 align-middle text-foreground ${col.className ?? ""}`}>
                    {col.cell(row)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="space-y-3 md:hidden">
        {rows.map((row) => (
          <div
            key={rowKey(row)}
            onClick={() => onRowClick?.(row)}
            className={`rounded-lg border bg-card p-4 text-card-foreground shadow-sm ${
              onRowClick ? "cursor-pointer transition-colors hover:bg-accent" : ""
            }`}
          >
            <div className="space-y-2">
              {fieldColumns.map((col) => (
                <div key={col.header} className="flex items-start justify-between gap-2">
                  <span className="text-xs text-muted-foreground">{col.header}</span>
                  <span className="text-right text-sm text-foreground">{col.cell(row)}</span>
                </div>
              ))}
            </div>

            {actionColumns.length > 0 && (
              <div className="mt-3 border-t pt-3" onClick={(e) => e.stopPropagation()}>
                {actionColumns.map((col) => (
                  <div key={col.header}>{col.cell(row)}</div>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>
    </>
  );
}
