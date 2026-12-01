import { requireCounterPageRole } from "@/modules/auth/management-page-guards";
import { StockWorkbench } from "@/modules/inventory/components/stock-workbench";
import {
  listCatalogWithStockAction,
  listInventoryOutletsAction,
} from "@/modules/inventory/actions";
import { getTaxonomyTreeAction } from "@/modules/taxonomy/actions";

export default async function StockCatalogPage() {
  const [session, catalogResult, outletsResult, taxonomyResult] =
    await Promise.all([
      requireCounterPageRole(["OWNER", "OUTLET_MANAGER"]),
      listCatalogWithStockAction(),
      listInventoryOutletsAction(),
      getTaxonomyTreeAction(),
    ]);

  const initialErrors = [
    !catalogResult.ok ? catalogResult.error : null,
    !outletsResult.ok ? outletsResult.error : null,
    !taxonomyResult.ok ? taxonomyResult.error : null,
  ].filter((value): value is string => value !== null);

  return (
    <StockWorkbench
      initialItems={catalogResult.ok ? catalogResult.data : []}
      outlets={outletsResult.ok ? outletsResult.data : []}
      taxonomy={taxonomyResult.ok ? taxonomyResult.data : []}
      activeOutletId={session.outlet.id}
      staffRole={session.staff.role}
      initialError={initialErrors.join(" · ") || null}
    />
  );
}
