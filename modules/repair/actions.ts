"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type {
  Customer,
  RepairAttachment,
  RepairTicket,
  RepairTicketItem,
} from "@/db/schema";
import { deleteObject } from "@/lib/storage";
import {
  requireCounterSession,
  requireRole,
} from "@/modules/auth/guards";
import {
  addRepairAttachment,
  addRepairTicketItem,
  assignRepairTechnician,
  createRepairTicket,
  deleteRepairAttachment,
  findCustomerIntakeDetailsByPhone,
  getRepairTicketByTrackingToken,
  getRepairTicketDetail,
  listRepairIssueOptions,
  listRepairTickets,
  removeRepairTicketItem,
  saveRepairIssueOption,
  updateRepairStatus,
  updateRepairIssueOptionStatus,
  type RepairIssueOptionSettingsDTO,
  type RepairTicketDetailDTO,
  type RepairTicketSummaryDTO,
} from "./dal";
import {
  addRepairAttachmentSchema,
  addRepairTicketItemSchema,
  assignRepairTechnicianSchema,
  createRepairTicketSchema,
  removeRepairTicketItemSchema,
  saveRepairIssueOptionSchema,
  updateRepairIssueOptionStatusSchema,
  updateRepairStatusSchema,
  type PublicRepairTrackerDTO,
  type RepairStatus,
} from "./schema";

export type ActionResult<T = void> =
  | { ok: true; data: T }
  | { ok: false; error: string; fieldErrors?: Record<string, string[]> };

export async function getRepairIssueOptionsAction(): Promise<
  ActionResult<RepairIssueOptionSettingsDTO[]>
> {
  try {
    await requireCounterSession();
    const options = await listRepairIssueOptions();
    return { ok: true, data: options };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error ? err.message : "Failed to load repair issues",
    };
  }
}

export async function listRepairIssueOptionsForSettingsAction(): Promise<
  ActionResult<RepairIssueOptionSettingsDTO[]>
> {
  try {
    await requireRole(["OWNER"]);
    const options = await listRepairIssueOptions({ includeInactive: true });
    return { ok: true, data: options };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error ? err.message : "Failed to load repair issue options",
    };
  }
}

export async function saveRepairIssueOptionAction(
  raw: unknown,
): Promise<ActionResult<Awaited<ReturnType<typeof saveRepairIssueOption>>>> {
  try {
    await requireRole(["OWNER"]);
    const parsed = saveRepairIssueOptionSchema.safeParse(raw);
    if (!parsed.success) {
      return {
        ok: false,
        error: "Invalid repair issue option",
        fieldErrors: z.flattenError(parsed.error).fieldErrors,
      };
    }

    const saved = await saveRepairIssueOption(parsed.data);
    revalidatePath("/manage/issues");
    revalidatePath("/intake");
    return { ok: true, data: saved };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error ? err.message : "Failed to save repair issue option",
    };
  }
}

export async function updateRepairIssueOptionStatusAction(
  raw: unknown,
): Promise<
  ActionResult<
    Awaited<ReturnType<typeof updateRepairIssueOptionStatus>>
  >
> {
  try {
    await requireRole(["OWNER"]);
    const parsed = updateRepairIssueOptionStatusSchema.safeParse(raw);
    if (!parsed.success) {
      return {
        ok: false,
        error: "Invalid repair issue option status",
        fieldErrors: z.flattenError(parsed.error).fieldErrors,
      };
    }

    const updated = await updateRepairIssueOptionStatus(parsed.data);
    revalidatePath("/manage/issues");
    revalidatePath("/intake");
    return { ok: true, data: updated };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : "Failed to update repair issue option",
    };
  }
}

export async function findCustomerByPhoneAction(
  phone: string,
): Promise<
  ActionResult<{
    customer: Customer;
    recentDevice: { categoryId: string; brandId: string; modelId: string } | null;
  } | null>
> {
  try {
    await requireCounterSession();
    const customerDetails = await findCustomerIntakeDetailsByPhone(phone);
    return { ok: true, data: customerDetails };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Customer lookup failed",
    };
  }
}

export async function createRepairTicketAction(
  raw: unknown,
): Promise<ActionResult<RepairTicket>> {
  try {
    const session = await requireCounterSession();
    const parsed = createRepairTicketSchema.safeParse(raw);
    if (!parsed.success) {
      return {
        ok: false,
        error: "Invalid repair intake details",
        fieldErrors: z.flattenError(parsed.error).fieldErrors,
      };
    }

    const ticket = await createRepairTicket(
      parsed.data,
      session.outlet.id,
      session.staff.id,
    );

    revalidatePath("/repairs");
    revalidatePath("/intake");
    return { ok: true, data: ticket };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error ? err.message : "Failed to create repair ticket",
    };
  }
}

export async function listRepairTicketsAction(options?: {
  allOutlets?: boolean;
  statuses?: RepairStatus[];
  assignedTechnicianId?: string;
  search?: string;
}): Promise<ActionResult<RepairTicketSummaryDTO[]>> {
  try {
    const session = await requireCounterSession();
    const rows = await listRepairTickets({
      outletId: options?.allOutlets ? undefined : session.outlet.id,
      statuses: options?.statuses,
      assignedTechnicianId: options?.assignedTechnicianId,
      search: options?.search,
    });
    return { ok: true, data: rows };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error ? err.message : "Failed to load repair tickets",
    };
  }
}

