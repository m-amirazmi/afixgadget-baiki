"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import type { CatalogItem, SerializedUnit } from "@/db/schema";
import { requireCounterSession, requireRole } from "@/modules/auth/guards";
import { verifyManagerOverridePin } from "@/modules/auth/pin";
import {
  applyStockMovement,
  listAvailableSerializedUnits,
  listCatalogWithCrossBranchStock,
  listStockMovements,
  lookupCatalogByCode,
  registerSerializedUnit,
  transferStockBetweenOutlets,
  upsertCatalogItem,
  type CatalogItemWithStockDTO,
  type StockMovementDTO,
} from "./dal";
import {
  adjustStockSchema,
  registerSerializedUnitSchema,
  stockInSchema,
  transferStockSchema,
  upsertCatalogItemSchema,
  type CatalogItemStatus,
  type CatalogItemType,
} from "./schema";

export type ActionResult<T = void> =
  | { ok: true; data: T }
  | { ok: false; error: string; fieldErrors?: Record<string, string[]> };

export async function listCatalogWithStockAction(options?: {
  type?: CatalogItemType;
  status?: CatalogItemStatus;
  categoryId?: string;
  modelId?: string;
  search?: string;
}): Promise<ActionResult<CatalogItemWithStockDTO[]>> {
  try {
    await requireRole(["OWNER", "OUTLET_MANAGER"]);
    const rows = await listCatalogWithCrossBranchStock(options);
    return { ok: true, data: rows };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Failed to load catalog",
    };
  }
}

export async function scanBarcodeAction(
  code: string,
): Promise<ActionResult<CatalogItem | null>> {
  try {
    await requireCounterSession();
    const item = await lookupCatalogByCode(code);
    return { ok: true, data: item };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Barcode lookup failed",
    };
  }
}

export async function saveCatalogItemAction(
  raw: unknown,
): Promise<ActionResult<CatalogItem>> {
  try {
    const session = await requireRole(["OWNER", "OUTLET_MANAGER"]);
    const parsed = upsertCatalogItemSchema.safeParse(raw);
    if (!parsed.success)
      return {
        ok: false,
        error: "Invalid catalog item details",
        fieldErrors: z.flattenError(parsed.error).fieldErrors,
      };

    const saved = await upsertCatalogItem(parsed.data, session.outlet.id);
    revalidatePath("/stock");
    revalidatePath("/pos");
    revalidatePath("/repairs");
    return { ok: true, data: saved };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Failed to save catalog item",
    };
  }
}

export async function stockInAction(
  raw: unknown,
): Promise<ActionResult<{ newQuantity: number }>> {
  try {
    const session = await requireRole(["OWNER", "OUTLET_MANAGER"]);
    const parsed = stockInSchema.safeParse(raw);
    if (!parsed.success)
      return {
        ok: false,
        error: "Invalid stock-in input",
        fieldErrors: z.flattenError(parsed.error).fieldErrors,
      };

    const result = await db.transaction((tx) =>
      applyStockMovement(
        {
          catalogItemId: parsed.data.catalogItemId,
          outletId: session.outlet.id,
          type: "STOCK_IN",
          quantityDelta: parsed.data.quantity,
          staffId: session.staff.id,
          note: parsed.data.note ?? null,
        },
        tx,
      ),
    );

    revalidatePath("/stock");
    revalidatePath("/pos");
    return { ok: true, data: result };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Failed to record stock-in",
    };
  }
}

export async function adjustStockAction(
  raw: unknown,
): Promise<ActionResult<{ newQuantity: number }>> {
  try {
    const session = await requireCounterSession();
    const parsed = adjustStockSchema.safeParse(raw);
    if (!parsed.success)
      return {
        ok: false,
        error: "Invalid stock adjustment input",
        fieldErrors: z.flattenError(parsed.error).fieldErrors,
      };

    const manager = await verifyManagerOverridePin(
      parsed.data.managerPin,
      `${session.outlet.id}:${session.staff.id}`,
    );

    const result = await db.transaction((tx) =>
      applyStockMovement(
        {
          catalogItemId: parsed.data.catalogItemId,
          outletId: session.outlet.id,
          type: "ADJUSTMENT",
          quantityDelta: parsed.data.quantityDelta,
          staffId: session.staff.id,
          note: `[Approved by ${manager.name}] ${parsed.data.note}`,
        },
        tx,
      ),
    );

    revalidatePath("/stock");
    revalidatePath("/pos");
    return { ok: true, data: result };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Failed to adjust stock",
    };
  }
}

export async function transferStockAction(raw: unknown): Promise<ActionResult> {
  try {
    const session = await requireRole(["OWNER", "OUTLET_MANAGER"]);
    const parsed = transferStockSchema.safeParse(raw);
    if (!parsed.success)
      return {
        ok: false,
        error: "Invalid stock transfer input",
        fieldErrors: z.flattenError(parsed.error).fieldErrors,
      };

    await transferStockBetweenOutlets({
      ...parsed.data,
      staffId: session.staff.id,
    });

    revalidatePath("/stock");
    revalidatePath("/pos");
    return { ok: true, data: undefined };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Failed to transfer stock",
    };
  }
}

export async function registerSerializedUnitAction(
  raw: unknown,
): Promise<ActionResult<SerializedUnit>> {
  try {
    const session = await requireRole(["OWNER", "OUTLET_MANAGER"]);
    const parsed = registerSerializedUnitSchema.safeParse(raw);
    if (!parsed.success)
      return {
        ok: false,
        error: "Invalid IMEI/serial details",
        fieldErrors: z.flattenError(parsed.error).fieldErrors,
      };

    const created = await registerSerializedUnit(
      parsed.data,
      session.outlet.id,
      session.staff.id,
    );

    revalidatePath("/stock");
    revalidatePath("/pos");
    return { ok: true, data: created };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error ? err.message : "Failed to register IMEI/serial",
    };
  }
}

export async function listAvailableSerializedUnitsAction(
  catalogItemId: string,
): Promise<ActionResult<SerializedUnit[]>> {
  try {
    const session = await requireCounterSession();
    const units = await listAvailableSerializedUnits(
      catalogItemId,
      session.outlet.id,
    );
    return { ok: true, data: units };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error ? err.message : "Failed to load serialized units",
    };
  }
}

export async function listStockMovementsAction(options?: {
  outletId?: string;
  catalogItemId?: string;
  limit?: number;
}): Promise<ActionResult<StockMovementDTO[]>> {
  try {
    await requireRole(["OWNER", "OUTLET_MANAGER"]);
    const rows = await listStockMovements(options);
    return { ok: true, data: rows };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error ? err.message : "Failed to load stock movements",
    };
  }
}
