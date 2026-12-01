import { requireCounterSession } from "@/modules/auth/guards";
import { PosPlaceholderContent } from "@/modules/pos/components/pos-placeholder-content";

export default async function PosPlaceholderPage() {
  const ctx = await requireCounterSession();

  return (
    <PosPlaceholderContent
      outletName={ctx.outlet.name}
      staffName={ctx.staff.name}
      staffRole={ctx.staff.role}
    />
  );
}
