"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type {
  Customer,
  RepairAttachment,
  RepairTicket,
  RepairTicketItem,
} from "@/db/schema";
import {
  buildRepairAttachmentKey,
  deleteObject,
  getPresignedDownloadUrls,
  getPresignedUploadUrl,
} from "@/lib/storage";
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
  getRepairTicketWorkAccess,
  listRepairIssueOptions,
  listRepairWorkbenchCatalog,
  listRepairWorkbenchSerializedUnits,
  listRepairTickets,
  removeRepairAttachment,
  removeRepairTicketItem,
  saveRepairIssueOption,
  updateRepairStatus,
  updateRepairIssueOptionStatus,
  type RepairIssueOptionSettingsDTO,
} from "./dal";
import {
  addRepairAttachmentSchema,
  addRepairTicketItemSchema,
  attachmentStageSchema,
  assignRepairTechnicianSchema,
  createRepairTicketSchema,
  removeRepairTicketItemSchema,
  saveRepairIssueOptionSchema,
  updateRepairIssueOptionStatusSchema,
  updateRepairStatusSchema,
  type ActionResult,
  type PublicRepairTrackerDTO,
  type RepairTicketWorkbenchDetailDTO,
  type RepairWorkbenchTicketDTO,
  type RepairWorkbenchCatalogItemDTO,
  type RepairWorkbenchSerializedUnitDTO,
  type RepairStatus,
} from "./schema";

