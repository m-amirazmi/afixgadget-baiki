import { listTerminalsAction } from "@/modules/auth/actions";
import { requireManagementPageRole } from "@/modules/auth/management-page-guards";
import { ManagementListPage } from "@/modules/shared/components/management-list-page";

export default async function TerminalsPage() {
  await requireManagementPageRole();
  const result = await listTerminalsAction();

  return (
    <ManagementListPage
      title="Terminals"
      description="Manage the counter terminals activated for your outlets."
      columns={["Terminal", "Outlet", "Status", "Last seen"]}
      rows={
        result.ok
          ? result.data.map((terminal) => ({
              id: terminal.id,
              href: `/manage/terminals/${terminal.id}`,
              values: [
                terminal.name,
                terminal.outlet.name,
                terminal.status,
                terminal.lastSeenAt?.toLocaleString() ?? "Never",
              ],
            }))
          : []
      }
      createHref="/manage/terminals/new"
      createLabel="Bind terminal"
      emptyMessage="No terminals configured."
      error={result.ok ? null : result.error}
    />
  );
}
