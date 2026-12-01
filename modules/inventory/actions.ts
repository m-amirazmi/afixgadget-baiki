"use server";

import { revalidatePath } from "next/cache";
import { asc, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import {
  catalogItems,
  outlets,
  type CatalogItem,
  type SerializedUnit,
} from "@/db/schema";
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
} from "./dal";
import {
  adjustStockSchema,
  registerSerializedUnitSchema,
  stockInSchema,
  transferStockSchema,
  upsertCatalogItemSchema,
  type ActionResult,
  type BarcodeCatalogLookupDTO,
  type CatalogItemStatus,
  type CatalogItemWithStockDTO,
  type CatalogItemType,
  type InventoryOutletOption,
  type InventorySerializedUnitDTO,
  type StockMovementDTO,
} from "./schema";

export type { ActionResult } from "./schema";

export async function listInventoryOutletsAction(): Promise<
  ActionResult<InventoryOutletOption[]>
> {
  try {
    await requireRole(["OWNER", "OUTLET_MANAGER"]);
    const rows = await db
      .select({
        id: outlets.id,
        name: outlets.name,
        isHq: outlets.isHq,
      })
      .from(outlets)
      .where(eq(outlets.status, "ACTIVE"))
      .orderBy(desc(outlets.isHq), asc(outlets.name));
    return { ok: true, data: rows };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Failed to load outlets",
    };
  }
}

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
): Promise<ActionResult<BarcodeCatalogLookupDTO | null>> {
  try {
    await requireCounterSession();
    const parsed = z.string().trim().min(1).max(80).safeParse(code);
    if (!parsed.success) return { ok: false, error: "Invalid barcode or SKU" };
    const item = await lookupCatalogByCode(parsed.data);
    return {
      ok: true,
      data: item
        ? {
            id: item.id,
            type: item.type,
            name: item.name,
            sku: item.sku,
            barcode: item.barcode,
            status: item.status,
            sellPrice: item.sellPrice,
            trackStock: item.trackStock,
            trackSerial: item.trackSerial,
          }
        : null,
    };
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

    const result = await db.transaction(async (tx) => {
      const [item] = await tx
        .select({
          status: catalogItems.status,
          trackSerial: catalogItems.trackSerial,
        })
        .from(catalogItems)
        .where(eq(catalogItems.id, parsed.data.catalogItemId))
        .for("update");
      if (!item || item.status !== "ACTIVE")
        throw new Error("Catalog item is unavailable");
      if (item.trackSerial)
        throw new Error(
          "Register individual IMEI/serial units instead of bulk stock-in",
        );
      return applyStockMovement(
        {
          catalogItemId: parsed.data.catalogItemId,
          outletId: session.outlet.id,
          type: "STOCK_IN",
          quantityDelta: parsed.data.quantity,
          staffId: session.staff.id,
          note: parsed.data.note ?? null,
        },
        tx,
      );
    });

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

    const result = await db.transaction(async (tx) => {
      const [item] = await tx
        .select({
          status: catalogItems.status,
          trackSerial: catalogItems.trackSerial,
        })
        .from(catalogItems)
        .where(eq(catalogItems.id, parsed.data.catalogItemId))
        .for("update");
      if (!item || item.status !== "ACTIVE")
        throw new Error("Catalog item is unavailable");
      if (item.trackSerial)
        throw new Error(
          "Serialized stock must be corrected by registering or selling units",
        );
      return applyStockMovement(
        {
          catalogItemId: parsed.data.catalogItemId,
          outletId: session.outlet.id,
          type: "ADJUSTMENT",
          quantityDelta: parsed.data.quantityDelta,
          staffId: session.staff.id,
          note: `[Approved by ${manager.name}] ${parsed.data.note}`,
        },
        tx,
      );
    });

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

    if (
      session.staff.role === "OUTLET_MANAGER" &&
      parsed.data.fromOutletId !== session.outlet.id
    ) {
      return {
        ok: false,
        error: "Outlet managers can only transfer stock from their active branch",
      };
    }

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
): Promise<ActionResult<InventorySerializedUnitDTO[]>> {
  try {
    const session = await requireRole(["OWNER", "OUTLET_MANAGER"]);
    const parsedId = z.uuid().safeParse(catalogItemId);
    if (!parsedId.success)
      return { ok: false, error: "Invalid catalog item ID" };
    const units = await listAvailableSerializedUnits(
      parsedId.data,
      session.outlet.id,
    );
    return {
      ok: true,
      data: units.map(
        ({ id, imeiOrSerial, condition, status, sellPrice, createdAt }) => ({
          id,
          imeiOrSerial,
          condition,
          status,
          sellPrice,
          createdAt,
        }),
      ),
    };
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
    const session = await requireRole(["OWNER", "OUTLET_MANAGER"]);
    const requestedOutlet = options?.outletId
      ? z.uuid().safeParse(options.outletId)
      : null;
    if (requestedOutlet && !requestedOutlet.success)
      return { ok: false, error: "Invalid outlet filter" };
    const requestedItem = options?.catalogItemId
      ? z.uuid().safeParse(options.catalogItemId)
      : null;
    if (requestedItem && !requestedItem.success)
      return { ok: false, error: "Invalid catalog item filter" };
    const parsedLimit =
      options?.limit === undefined
        ? { success: true as const, data: 100 }
        : z.coerce.number().int().min(1).max(200).safeParse(options.limit);
    if (!parsedLimit.success)
      return { ok: false, error: "Movement limit must be between 1 and 200" };
    const rows = await listStockMovements({
      outletId:
        session.staff.role === "OWNER" && requestedOutlet?.success
          ? requestedOutlet.data
          : session.outlet.id,
      catalogItemId: requestedItem?.success
        ? requestedItem.data
        : undefined,
      limit: parsedLimit.data,
    });
    return { ok: true, data: rows };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error ? err.message : "Failed to load stock movements",
    };
  }
}
