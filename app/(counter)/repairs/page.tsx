import { WorkInProgressPage } from "@/modules/shared/work-in-progress-page";

export default function RepairWorkbenchPage() {
  return (
    <WorkInProgressPage
      title="repairWorkbench"
      allowedRoles={["OWNER", "OUTLET_MANAGER", "TECHNICIAN"]}
    />
  );
}
