import { notFound } from "next/navigation";
import { requireManagementPageRole } from "@/modules/auth/management-page-guards";
import { listOutletsAction } from "@/modules/shop/actions";
import { OutletManagement } from "@/modules/shop/components/outlet-management";

export default async function OutletDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireManagementPageRole();
  const [{ id }, result] = await Promise.all([params, listOutletsAction()]);
  if (!result.ok) {
    return <OutletManagement initialError={result.error} />;
  }
  const outlet = result.data.find((item) => item.id === id);
  if (!outlet) notFound();

  return <OutletManagement outlet={outlet} />;
}
