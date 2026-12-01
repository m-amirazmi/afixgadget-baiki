import { listRepairIssueOptionsForSettingsAction } from "@/modules/repair/actions";
import { requireManagementPageRole } from "@/modules/auth/management-page-guards";
import { ManagementListPage } from "@/modules/shared/components/management-list-page";

export default async function RepairIssuesPage() {
  await requireManagementPageRole();
  const result = await listRepairIssueOptionsForSettingsAction();

  return (
    <ManagementListPage
      title="Repair issues"
      description="Manage the global repair issue choices shown during intake."
      columns={["Issue", "Order", "Status"]}
      rows={
        result.ok
          ? result.data.map((issue) => ({
              id: issue.id,
              href: `/manage/issues/${issue.id}`,
              values: [issue.label, String(issue.sortOrder), issue.status],
            }))
          : []
      }
      createHref="/manage/issues/new"
      createLabel="Add issue"
      emptyMessage="No repair issue presets have been added."
      error={result.ok ? null : result.error}
    />
  );
}
