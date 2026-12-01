import type { Brand, Category, Model } from "@/db/schema";
import { requireCounterPageRole } from "@/modules/auth/management-page-guards";
import { getShopSettingsAction } from "@/modules/shop/actions";
import { getTaxonomyTreeAction } from "@/modules/taxonomy/actions";
import { listOutletTechniciansAction } from "@/modules/users/actions";
import { getRepairIssueOptionsAction } from "@/modules/repair/actions";
import { RepairIntakeWizard } from "@/modules/repair/components/repair-intake-wizard";

type RepairCategory = Category & {
  scopes: ("REPAIR" | "POS")[];
  brands: (Brand & { models: Model[] })[];
};

export default async function RepairIntakePage() {
  const [
    session,
    taxonomyResult,
    settingsResult,
    techniciansResult,
    issueOptionsResult,
  ] = await Promise.all([
    requireCounterPageRole([
      "OWNER",
      "OUTLET_MANAGER",
      "TECHNICIAN",
      "FRONTDESK",
    ]),
    getTaxonomyTreeAction("REPAIR"),
    getShopSettingsAction(),
    listOutletTechniciansAction(),
    getRepairIssueOptionsAction(),
  ]);

  const initialErrors = [
    ...(!taxonomyResult.ok ? [taxonomyResult.error] : []),
    ...(!settingsResult.ok ? [settingsResult.error] : []),
    ...(!issueOptionsResult.ok ? [issueOptionsResult.error] : []),
    ...(settingsResult.ok && !settingsResult.data
      ? ["Shop settings must be configured before intake."]
      : []),
  ];
  const taxonomy: RepairCategory[] = taxonomyResult.ok
    ? taxonomyResult.data
    : [];
  const imageKeys = taxonomy.flatMap((category) => [
    ...category.brands.flatMap((brand) => [
      ...(brand.logoKey ? [brand.logoKey] : []),
      ...brand.models.flatMap((model) =>
        model.imageKey ? [model.imageKey] : [],
      ),
    ]),
  ]);
  let imageUrls: Record<string, string> = {};
  let imageLoadFailed = false;

  if (imageKeys.length > 0) {
    try {
      const { getPresignedDownloadUrls } = await import("@/lib/storage");
      imageUrls = await getPresignedDownloadUrls(imageKeys);
    } catch {
      imageLoadFailed = true;
    }
  }

  const settings =
    settingsResult.ok && settingsResult.data
      ? {
          shopName: settingsResult.data.shopName,
          receiptHeader:
            session.outlet.receiptHeader || settingsResult.data.receiptHeader,
          receiptFooter:
            session.outlet.receiptFooter || settingsResult.data.receiptFooter,
          phone: session.outlet.phone || settingsResult.data.phone,
          outletName: session.outlet.name,
          tncContent: settingsResult.data.tncContent,
        }
      : null;

  return (
    <RepairIntakeWizard
      taxonomy={taxonomy}
      imageUrls={imageUrls}
      issueOptions={
        issueOptionsResult.ok ? issueOptionsResult.data : []
      }
      settings={settings}
      currentStaff={{
        id: session.staff.id,
        name: session.staff.name,
        role: session.staff.role,
      }}
      technicians={
        techniciansResult.ok
          ? techniciansResult.data.map(({ id, name }) => ({ id, name }))
          : []
      }
      initialErrors={initialErrors}
      technicianLoadError={
        techniciansResult.ok ? null : techniciansResult.error
      }
      imageLoadFailed={imageLoadFailed}
    />
  );
}
