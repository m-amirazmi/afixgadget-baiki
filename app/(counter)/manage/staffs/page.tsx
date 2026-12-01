import { listStaffAction } from "@/modules/users/actions";
import { requireManagementPageRole } from "@/modules/auth/management-page-guards";
import { ManagementListPage } from "@/modules/shared/components/management-list-page";

export default async function StaffsPage() {
  await requireManagementPageRole();
  const result = await listStaffAction();

  return (
    <ManagementListPage
      title="Staff"
      description="View staff accounts and manage roles, outlet assignments, and counter PINs."
      columns={["Name", "Email", "Role", "Outlet", "Status"]}
      rows={
        result.ok
          ? result.data.map((staff) => ({
              id: staff.id,
              href: `/manage/staffs/${staff.id}`,
              values: [
                staff.name,
                staff.email,
                staff.role,
                staff.outletName ?? "No outlet",
                staff.status,
              ],
            }))
          : []
      }
      createHref="/manage/staffs/new"
      createLabel="Add staff"
      emptyMessage="No staff accounts found."
      error={result.ok ? null : result.error}
    />
  );
}
