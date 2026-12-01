import { requireManagementPageRole } from "@/modules/auth/management-page-guards";
import { getShopSettingsAction } from "@/modules/shop/actions";
import { ShopSettingsManagement } from "@/modules/shop/components/shop-settings-management";

export default async function ShopSettingsPage() {
  await requireManagementPageRole();
  const result = await getShopSettingsAction();

  return (
    <ShopSettingsManagement
      settings={result.ok ? result.data : null}
      initialError={result.ok ? null : result.error}
    />
  );
}
