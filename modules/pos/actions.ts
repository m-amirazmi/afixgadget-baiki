"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { Sale } from "@/db/schema";
import { requireCounterSession } from "@/modules/auth/guards";
import { verifyManagerOverridePin } from "@/modules/auth/pin";
import {
  listRepairTickets,
  type RepairTicketSummaryDTO,
} from "@/modules/repair/dal";
import {
  createSale,
  getSaleReceipt,
  listSales,
  voidSale,
  type SaleReceiptDTO,
  type SaleSummaryDTO,
} from "./dal";
import { createSaleSchema, voidSaleSchema, type SaleStatus } from "./schema";

export type ActionResult<T = void> =
  | { ok: true; data: T }
  | { ok: false; error: string; fieldErrors?: Record<string, string[]> };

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
  allOutlets?: boolean;
  status?: SaleStatus;
  limit?: number;
}): Promise<ActionResult<SaleSummaryDTO[]>> {
  try {
    const session = await requireCounterSession();
    const rows = await listSales({
      outletId: options?.allOutlets ? undefined : session.outlet.id,
      status: options?.status,
      limit: options?.limit,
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
    await requireCounterSession();
    const receipt = await getSaleReceipt(saleId);
    return { ok: true, data: receipt };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Failed to load receipt",
    };
  }
}

export async function listReadyRepairsForPosAction(): Promise<
  ActionResult<RepairTicketSummaryDTO[]>
> {
  try {
    const session = await requireCounterSession();
    const tickets = await listRepairTickets({
      outletId: session.outlet.id,
      statuses: ["READY"],
    });
    return { ok: true, data: tickets };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error ? err.message : "Failed to load ready repairs",
    };
  }
}
