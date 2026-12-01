"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { Sale } from "@/db/schema";
import { requireCounterSession } from "@/modules/auth/guards";
import { verifyManagerOverridePin } from "@/modules/auth/pin";
import { listRepairTickets } from "@/modules/repair/dal";
import {
  createSale,
  findPosCatalogItemByCode,
  getSaleReceipt,
  listPosAvailableSerializedUnits,
  listPosCatalogItems,
  listSales,
  voidSale,
} from "./dal";
import {
  createSaleSchema,
  voidSaleSchema,
  type ActionResult,
  type PosCatalogItemDTO,
  type PosReadyRepairDTO,
  type PosSerializedUnitDTO,
  type SaleReceiptDTO,
  type SaleStatus,
  type SaleSummaryDTO,
} from "./schema";

export type { ActionResult } from "./schema";

export async function listPosCatalogItemsAction(options?: {
  categoryId?: string;
  brandId?: string;
  modelId?: string;
  search?: string;
}): Promise<ActionResult<PosCatalogItemDTO[]>> {
  try {
    const session = await requireCounterSession();
    const parsed = z
      .object({
        categoryId: z.uuid().optional(),
        brandId: z.uuid().optional(),
        modelId: z.uuid().optional(),
        search: z.string().trim().max(80).optional(),
      })
      .safeParse(options ?? {});
    if (!parsed.success)
      return {
        ok: false,
        error: "Invalid catalog filter",
        fieldErrors: z.flattenError(parsed.error).fieldErrors,
      };
    const rows = await listPosCatalogItems(
      session.outlet.id,
      parsed.data,
    );
    return { ok: true, data: rows };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Failed to load POS catalog",
    };
  }
}

export async function findPosItemByCodeAction(
  code: string,
): Promise<ActionResult<PosCatalogItemDTO | null>> {
  try {
    const session = await requireCounterSession();
    const parsed = z.string().trim().min(1).max(80).safeParse(code);
    if (!parsed.success) return { ok: false, error: "Invalid barcode or SKU" };
    const item = await findPosCatalogItemByCode(
      session.outlet.id,
      parsed.data,
    );
    return { ok: true, data: item };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Barcode lookup failed",
    };
  }
}

export async function listPosSerializedUnitsAction(
  catalogItemId: string,
): Promise<ActionResult<PosSerializedUnitDTO[]>> {
  try {
    const session = await requireCounterSession();
    const parsed = z.uuid().safeParse(catalogItemId);
    if (!parsed.success)
      return { ok: false, error: "Invalid catalog item ID" };
    const units = await listPosAvailableSerializedUnits(
      parsed.data,
      session.outlet.id,
    );
    return { ok: true, data: units };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error ? err.message : "Failed to load available units",
    };
  }
}

export async function createSaleAction(
  raw: unknown,
): Promise<ActionResult<Sale>> {
  try {
    const session = await requireCounterSession();
    const parsed = createSaleSchema.safeParse(raw);
    if (!parsed.success) {
      return {
        ok: false,
        error: "Invalid checkout payload",
        fieldErrors: z.flattenError(parsed.error).fieldErrors,
      };
    }

    let discountApprovedById: string | null = null;
    if (Number(parsed.data.discountAmount) > 0) {
      if (!parsed.data.managerPin) {
        return {
          ok: false,
          error: "Manager 4-digit PIN override is required for discounts",
        };
      }
      const manager = await verifyManagerOverridePin(
        parsed.data.managerPin,
        `${session.outlet.id}:${session.staff.id}`,
      );
      discountApprovedById = manager.id;
    }

    const sale = await createSale({
      input: parsed.data,
      outletId: session.outlet.id,
      staffId: session.staff.id,
      discountApprovedById,
    });

    revalidatePath("/pos");
    revalidatePath("/repairs");
    revalidatePath("/stock");
    return { ok: true, data: sale };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Failed to complete checkout",
    };
  }
}

export async function voidSaleAction(
  raw: unknown,
): Promise<ActionResult<Sale>> {
  try {
    const session = await requireCounterSession();
    const parsed = voidSaleSchema.safeParse(raw);
    if (!parsed.success) {
      return {
        ok: false,
        error: "Invalid receipt void request",
        fieldErrors: z.flattenError(parsed.error).fieldErrors,
      };
    }

    const manager = await verifyManagerOverridePin(
      parsed.data.managerPin,
      `${session.outlet.id}:${session.staff.id}`,
    );

    const voided = await voidSale({
      saleId: parsed.data.saleId,
      outletId: session.outlet.id,
      staffId: session.staff.id,
      voidApprovedById: manager.id,
    });

    revalidatePath("/pos");
    revalidatePath("/repairs");
    revalidatePath("/stock");
    return { ok: true, data: voided };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Failed to void receipt",
    };
  }
}

export async function listSalesAction(options?: {
  status?: SaleStatus;
  limit?: number;
}): Promise<ActionResult<SaleSummaryDTO[]>> {
  try {
    const session = await requireCounterSession();
    const parsed = z
      .object({
        status: z.enum(["COMPLETED", "VOIDED"]).optional(),
        limit: z.coerce.number().int().min(1).max(100).default(30),
      })
      .safeParse(options ?? {});
    if (!parsed.success)
      return {
        ok: false,
        error: "Invalid sales history filters",
        fieldErrors: z.flattenError(parsed.error).fieldErrors,
      };
    const rows = await listSales({
      outletId: session.outlet.id,
      status: parsed.data.status,
      limit: parsed.data.limit,
    });
    return { ok: true, data: rows };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error ? err.message : "Failed to load sales history",
    };
  }
}

export async function getSaleReceiptAction(
  saleId: string,
): Promise<ActionResult<SaleReceiptDTO | null>> {
  try {
    const session = await requireCounterSession();
    const parsed = z.uuid().safeParse(saleId);
    if (!parsed.success)
      return { ok: false, error: "Invalid receipt ID" };
    const receipt = await getSaleReceipt(parsed.data, session.outlet.id);
    return { ok: true, data: receipt };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Failed to load receipt",
    };
  }
}

export async function listReadyRepairsForPosAction(): Promise<
  ActionResult<PosReadyRepairDTO[]>
> {
  try {
    const session = await requireCounterSession();
    const tickets = await listRepairTickets({
      outletId: session.outlet.id,
      statuses: ["READY"],
    });
    return {
      ok: true,
      data: tickets.map((ticket) => ({
        id: ticket.id,
        ticketNo: ticket.ticketNo,
        customerName: ticket.customerName,
        customerPhone: ticket.customerPhone,
        brandName: ticket.brandName,
        modelName: ticket.modelName,
        estimatedPrice: ticket.estimatedPrice,
        billedTotal: ticket.billedTotal,
      })),
    };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error ? err.message : "Failed to load ready repairs",
    };
  }
}
