"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { requireCounterSession, requireRole } from "@/modules/auth/guards";
import { hashStaffPin } from "@/modules/auth/pin-hash";
import {
  createStaffWithPin,
  listStaff,
  listTechniciansByOutlet,
  updateStaff,
  updateStaffPinHash,
  type StaffMemberDTO,
} from "./dal";
import {
  createStaffSchema,
  resetStaffPinSchema,
  updateStaffSchema,
  type UserRole,
} from "./schema";

export type ActionResult<T = void> =
  | { ok: true; data: T }
  | { ok: false; error: string; fieldErrors?: Record<string, string[]> };

export async function listStaffAction(options?: {
  outletId?: string;
  role?: UserRole;
  activeOnly?: boolean;
}): Promise<ActionResult<StaffMemberDTO[]>> {
  try {
    await requireRole(["OWNER"]);
    const rows = await listStaff(options);
    return { ok: true, data: rows };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Failed to load staff list",
    };
  }
}

export async function listOutletTechniciansAction(): Promise<
  ActionResult<Pick<StaffMemberDTO, "id" | "name" | "role" | "outletId">[]>
> {
  try {
    const session = await requireCounterSession();
    const technicians = await listTechniciansByOutlet(session.outlet.id);
    return { ok: true, data: technicians };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Failed to load technicians",
    };
  }
}

export async function createStaffAction(
  raw: unknown,
): Promise<ActionResult<StaffMemberDTO>> {
  try {
    await requireRole(["OWNER"]);
    const parsed = createStaffSchema.safeParse(raw);
    if (!parsed.success) {
      return {
        ok: false,
        error: "Invalid staff details",
        fieldErrors: z.flattenError(parsed.error).fieldErrors,
      };
    }

    const pinHash = hashStaffPin(parsed.data.pin);
    const created = await createStaffWithPin({
      name: parsed.data.name,
      email: parsed.data.email,
      role: parsed.data.role,
      outletId: parsed.data.outletId ?? null,
      pinHash,
      status: parsed.data.status,
    });

    revalidatePath("/manage/staffs");
    return { ok: true, data: created };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error ? err.message : "Failed to create staff member",
    };
  }
}

export async function updateStaffAction(
  raw: unknown,
): Promise<ActionResult<StaffMemberDTO>> {
  try {
    await requireRole(["OWNER"]);
    const parsed = updateStaffSchema.safeParse(raw);
    if (!parsed.success) {
      return {
        ok: false,
        error: "Invalid staff update",
        fieldErrors: z.flattenError(parsed.error).fieldErrors,
      };
    }

    const updated = await updateStaff({
      id: parsed.data.id,
      name: parsed.data.name,
      role: parsed.data.role,
      outletId: parsed.data.outletId ?? null,
      status: parsed.data.status,
    });

    revalidatePath("/manage/staffs");
    return { ok: true, data: updated };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error ? err.message : "Failed to update staff member",
    };
  }
}

export async function resetStaffPinAction(raw: unknown): Promise<ActionResult> {
  try {
    await requireRole(["OWNER"]);
    const parsed = resetStaffPinSchema.safeParse(raw);
    if (!parsed.success) {
      return {
        ok: false,
        error: "Invalid PIN format",
        fieldErrors: z.flattenError(parsed.error).fieldErrors,
      };
    }

    const pinHash = hashStaffPin(parsed.data.newPin);
    await updateStaffPinHash(parsed.data.userId, pinHash);

    revalidatePath("/manage/staffs");
    return { ok: true, data: undefined };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Failed to reset staff PIN",
    };
  }
}
