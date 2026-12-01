import { WorkInProgressPage } from "@/modules/shared/work-in-progress-page";

export default function StockCatalogPage() {
  return (
    <WorkInProgressPage
      title="stockCatalog"
      allowedRoles={["OWNER", "OUTLET_MANAGER"]}
    />
  );
}
