import { redirect } from "next/navigation";
import {
  AuthGuardError,
  requireRole,
  type StaffRole,
} from "@/modules/auth/guards";
import { WorkInProgress } from "@/modules/shared/components/work-in-progress";
import type { TranslationKey } from "@/modules/shared/language";

export async function WorkInProgressPage({
  title,
  allowedRoles,
}: {
  title: TranslationKey;
  allowedRoles?: readonly StaffRole[];
}) {
  if (allowedRoles) {
    try {
      await requireRole(allowedRoles);
    } catch (error) {
      if (error instanceof AuthGuardError && error.code === "FORBIDDEN") {
        redirect("/pos");
      }
      throw error;
    }
  }

  return <WorkInProgress title={title} />;
}
