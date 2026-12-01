import { requireCounterPageRole } from "@/modules/auth/management-page-guards";
import {
  listRepairTicketsAction,
  listRepairWorkbenchCatalogAction,
} from "@/modules/repair/actions";
import { RepairWorkbench } from "@/modules/repair/components/repair-workbench";
import { listOutletTechniciansAction } from "@/modules/users/actions";

export default async function RepairWorkbenchPage() {
  const [session, ticketsResult, techniciansResult, catalogResult] =
    await Promise.all([
      requireCounterPageRole(["OWNER", "OUTLET_MANAGER", "TECHNICIAN"]),
      listRepairTicketsAction(),
      listOutletTechniciansAction(),
      listRepairWorkbenchCatalogAction(),
    ]);

  const initialErrors = [
    ...(!ticketsResult.ok ? [ticketsResult.error] : []),
    ...(!techniciansResult.ok ? [techniciansResult.error] : []),
    ...(!catalogResult.ok ? [catalogResult.error] : []),
  ];

  return (
    <RepairWorkbench
      tickets={ticketsResult.ok ? ticketsResult.data : []}
      technicians={
        techniciansResult.ok
          ? techniciansResult.data.map(({ id, name }) => ({ id, name }))
          : []
      }
      catalogItems={catalogResult.ok ? catalogResult.data : []}
      currentStaff={{
        id: session.staff.id,
        name: session.staff.name,
        role: session.staff.role,
      }}
      initialErrors={initialErrors}
    />
  );
}
