import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  flexRender,
  getCoreRowModel,
  getSortedRowModel,
  useReactTable,
  type Column,
  type ColumnDef,
  type Row,
  type RowSelectionState,
  type SortingState,
  type VisibilityState,
} from "@tanstack/react-table";
import { useVirtualizer } from "@tanstack/react-virtual";
import { ArrowDown, ArrowUp, ChevronsUpDown, Columns3, X } from "lucide-react";
import { useUrlState } from "@/hooks/useUrlState";
import { useFitToViewport } from "@/hooks/useFitToViewport";
import { Checkbox } from "@/components/ui/checkbox";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { EmptyState, ErrorState } from "./States";

declare module "@tanstack/react-table" {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  interface ColumnMeta<TData, TValue> {
    /** Header text for the column chooser when the header is not a string. */
    label?: string;
    className?: string;
    /** Right-align numbers. */
    numeric?: boolean;
    /** Column cannot be hidden from the chooser. */
    pinned?: boolean;
  }
}

const VIRTUALISE_ABOVE = 200; // spec 11

/**
 * TanStack Table wrapper (spec 7): sorting (in the URL), column chooser, row selection with bulk bar,
 * sticky header, skeleton rows, empty and error states, row virtualisation above 200 rows.
 * The `footer` (e.g. InfiniteListFooter) renders inside the scroll area so auto-load triggers at the end.
 */
