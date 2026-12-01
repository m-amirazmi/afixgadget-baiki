import { notFound } from "next/navigation";
import { requireManagementPageRole } from "@/modules/auth/management-page-guards";
import { listRepairIssueOptionsForSettingsAction } from "@/modules/repair/actions";
import { RepairIssueForm } from "@/modules/repair/components/repair-issue-form";

export default async function RepairIssueDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireManagementPageRole();
  const [{ id }, result] = await Promise.all([
    params,
    listRepairIssueOptionsForSettingsAction(),
  ]);
  if (!result.ok) {
    return <RepairIssueForm initialError={result.error} />;
  }
  const issue = result.data.find((item) => item.id === id);
  if (!issue) notFound();

  return <RepairIssueForm issue={issue} />;
}
