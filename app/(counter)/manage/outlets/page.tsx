import { listOutletsAction } from "@/modules/shop/actions";
import { requireManagementPageRole } from "@/modules/auth/management-page-guards";
import { ManagementListPage } from "@/modules/shared/components/management-list-page";

export default async function OutletsPage() {
  await requireManagementPageRole();
  const result = await listOutletsAction();

  return (
    <ManagementListPage
      title="Outlets"
      description="Manage branches, head office designation, and outlet status."
      columns={["Outlet", "Address", "Phone", "HQ", "Status"]}
      rows={
        result.ok
          ? result.data.map((outlet) => ({
              id: outlet.id,
              href: `/manage/outlets/${outlet.id}`,
              values: [
                outlet.name,
                outlet.address ?? "—",
                outlet.phone ?? "—",
                outlet.isHq ? "Yes" : "No",
                outlet.status,
              ],
            }))
          : []
      }
      createHref="/manage/outlets/new"
      createLabel="Add outlet"
      emptyMessage="No outlets configured."
      error={result.ok ? null : result.error}
    />
  );
}
