import { requireCounterPageRole } from "@/modules/auth/management-page-guards";
import { PosPlaceholderContent } from "@/modules/pos/components/pos-placeholder-content";

export default async function PosPlaceholderPage() {
  const ctx = await requireCounterPageRole([
    "OWNER",
    "OUTLET_MANAGER",
    "TECHNICIAN",
    "FRONTDESK",
  ]);

  return (
    <PosPlaceholderContent
      outletName={ctx.outlet.name}
      staffName={ctx.staff.name}
      staffRole={ctx.staff.role}
    />
  );
}
