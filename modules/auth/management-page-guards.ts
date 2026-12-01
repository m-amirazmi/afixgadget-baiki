import "server-only";

import { redirect } from "next/navigation";
import { AuthGuardError, requireRole, type StaffRole } from "./guards";

export async function requireCounterPageRole(roles: readonly StaffRole[]) {
  try {
    return await requireRole(roles);
  } catch (error) {
    if (error instanceof AuthGuardError && error.code === "FORBIDDEN") {
      redirect("/pos");
    }
    throw error;
  }
}

export async function requireManagementPageRole() {
  return requireCounterPageRole(["OWNER"]);
}
