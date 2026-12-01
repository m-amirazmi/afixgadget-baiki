import { WorkInProgressPage } from "@/modules/shared/work-in-progress-page";

export default function StaffManagementPage() {
  return (
    <WorkInProgressPage
      title="staffPins"
      allowedRoles={["OWNER", "OUTLET_MANAGER"]}
    />
  );
}