export async function getRepairTicketDetailAction(
  ticketId: string,
): Promise<ActionResult<RepairTicketDetailDTO | null>> {
  try {
    await requireCounterSession();
    const detail = await getRepairTicketDetail(ticketId);
    return { ok: true, data: detail };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error ? err.message : "Failed to load repair ticket",
    };
  }
}

export async function claimRepairTicketAction(
  ticketId: string,
): Promise<ActionResult> {
  try {
    const session = await requireCounterSession();
    await assignRepairTechnician(ticketId, session.staff.id, session.staff.id);
    revalidatePath("/repairs");
    return { ok: true, data: undefined };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error ? err.message : "Failed to claim repair ticket",
    };
  }
}

export async function assignRepairTechnicianAction(
  raw: unknown,
): Promise<ActionResult> {
  try {
    const session = await requireCounterSession();
    const parsed = assignRepairTechnicianSchema.safeParse(raw);
    if (!parsed.success) {
      return {
        ok: false,
        error: "Invalid technician assignment",
        fieldErrors: z.flattenError(parsed.error).fieldErrors,
      };
    }

    await assignRepairTechnician(
      parsed.data.ticketId,
      parsed.data.technicianId,
      session.staff.id,
    );

    revalidatePath("/repairs");
    return { ok: true, data: undefined };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Failed to assign technician",
    };
  }
}

export async function updateRepairStatusAction(
  raw: unknown,
): Promise<ActionResult<RepairTicket>> {
  try {
    const session = await requireCounterSession();
    const parsed = updateRepairStatusSchema.safeParse(raw);
    if (!parsed.success) {
      return {
        ok: false,
        error: "Invalid status update",
        fieldErrors: z.flattenError(parsed.error).fieldErrors,
      };
    }

    const updated = await updateRepairStatus(parsed.data, session.staff.id);
    revalidatePath("/repairs");
    revalidatePath("/pos");
    revalidatePath("/stock");
    revalidatePath(`/r/${updated.trackingToken}`);
    return { ok: true, data: updated };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error ? err.message : "Failed to update repair status",
    };
  }
}

export async function addRepairTicketItemAction(
  raw: unknown,
): Promise<ActionResult<RepairTicketItem>> {
  try {
    const session = await requireCounterSession();
    const parsed = addRepairTicketItemSchema.safeParse(raw);
    if (!parsed.success) {
      return {
        ok: false,
        error: "Invalid part/service item",
        fieldErrors: z.flattenError(parsed.error).fieldErrors,
      };
    }

    const created = await addRepairTicketItem(parsed.data, session.staff.id);
    revalidatePath("/repairs");
    revalidatePath("/stock");
    return { ok: true, data: created };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error ? err.message : "Failed to add repair line item",
    };
  }
}

export async function removeRepairTicketItemAction(
  raw: unknown,
): Promise<ActionResult> {
  try {
    const session = await requireCounterSession();
    const parsed = removeRepairTicketItemSchema.safeParse(raw);
    if (!parsed.success) {
      return {
        ok: false,
        error: "Invalid remove request",
        fieldErrors: z.flattenError(parsed.error).fieldErrors,
      };
    }

    await removeRepairTicketItem(
      parsed.data.ticketId,
      parsed.data.itemId,
      session.staff.id,
    );
    revalidatePath("/repairs");
    revalidatePath("/stock");
    return { ok: true, data: undefined };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : "Failed to remove repair line item",
    };
  }
}

export async function addRepairAttachmentAction(
  raw: unknown,
): Promise<ActionResult<RepairAttachment>> {
  try {
    const session = await requireCounterSession();
    const parsed = addRepairAttachmentSchema.safeParse(raw);
    if (!parsed.success) {
      return {
        ok: false,
        error: "Invalid attachment details",
        fieldErrors: z.flattenError(parsed.error).fieldErrors,
      };
    }

    const created = await addRepairAttachment(parsed.data, session.staff.id);
    revalidatePath("/repairs");
    return { ok: true, data: created };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Failed to save repair photo",
    };
  }
}

export async function deleteRepairAttachmentAction(
  attachmentId: string,
): Promise<ActionResult> {
  try {
    await requireCounterSession();
    const objectKey = await deleteRepairAttachment(attachmentId);
    if (objectKey) {
      await deleteObject(objectKey).catch(() => null);
    }
    revalidatePath("/repairs");
    return { ok: true, data: undefined };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error ? err.message : "Failed to delete repair photo",
    };
  }
}

export async function getPublicRepairTrackerAction(
  trackingToken: string,
): Promise<ActionResult<PublicRepairTrackerDTO | null>> {
  try {
    const tracker = await getRepairTicketByTrackingToken(trackingToken);
    return { ok: true, data: tracker };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : "Failed to load repair tracking status",
    };
  }
}
