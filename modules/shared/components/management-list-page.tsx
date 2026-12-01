import {
  ManagementDataTable,
  type ManagementTableRow,
} from "./management-data-table";
import { ManagementPageHeader } from "./management-page-header";

export function ManagementListPage({
  title,
  description,
  columns,
  rows,
  createHref,
  createLabel = "Create",
  emptyMessage,
  error,
}: {
  title: string;
  description: string;
  columns: string[];
  rows: ManagementTableRow[];
  createHref?: string;
  createLabel?: string;
  emptyMessage?: string;
  error?: string | null;
}) {
  return (
    <div className="space-y-6">
      <ManagementPageHeader
        title={title}
        description={description}
        actionHref={createHref}
        actionLabel={createLabel}
      />
      {error && (
        <p
          role="alert"
          className="border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive"
        >
          {error}
        </p>
      )}
      <ManagementDataTable
        columns={columns}
        rows={rows}
        emptyMessage={emptyMessage}
      />
    </div>
  );
}
