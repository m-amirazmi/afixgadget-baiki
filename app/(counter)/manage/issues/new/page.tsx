import { requireManagementPageRole } from "@/modules/auth/management-page-guards";
import { RepairIssueForm } from "@/modules/repair/components/repair-issue-form";

export default async function NewRepairIssuePage() {
  await requireManagementPageRole();
  return <RepairIssueForm />;
}
