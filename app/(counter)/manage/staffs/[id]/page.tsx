import { notFound } from "next/navigation";
import { requireManagementPageRole } from "@/modules/auth/management-page-guards";
import { listOutletsAction } from "@/modules/shop/actions";
import { listStaffAction } from "@/modules/users/actions";
import { StaffManagement } from "@/modules/users/components/staff-management";

export default async function StaffDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireManagementPageRole();
  const [{ id }, staffResult, outletsResult] = await Promise.all([
    params,
    listStaffAction(),
    listOutletsAction(),
  ]);
  if (!staffResult.ok) {
    return (
      <StaffManagement
        outlets={[]}
        isOwner
        initialError={staffResult.error}
      />
    );
  }
  const staff = staffResult.data.find((item) => item.id === id);
  if (!staff) notFound();

  return (
    <StaffManagement
      staff={staff}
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
