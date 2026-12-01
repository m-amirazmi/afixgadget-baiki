import { requireCounterPageRole } from "@/modules/auth/management-page-guards";
import {
  listPosCatalogItemsAction,
  listReadyRepairsForPosAction,
  listSalesAction,
} from "@/modules/pos/actions";
import { PosWorkbench } from "@/modules/pos/components/pos-workbench";
import { getTaxonomyTreeAction } from "@/modules/taxonomy/actions";

export default async function PosPage() {
  const [session, catalogResult, repairsResult, salesResult, taxonomyResult] =
    await Promise.all([
      requireCounterPageRole([
        "OWNER",
        "OUTLET_MANAGER",
        "TECHNICIAN",
        "FRONTDESK",
      ]),
      listPosCatalogItemsAction(),
      listReadyRepairsForPosAction(),
      listSalesAction({ limit: 30 }),
      getTaxonomyTreeAction("POS"),
    ]);

  const taxonomy = taxonomyResult.ok ? taxonomyResult.data : [];
  const objectKeys = taxonomy.flatMap((category) =>
    category.brands.flatMap((brand) => [
      ...(brand.logoKey ? [brand.logoKey] : []),
      ...brand.models.flatMap((model) =>
        model.imageKey ? [model.imageKey] : [],
      ),
    ]),
  );
  let imageUrls: Record<string, string> = {};
  const initialErrors = [
    !catalogResult.ok ? catalogResult.error : null,
    !repairsResult.ok ? repairsResult.error : null,
    !salesResult.ok ? salesResult.error : null,
    !taxonomyResult.ok ? taxonomyResult.error : null,
  ].filter((value): value is string => value !== null);

  if (objectKeys.length > 0) {
    try {
      const { getPresignedDownloadUrls } = await import("@/lib/storage");
      imageUrls = await getPresignedDownloadUrls(objectKeys);
    } catch {
      initialErrors.push("Some POS taxonomy images could not be loaded.");
    }
  }

  return (
    <PosWorkbench
      initialItems={catalogResult.ok ? catalogResult.data : []}
      initialRepairs={repairsResult.ok ? repairsResult.data : []}
      initialSales={salesResult.ok ? salesResult.data : []}
      taxonomy={taxonomy}
      imageUrls={imageUrls}
      outletName={session.outlet.name}
      staffName={session.staff.name}
      staffRole={session.staff.role}
      initialError={initialErrors.join(" · ") || null}
    />
  );
}
