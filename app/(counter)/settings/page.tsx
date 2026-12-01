import { redirect } from "next/navigation";
import {
  AuthGuardError,
  requireRole,
} from "@/modules/auth/guards";
import { RepairIssueSettings } from "@/modules/repair/components/repair-issue-settings";
import {
  listRepairIssueOptionsForSettingsAction,
} from "@/modules/repair/actions";
import { getTaxonomyTreeAction } from "@/modules/taxonomy/actions";

export default async function ShopSettingsPage() {
  try {
    await requireRole(["OWNER"]);
  } catch (error) {
    if (error instanceof AuthGuardError && error.code === "FORBIDDEN") {
      redirect("/pos");
    }
    throw error;
  }

  const [taxonomyResult, issueOptionsResult] = await Promise.all([
    getTaxonomyTreeAction("REPAIR"),
    listRepairIssueOptionsForSettingsAction(),
  ]);
  const errors = [
    ...(!taxonomyResult.ok ? [taxonomyResult.error] : []),
    ...(!issueOptionsResult.ok ? [issueOptionsResult.error] : []),
  ];

  return (
    <RepairIssueSettings
      categories={
        taxonomyResult.ok
          ? taxonomyResult.data.map(({ id, name }) => ({ id, name }))
          : []
      }
      initialOptions={
        issueOptionsResult.ok ? issueOptionsResult.data : []
      }
      initialError={errors.length > 0 ? errors.join(" ") : null}
    />
  );
}
