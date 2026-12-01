import { WorkInProgressPage } from "@/modules/shared/work-in-progress-page";

export default function ShopSettingsPage() {
  return (
    <WorkInProgressPage title="shopSettings" allowedRoles={["OWNER"]} />
  );
}