export function DataTable<T>({
  id,
  columns,
  data,
  getRowId,
  isLoading,
  isRefreshing,
  error,
  onRetry,
  onRowClick,
  selectable,
  bulkActions,
  empty,
  footer,
  defaultHidden = [],
  className,
  maxHeight,
}: {
  /** Stable id: persists column visibility per table. */
  id: string;
  columns: ColumnDef<T, unknown>[];
  data: T[];
  getRowId: (row: T) => string;
  isLoading?: boolean;
  /** Previous rows are shown dimmed while new filter results load (spec 4.3). */
  isRefreshing?: boolean;
  error?: unknown;
  onRetry?: () => void;
  onRowClick?: (row: T) => void;
  selectable?: boolean;
  bulkActions?: (rows: T[], clear: () => void) => ReactNode;
  empty?: ReactNode;
  footer?: ReactNode;
  defaultHidden?: string[];
  className?: string;
  /** Fixed max height for the scroll area. Default: fill the window down to its bottom edge. */
  maxHeight?: string;
}) {
  const url = useUrlState();
  const sortParam = url.get("sort");
  const sorting: SortingState = useMemo(
    () => (sortParam ? [{ id: sortParam.replace(/^-/, ""), desc: sortParam.startsWith("-") }] : []),
    [sortParam],
  );

  const storageKey = `bluekup.table.${id}.columns`;
  const [visibility, setVisibility] = useState<VisibilityState>(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      if (saved) return JSON.parse(saved);
    } catch {
      /* ignore */
    }
    return Object.fromEntries(defaultHidden.map((c) => [c, false]));
  });
  useEffect(() => localStorage.setItem(storageKey, JSON.stringify(visibility)), [storageKey, visibility]);

  const [rowSelection, setRowSelection] = useState<RowSelectionState>({});

  const allColumns = useMemo<ColumnDef<T, unknown>[]>(() => {
    if (!selectable) return columns;
    const select: ColumnDef<T, unknown> = {
      id: "__select",
      size: 40,
      enableSorting: false,
      enableHiding: false,
      meta: { pinned: true },
      header: ({ table }) => (
        <Checkbox
          aria-label="Select all"
          checked={table.getIsAllRowsSelected() ? true : table.getIsSomeRowsSelected() ? "indeterminate" : false}
          onCheckedChange={(v) => table.toggleAllRowsSelected(Boolean(v))}
        />
      ),
      cell: ({ row }) => (
        <Checkbox
          aria-label="Select row"
          checked={row.getIsSelected()}
          onCheckedChange={(v) => row.toggleSelected(Boolean(v))}
          onClick={(e) => e.stopPropagation()}
        />
      ),
    };
    return [select, ...columns];
  }, [columns, selectable]);

  const table = useReactTable({
    data,
    columns: allColumns,
    getRowId,
    state: { sorting, columnVisibility: visibility, rowSelection },
    onSortingChange: (updater) => {
      const next = typeof updater === "function" ? updater(sorting) : updater;
      const s = next[0];
      url.set({ sort: s ? `${s.desc ? "-" : ""}${s.id}` : null });
    },
    onColumnVisibilityChange: setVisibility,
    onRowSelectionChange: setRowSelection,
    enableRowSelection: selectable,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
  });

  const rows = table.getRowModel().rows;
  const selectedRows = table.getSelectedRowModel().rows.map((r) => r.original);
  const clearSelection = () => setRowSelection({});

  const scrollRef = useRef<HTMLDivElement>(null);
  const fitPx = useFitToViewport(scrollRef, { enabled: !maxHeight });
  const fitHeight = fitPx ? `${fitPx}px` : undefined;
  const virtual = rows.length > VIRTUALISE_ABOVE;
  const virtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => 48,
    overscan: 12,
    enabled: virtual,
  });
  const vItems = virtual ? virtualizer.getVirtualItems() : [];
  const padTop = virtual && vItems.length ? vItems[0].start : 0;
  const padBottom = virtual && vItems.length ? virtualizer.getTotalSize() - vItems[vItems.length - 1].end : 0;
  const visibleRows: Row<T>[] = virtual ? vItems.map((v) => rows[v.index]) : rows;
  const colCount = table.getVisibleLeafColumns().length;

  const hideable = table.getAllLeafColumns().filter((c) => c.getCanHide() && !c.columnDef.meta?.pinned);
  const chooser = hideable.length > 0;
  const spanCount = colCount + (chooser ? 1 : 0);

  return (
    <div className={cn("relative overflow-hidden rounded-[var(--radius-card)] border bg-card", className)}>
      {/* Toolbar: bulk bar replaces it when rows are selected */}
      {selectable && selectedRows.length > 0 ? (
        <div className="flex h-12 items-center gap-3 border-b bg-primary-soft/60 px-3 animate-in fade-in-0 duration-150">
          <span className="text-sm font-medium tabular">{selectedRows.length} selected</span>
          <div className="flex flex-wrap items-center gap-2">{bulkActions?.(selectedRows, clearSelection)}</div>
          <Button variant="ghost" size="sm" className="ml-auto" onClick={clearSelection}>
            <X /> Clear
          </Button>
        </div>
      ) : null}

      <div ref={scrollRef} className="overflow-auto overscroll-contain" style={{ maxHeight: maxHeight ?? fitHeight }}>
        <table className="w-full border-separate border-spacing-0 text-sm">
          <thead className="sticky top-0 z-10 bg-card/95 backdrop-blur-sm">
            {table.getHeaderGroups().map((hg) => (
              <tr key={hg.id}>
                {hg.headers.map((h) => {
                  const sortable = h.column.getCanSort();
                  const dir = h.column.getIsSorted();
                  return (
                    <th
                      key={h.id}
                      scope="col"
                      aria-sort={dir === "asc" ? "ascending" : dir === "desc" ? "descending" : undefined}
                      style={{ width: h.column.columnDef.size }}
                      className={cn(
                        "h-10 border-b px-3 text-left text-xs font-medium whitespace-nowrap text-muted-foreground first:pl-4",
                        h.column.columnDef.meta?.numeric && "text-right",
                        h.column.columnDef.meta?.className,
                      )}
                    >
                      {h.isPlaceholder ? null : sortable ? (
                        <button
                          type="button"
                          className="-mx-1 inline-flex items-center gap-1 rounded px-1 py-0.5 hover:text-foreground"
                          onClick={h.column.getToggleSortingHandler()}
                        >
                          {flexRender(h.column.columnDef.header, h.getContext())}
                          {dir === "asc" ? (
                            <ArrowUp className="size-3.5" />
                          ) : dir === "desc" ? (
                            <ArrowDown className="size-3.5" />
                          ) : (
                            <ChevronsUpDown className="size-3.5 opacity-40" />
                          )}
                        </button>
                      ) : (
                        flexRender(h.column.columnDef.header, h.getContext())
                      )}
                    </th>
                  );
                })}
                {chooser && (
                  <th scope="col" className="sticky right-0 h-10 w-10 border-b bg-card/95 px-1 text-right">
                    <ColumnChooser columns={hideable} />
                  </th>
                )}
              </tr>
            ))}
          </thead>
          <tbody className={cn("transition-opacity duration-200", isRefreshing && "opacity-50")}>
            {isLoading ? (
              Array.from({ length: 8 }).map((_, i) => (
                <tr key={i}>
                  {table.getVisibleLeafColumns().map((c, j) => (
                    <td key={c.id} className="border-b px-3 first:pl-4" style={{ height: "var(--row-height)" }}>
                      <Skeleton className={cn("h-4", j === 0 && selectable ? "w-4" : j % 3 === 0 ? "w-40" : "w-24")} />
                    </td>
                  ))}
                  {chooser && <td className="border-b" />}
                </tr>
              ))
            ) : error ? (
              <tr>
                <td colSpan={spanCount}>
                  <ErrorState error={error} onRetry={onRetry} compact />
                </td>
              </tr>
            ) : rows.length === 0 ? (
              <tr>
                <td colSpan={spanCount}>{empty ?? <EmptyState compact />}</td>
              </tr>
            ) : (
              <>
                {padTop > 0 && (
                  <tr aria-hidden>
                    <td colSpan={spanCount} style={{ height: padTop }} />
                  </tr>
                )}
                {visibleRows.map((row) => (
                  <tr
                    key={row.id}
                    data-state={row.getIsSelected() ? "selected" : undefined}
                    tabIndex={onRowClick ? 0 : undefined}
                    onClick={onRowClick ? () => onRowClick(row.original) : undefined}
                    onKeyDown={
                      onRowClick
                        ? (e) => {
                            if (e.key === "Enter" && e.target === e.currentTarget) onRowClick(row.original);
                          }
                        : undefined
                    }
                    className={cn(
                      "group transition-colors duration-150 data-[state=selected]:bg-primary-soft/50",
                      onRowClick && "cursor-pointer hover:bg-accent/70 focus-visible:bg-accent/70 focus-visible:outline-none",
                    )}
                  >
                    {row.getVisibleCells().map((cell) => (
                      <td
                        key={cell.id}
                        style={{ height: "var(--row-height)" }}
                        className={cn(
                          "border-b px-3 align-middle whitespace-nowrap group-last:border-b-0 first:pl-4",
                          cell.column.columnDef.meta?.numeric && "text-right tabular",
                          cell.column.columnDef.meta?.className,
                        )}
                      >
                        {flexRender(cell.column.columnDef.cell, cell.getContext())}
                      </td>
                    ))}
                    {chooser && <td className="border-b group-last:border-b-0" />}
                  </tr>
                ))}
                {padBottom > 0 && (
                  <tr aria-hidden>
                    <td colSpan={spanCount} style={{ height: padBottom }} />
                  </tr>
                )}
              </>
            )}
          </tbody>
        </table>
        {!isLoading && !error && rows.length > 0 && footer}
      </div>
    </div>
  );
}

function ColumnChooser<T>({ columns }: { columns: Column<T, unknown>[] }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon-sm" aria-label="Choose columns" className="size-7 text-muted-foreground">
          <Columns3 />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuLabel>Columns</DropdownMenuLabel>
        <DropdownMenuSeparator />
        {columns.map((c) => (
          <DropdownMenuCheckboxItem
            key={c.id}
            checked={c.getIsVisible()}
            onCheckedChange={(v) => c.toggleVisibility(Boolean(v))}
            onSelect={(e) => e.preventDefault()}
          >
            {c.columnDef.meta?.label ?? (typeof c.columnDef.header === "string" ? c.columnDef.header : c.id)}
          </DropdownMenuCheckboxItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