export type { ActionResult };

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
  statuses?: RepairStatus[];
  assignedTechnicianId?: string;
  search?: string;
}): Promise<ActionResult<RepairWorkbenchTicketDTO[]>> {
  try {
    const session = await requireRole([
      "OWNER",
      "OUTLET_MANAGER",
      "TECHNICIAN",
    ]);
    const rows = await listRepairTickets({
      outletId: session.outlet.id,
      statuses: options?.statuses,
      assignedTechnicianId: options?.assignedTechnicianId,
      search: options?.search,
    });
    return {
      ok: true,
      data: rows.map((row) => ({
        id: row.id,
        ticketNo: row.ticketNo,
        status: row.status,
        createdAt: row.createdAt,
        estimatedPrice: row.estimatedPrice,
        assignedTechnicianId: row.assignedTechnicianId,
        customerName: row.customerName,
        customerPhone: row.customerPhone,
        brandName: row.brandName,
        modelName: row.modelName,
        assignedTechnicianName: row.assignedTechnicianName,
        billedTotal: row.billedTotal,
      })),
    };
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
): Promise<
  ActionResult<RepairTicketWorkbenchDetailDTO | null>
> {
  try {
    const session = await requireRole([
      "OWNER",
      "OUTLET_MANAGER",
      "TECHNICIAN",
    ]);
    const detail = await getRepairTicketDetail(ticketId, session.outlet.id);
    if (!detail) return { ok: true, data: null };

    if (
      session.staff.role === "TECHNICIAN" &&
      detail.assignedTechnicianId &&
      detail.assignedTechnicianId !== session.staff.id
    ) {
      return { ok: true, data: null };
    }

    const attachmentUrls = await getPresignedDownloadUrls(
      detail.attachments.map((attachment) => attachment.objectKey),
    );
    return {
      ok: true,
      data: {
        id: detail.id,
        ticketNo: detail.ticketNo,
        status: detail.status,
        createdAt: detail.createdAt,
        assignedTechnicianId: detail.assignedTechnicianId,
        assignedTechnicianName: detail.assignedTechnicianName,
        customerName: detail.customerName,
        customerPhone: detail.customerPhone,
        categoryName: detail.categoryName,
        brandName: detail.brandName,
        modelName: detail.modelName,
        deviceImeiOrSerial: detail.deviceImeiOrSerial,
        devicePasscode:
          session.staff.role === "TECHNICIAN" &&
          detail.assignedTechnicianId !== session.staff.id
            ? null
            : detail.devicePasscode,
        reportedIssue: detail.reportedIssue,
        technicianNotes: detail.technicianNotes,
        estimatedPrice: detail.estimatedPrice,
        billedTotal: detail.billedTotal,
        selectedIssues: detail.selectedIssues,
        items: detail.items.map(
          ({
            id,
            description,
            quantity,
            unitPrice,
            itemType,
            serializedUnitImeiOrSerial,
          }) => ({
            id,
            description,
            quantity,
            unitPrice,
            itemType,
            serializedUnitImeiOrSerial,
          }),
        ),
        attachments: detail.attachments.map(
          ({ id, stage, objectKey, caption, createdAt }) => ({
            id,
            stage,
            objectKey,
            caption,
            createdAt,
          }),
        ),
        attachmentUrls,
        statusLogs: detail.statusLogs.map(
          ({ id, fromStatus, toStatus, note, createdAt, changedByName }) => ({
            id,
            fromStatus,
            toStatus,
            note,
            createdAt,
            changedByName,
          }),
        ),
      },
    };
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
    const session = await requireRole(["TECHNICIAN"]);
    await assignRepairTechnician(
      ticketId,
      session.staff.id,
      session.staff.id,
      session.outlet.id,
      true,
    );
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
    const session = await requireRole(["OWNER", "OUTLET_MANAGER"]);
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
      session.outlet.id,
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
    const session = await requireRole([
      "OWNER",
      "OUTLET_MANAGER",
      "TECHNICIAN",
    ]);
    const parsed = updateRepairStatusSchema.safeParse(raw);
    if (!parsed.success) {
      return {
        ok: false,
        error: "Invalid status update",
        fieldErrors: z.flattenError(parsed.error).fieldErrors,
      };
    }

    const updated = await updateRepairStatus(
      parsed.data,
      session.staff.id,
      session.outlet.id,
      session.staff.role === "TECHNICIAN" ? session.staff.id : undefined,
    );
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
    const session = await requireRole([
      "OWNER",
      "OUTLET_MANAGER",
      "TECHNICIAN",
    ]);
    const parsed = addRepairTicketItemSchema.safeParse(raw);
    if (!parsed.success) {
      return {
        ok: false,
        error: "Invalid part/service item",
        fieldErrors: z.flattenError(parsed.error).fieldErrors,
      };
    }

    const created = await addRepairTicketItem(
      parsed.data,
      session.staff.id,
      session.outlet.id,
      session.staff.role === "TECHNICIAN" ? session.staff.id : undefined,
    );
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
    const session = await requireRole([
      "OWNER",
      "OUTLET_MANAGER",
      "TECHNICIAN",
    ]);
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
      session.outlet.id,
      session.staff.role === "TECHNICIAN" ? session.staff.id : undefined,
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
    const session = await requireRole([
      "OWNER",
      "OUTLET_MANAGER",
      "TECHNICIAN",
    ]);
    const parsed = addRepairAttachmentSchema.safeParse(raw);
    if (!parsed.success) {
      return {
        ok: false,
        error: "Invalid attachment details",
        fieldErrors: z.flattenError(parsed.error).fieldErrors,
      };
    }

    const created = await addRepairAttachment(
      parsed.data,
      session.staff.id,
      session.outlet.id,
      session.staff.role === "TECHNICIAN" ? session.staff.id : undefined,
    );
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
    const session = await requireRole([
      "OWNER",
      "OUTLET_MANAGER",
      "TECHNICIAN",
    ]);
    const objectKey = await deleteRepairAttachment(
      attachmentId,
      session.outlet.id,
      session.staff.role === "TECHNICIAN" ? session.staff.id : undefined,
    );
    if (!objectKey) return { ok: false, error: "Repair photo not found" };
    await deleteObject(objectKey);
    await removeRepairAttachment(
      attachmentId,
      session.outlet.id,
      session.staff.role === "TECHNICIAN" ? session.staff.id : undefined,
    );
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

export async function listRepairWorkbenchCatalogAction(): Promise<
  ActionResult<RepairWorkbenchCatalogItemDTO[]>
> {
  try {
    const session = await requireRole([
      "OWNER",
      "OUTLET_MANAGER",
      "TECHNICIAN",
    ]);
    const items = await listRepairWorkbenchCatalog(session.outlet.id);
    return { ok: true, data: items };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : "Failed to load repair parts and services",
    };
  }
}

export async function listRepairWorkbenchSerializedUnitsAction(
  catalogItemId: string,
): Promise<ActionResult<RepairWorkbenchSerializedUnitDTO[]>> {
  try {
    const session = await requireRole([
      "OWNER",
      "OUTLET_MANAGER",
      "TECHNICIAN",
    ]);
    const units = await listRepairWorkbenchSerializedUnits(
      catalogItemId,
      session.outlet.id,
    );
    return { ok: true, data: units };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : "Failed to load serialized parts",
    };
  }
}

export async function createRepairAttachmentUploadUrlAction(
  raw: unknown,
): Promise<ActionResult<{ uploadUrl: string; objectKey: string }>> {
  try {
    const session = await requireRole([
      "OWNER",
      "OUTLET_MANAGER",
      "TECHNICIAN",
    ]);
    const parsed = z
      .object({
        ticketId: z.uuid("Invalid repair ticket ID"),
        stage: attachmentStageSchema,
      })
      .safeParse(raw);
    if (!parsed.success) {
      const fieldErrors: Record<string, string[]> = {};
      for (const [field, messages] of Object.entries(
        z.flattenError(parsed.error).fieldErrors,
      )) {
        if (messages) fieldErrors[field] = messages;
      }
      return {
        ok: false,
        error: "Invalid repair photo upload request",
        fieldErrors,
      };
    }

    const ticket = await getRepairTicketWorkAccess(
      parsed.data.ticketId,
      session.outlet.id,
    );
    if (!ticket) return { ok: false, error: "Repair ticket not found" };
    if (ticket.status === "COMPLETED" || ticket.status === "CANCELLED") {
      return { ok: false, error: "Cannot add photos to a closed repair ticket" };
    }
    if (
      session.staff.role === "TECHNICIAN" &&
      ticket.assignedTechnicianId !== session.staff.id
    ) {
      return {
        ok: false,
        error: "Claim this repair ticket before adding photos",
      };
    }

    const objectKey = buildRepairAttachmentKey(
      ticket.id,
      parsed.data.stage,
    );
    const upload = await getPresignedUploadUrl({
      objectKey,
      contentType: "image/webp",
    });
    return { ok: true, data: upload };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : "Failed to prepare repair photo upload",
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
