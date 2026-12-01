import { listOutletsAction } from "@/modules/shop/actions";
import { requireManagementPageRole } from "@/modules/auth/management-page-guards";
import { OutletManagement } from "@/modules/shop/components/outlet-management";

export default async function NewOutletPage() {
  await requireManagementPageRole();
  const result = await listOutletsAction();

  return (
    <OutletManagement
      isFirstOutlet={result.ok && result.data.length === 0}
      initialError={result.ok ? null : result.error}
    />
  );
}
