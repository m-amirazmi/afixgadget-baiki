"use client";

import { useRouter } from "next/navigation";
import { LoaderCircle } from "lucide-react";
import { useState, useTransition } from "react";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export type ManagementTableRow = {
  id: string;
  href: string;
  values: string[];
};

export function ManagementDataTable({
  columns,
  rows,
  emptyMessage = "No records found.",
}: {
  columns: string[];
  rows: ManagementTableRow[];
  emptyMessage?: string;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [pendingRowId, setPendingRowId] = useState<string | null>(null);

  const navigateToRow = (rowId: string, href: string) => {
    if (isPending) return;
    setPendingRowId(rowId);
    startTransition(() => router.push(href));
  };

  return (
    <div className="overflow-hidden border border-border bg-card">
      <Table>
        <TableHeader>
          <TableRow className="bg-muted/70 hover:bg-muted/70">
            {columns.map((column) => (
              <TableHead
                key={column}
                className="h-12 px-4 text-sm font-bold tracking-wider text-muted-foreground uppercase"
              >
                {column}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row) => (
            <TableRow
              key={row.id}
              tabIndex={0}
              role="link"
              aria-busy={isPending && pendingRowId === row.id}
              onClick={() => navigateToRow(row.id, row.href)}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  navigateToRow(row.id, row.href);
                }
              }}
              className="cursor-pointer focus-visible:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary"
            >
              {row.values.map((value, index) => (
                <TableCell
                  key={`${row.id}-${index}`}
                  className="px-4 py-3 text-base"
                >
                  {index === 0 ? (
                    <span className="inline-flex items-center gap-2 font-semibold text-foreground">
                      {value}
                      {isPending && pendingRowId === row.id && (
                        <span
                          role="status"
                          aria-label="Opening details"
                          className="inline-flex"
                        >
                          <LoaderCircle
                            className="size-4 animate-spin text-primary"
                            aria-hidden="true"
                          />
                        </span>
                      )}
                    </span>
                  ) : (
                    <span className="text-muted-foreground">{value}</span>
                  )}
                </TableCell>
              ))}
            </TableRow>
          ))}
          {rows.length === 0 && (
            <TableRow>
              <TableCell
                colSpan={columns.length}
                className="h-28 text-center text-sm text-muted-foreground"
              >
                {emptyMessage}
              </TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>
    </div>
  );
}
