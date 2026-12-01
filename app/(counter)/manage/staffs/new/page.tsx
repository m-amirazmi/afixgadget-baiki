import { requireManagementPageRole } from "@/modules/auth/management-page-guards";
import { StaffManagement } from "@/modules/users/components/staff-management";
import { listOutletsAction } from "@/modules/shop/actions";

export default async function NewStaffPage() {
  await requireManagementPageRole();
  const outletsResult = await listOutletsAction();

  return (
    <StaffManagement
      outlets={
        outletsResult.ok
          ? outletsResult.data.map(({ id, name }) => ({ id, name }))
          : []
      }
      isOwner
      initialError={outletsResult.ok ? null : outletsResult.error}
    />
  );
}
