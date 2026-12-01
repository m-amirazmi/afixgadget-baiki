import "server-only";

import { and, asc, desc, eq, ilike, inArray, or } from "drizzle-orm";
import { db } from "@/db";
import {
  brands,
  catalogItems,
  categories,
  models,
  outlets,
  outletStock,
  serializedUnits,
  stockMovements,
  users,
  type CatalogItem,
  type SerializedUnit,
} from "@/db/schema";
import type {
  BranchStockLevel,
  CatalogItemWithStockDTO,
  CatalogItemStatus,
  CatalogItemType,
  RegisterSerializedUnitInput,
  StockMovementDTO,
  StockMovementType,
  UpsertCatalogItemInput,
} from "./schema";

export type DbExecutor =
  typeof db | Parameters<Parameters<typeof db.transaction>[0]>[0];

function isUniqueViolation(err: unknown): boolean {
  return (
    typeof err === "object" &&
    err !== null &&
    "code" in err &&
    (err as { code?: string }).code === "23505"
  );
}

export async function listCatalogWithCrossBranchStock(
  options?: {
    type?: CatalogItemType;
    status?: CatalogItemStatus;
    categoryId?: string;
    modelId?: string;
    search?: string;
  },
  executor: DbExecutor = db,
): Promise<CatalogItemWithStockDTO[]> {
  const filters = [];
  if (options?.type) filters.push(eq(catalogItems.type, options.type));
  if (options?.status) filters.push(eq(catalogItems.status, options.status));
  if (options?.categoryId)
    filters.push(eq(catalogItems.categoryId, options.categoryId));
  if (options?.modelId) filters.push(eq(catalogItems.modelId, options.modelId));
  if (options?.search && options.search.trim().length > 0) {
    const pattern = `%${options.search.trim()}%`;
    filters.push(
      or(
        ilike(catalogItems.name, pattern),
        ilike(catalogItems.sku, pattern),
        ilike(catalogItems.barcode, pattern),
      ),
    );
  }

  const [items, activeOutlets] = await Promise.all([
    executor
      .select({
        item: catalogItems,
        categoryName: categories.name,
        brandName: brands.name,
        modelName: models.name,
      })
      .from(catalogItems)
      .leftJoin(categories, eq(catalogItems.categoryId, categories.id))
      .leftJoin(brands, eq(catalogItems.brandId, brands.id))
      .leftJoin(models, eq(catalogItems.modelId, models.id))
      .where(filters.length > 0 ? and(...filters) : undefined)
      .orderBy(asc(catalogItems.name)),
    executor
      .select()
      .from(outlets)
      .where(eq(outlets.status, "ACTIVE"))
      .orderBy(desc(outlets.isHq), asc(outlets.name)),
  ]);

  if (items.length === 0) return [];

  const itemIds = items.map((row) => row.item.id);
  const stockRows = await executor
    .select()
    .from(outletStock)
    .where(inArray(outletStock.catalogItemId, itemIds));

  const stockMap = new Map<
    string,
    Map<string, { quantity: number; minAlert: number }>
  >();
  for (const s of stockRows) {
    const byOutlet = stockMap.get(s.catalogItemId) ?? new Map();
    byOutlet.set(s.outletId, { quantity: s.quantity, minAlert: s.minAlert });
    stockMap.set(s.catalogItemId, byOutlet);
  }

  return items.map(({ item, categoryName, brandName, modelName }) => {
    const byOutlet = stockMap.get(item.id);
    const branchStocks: BranchStockLevel[] = activeOutlets.map((outlet) => {
      const entry = byOutlet?.get(outlet.id);
      return {
        outletId: outlet.id,
        outletName: outlet.name,
        isHq: outlet.isHq,
        quantity: entry?.quantity ?? 0,
        minAlert: entry?.minAlert ?? 0,
      };
    });

    const totalStock = branchStocks.reduce((acc, b) => acc + b.quantity, 0);

    return {
      ...item,
      categoryName,
      brandName,
      modelName,
      branchStocks,
      totalStock,
    };
  });
}

export async function lookupCatalogByCode(
  code: string,
  executor: DbExecutor = db,
): Promise<CatalogItem | null> {
  const trimmed = code.trim();
  if (!trimmed) return null;

  const [item] = await executor
    .select()
    .from(catalogItems)
    .where(
      and(
        eq(catalogItems.status, "ACTIVE"),
        or(eq(catalogItems.barcode, trimmed), eq(catalogItems.sku, trimmed)),
      ),
    )
    .limit(1);

  return item ?? null;
}

export async function upsertCatalogItem(
  input: UpsertCatalogItemInput,
  activeOutletId: string,
): Promise<CatalogItem> {
  try {
    return await db.transaction(async (tx) => {
      let item: CatalogItem;

      if (input.brandId && !input.categoryId)
        throw new Error("Choose the brand's category before saving");
      if (input.modelId && !input.brandId)
        throw new Error("Choose the model's brand before saving");
      if (input.brandId) {
        const [brand] = await tx
          .select({ categoryId: brands.categoryId })
          .from(brands)
          .where(eq(brands.id, input.brandId))
          .limit(1);
        if (!brand || brand.categoryId !== input.categoryId)
          throw new Error("Selected brand does not belong to this category");
      }
      if (input.modelId) {
        const [model] = await tx
          .select({ brandId: models.brandId })
          .from(models)
          .where(eq(models.id, input.modelId))
          .limit(1);
        if (!model || model.brandId !== input.brandId)
          throw new Error("Selected model does not belong to this brand");
      }

      if (input.id) {
        const [existing] = await tx
          .select()
          .from(catalogItems)
          .where(eq(catalogItems.id, input.id))
          .for("update");
        if (!existing) throw new Error("Catalog item not found");

        if (
          existing.trackSerial !== input.trackSerial ||
          (existing.trackStock && !input.trackStock)
        ) {
          const [stockRows, [serializedUnit]] = await Promise.all([
            tx
              .select({ quantity: outletStock.quantity })
              .from(outletStock)
              .where(eq(outletStock.catalogItemId, existing.id)),
            tx
              .select({ id: serializedUnits.id })
              .from(serializedUnits)
              .where(eq(serializedUnits.catalogItemId, existing.id))
              .limit(1),
          ]);
          const hasStock = stockRows.some((row) => row.quantity > 0);
          if (
            (existing.trackSerial !== input.trackSerial &&
              (hasStock || serializedUnit)) ||
            (!input.trackStock && (hasStock || serializedUnit))
          ) {
            throw new Error(
              "Tracking settings cannot change while this item has stock or serialized-unit history",
            );
          }
        }

        const [updated] = await tx
          .update(catalogItems)
          .set({
            type: input.type,
            name: input.name,
            sku: input.sku ?? null,
            barcode: input.barcode ?? null,
            categoryId: input.categoryId ?? null,
            brandId: input.brandId ?? null,
            modelId: input.modelId ?? null,
            costPrice: input.costPrice,
            sellPrice: input.sellPrice,
            trackStock: input.trackStock,
            trackSerial: input.trackSerial,
            status: input.status,
          })
          .where(eq(catalogItems.id, input.id))
          .returning();

        if (!updated) throw new Error("Catalog item not found");
        item = updated;
      } else {
        const [created] = await tx
          .insert(catalogItems)
          .values({
            type: input.type,
            name: input.name,
            sku: input.sku ?? null,
            barcode: input.barcode ?? null,
            categoryId: input.categoryId ?? null,
            brandId: input.brandId ?? null,
            modelId: input.modelId ?? null,
            costPrice: input.costPrice,
            sellPrice: input.sellPrice,
            trackStock: input.trackStock,
            trackSerial: input.trackSerial,
            status: input.status,
          })
          .returning();
        item = created;
      }

      if (item.trackStock) {
        await tx
          .insert(outletStock)
          .values({
            catalogItemId: item.id,
            outletId: activeOutletId,
            quantity: 0,
            minAlert: input.minAlert,
          })
          .onConflictDoUpdate({
            target: [outletStock.catalogItemId, outletStock.outletId],
            set: { minAlert: input.minAlert },
          });
      }

      return item;
    });
  } catch (err) {
    if (isUniqueViolation(err)) {
      throw new Error(
        "SKU or barcode is already assigned to another catalog item",
      );
    }
    throw err;
  }
}

export async function applyStockMovement(
  params: {
    catalogItemId: string;
    outletId: string;
    type: StockMovementType;
    quantityDelta: number;
    staffId: string;
    referenceId?: string | null;
    note?: string | null;
  },
  executor: DbExecutor = db,
): Promise<{ newQuantity: number }> {
  if (params.quantityDelta === 0)
    throw new Error("Stock movement delta cannot be zero");

  const [item] = await executor
    .select()
    .from(catalogItems)
    .where(eq(catalogItems.id, params.catalogItemId))
    .limit(1);

  if (!item) throw new Error("Catalog item not found");

  if (!item.trackStock)
    throw new Error(`Stock tracking is disabled for "${item.name}"`);

  await executor
    .insert(outletStock)
    .values({
      catalogItemId: params.catalogItemId,
      outletId: params.outletId,
      quantity: 0,
      minAlert: 0,
    })
    .onConflictDoNothing({
      target: [outletStock.catalogItemId, outletStock.outletId],
    });

  const [stockRow] = await executor
    .select()
    .from(outletStock)
    .where(
      and(
        eq(outletStock.catalogItemId, params.catalogItemId),
        eq(outletStock.outletId, params.outletId),
      ),
    )
    .for("update");

  const currentQty = stockRow?.quantity ?? 0;
  const nextQty = currentQty + params.quantityDelta;

  if (nextQty < 0)
    throw new Error(
      `Insufficient stock for "${item.name}" (available: ${currentQty}, requested: ${Math.abs(params.quantityDelta)})`,
    );

  await executor
    .update(outletStock)
    .set({ quantity: nextQty })
    .where(eq(outletStock.id, stockRow.id));

  await executor.insert(stockMovements).values({
    catalogItemId: params.catalogItemId,
    outletId: params.outletId,
    type: params.type,
    quantityDelta: params.quantityDelta,
    referenceId: params.referenceId ?? null,
    note: params.note ?? null,
    staffId: params.staffId,
  });

  return { newQuantity: nextQty };
}

export async function transferStockBetweenOutlets(params: {
  catalogItemId: string;
  fromOutletId: string;
  toOutletId: string;
  quantity: number;
  staffId: string;
  note?: string | null;
}): Promise<void> {
  await db.transaction(async (tx) => {
    const [[item], [fromOutlet], [toOutlet]] = await Promise.all([
      tx
        .select({
          name: catalogItems.name,
          status: catalogItems.status,
          trackSerial: catalogItems.trackSerial,
        })
        .from(catalogItems)
        .where(eq(catalogItems.id, params.catalogItemId))
        .limit(1),
      tx
        .select({ name: outlets.name, status: outlets.status })
        .from(outlets)
        .where(eq(outlets.id, params.fromOutletId))
        .limit(1),
      tx
        .select({ name: outlets.name, status: outlets.status })
        .from(outlets)
        .where(eq(outlets.id, params.toOutletId))
        .limit(1),
    ]);

    if (
      !item ||
      item.status !== "ACTIVE" ||
      !fromOutlet ||
      !toOutlet ||
      fromOutlet.status !== "ACTIVE" ||
      toOutlet.status !== "ACTIVE"
    )
      throw new Error("Invalid source or destination outlet");
    if (item.trackSerial)
      throw new Error("Serialized units must be transferred individually");

    const reasonPrefix = `Transfer ${fromOutlet.name} → ${toOutlet.name}`;
    const fullNote = params.note
      ? `${reasonPrefix}: ${params.note}`
      : reasonPrefix;

    await applyStockMovement(
      {
        catalogItemId: params.catalogItemId,
        outletId: params.fromOutletId,
        type: "TRANSFER",
        quantityDelta: -params.quantity,
        staffId: params.staffId,
        note: fullNote,
      },
      tx,
    );

    await applyStockMovement(
      {
        catalogItemId: params.catalogItemId,
        outletId: params.toOutletId,
        type: "TRANSFER",
        quantityDelta: params.quantity,
        staffId: params.staffId,
        note: fullNote,
      },
      tx,
    );
  });
}

export async function registerSerializedUnit(
  input: RegisterSerializedUnitInput,
  outletId: string,
  staffId: string,
): Promise<SerializedUnit> {
  try {
    return await db.transaction(async (tx) => {
      const [item] = await tx
        .select()
        .from(catalogItems)
        .where(eq(catalogItems.id, input.catalogItemId))
        .limit(1);

      if (!item) throw new Error("Catalog item not found");
      if (item.status !== "ACTIVE")
        throw new Error("Inactive catalog items cannot receive serialized units");

      if (!item.trackSerial)
        throw new Error(
          `"${item.name}" is not configured for IMEI/serial tracking`,
        );

      const [unit] = await tx
        .insert(serializedUnits)
        .values({
          catalogItemId: input.catalogItemId,
          outletId,
          imeiOrSerial: input.imeiOrSerial,
          condition: input.condition,
          costPrice: input.costPrice ?? item.costPrice,
          sellPrice: input.sellPrice ?? item.sellPrice,
          status: "IN_STOCK",
        })
        .returning();

      await applyStockMovement(
        {
          catalogItemId: input.catalogItemId,
          outletId,
          type: "STOCK_IN",
          quantityDelta: 1,
          staffId,
          referenceId: unit.id,
          note: `IMEI/Serial registered: ${unit.imeiOrSerial}`,
        },
        tx,
      );

      return unit;
    });
  } catch (err) {
    if (isUniqueViolation(err))
      throw new Error("This IMEI or serial number is already registered");
    throw err;
  }
}

export async function listAvailableSerializedUnits(
  catalogItemId: string,
  outletId: string,
  executor: DbExecutor = db,
): Promise<SerializedUnit[]> {
  return executor
    .select()
    .from(serializedUnits)
    .where(
      and(
        eq(serializedUnits.catalogItemId, catalogItemId),
        eq(serializedUnits.outletId, outletId),
        eq(serializedUnits.status, "IN_STOCK"),
      ),
    )
    .orderBy(desc(serializedUnits.createdAt));
}

export async function listStockMovements(
  options?: {
    outletId?: string;
    catalogItemId?: string;
    limit?: number;
  },
  executor: DbExecutor = db,
): Promise<StockMovementDTO[]> {
  const filters = [];
  if (options?.outletId)
    filters.push(eq(stockMovements.outletId, options.outletId));
  if (options?.catalogItemId)
    filters.push(eq(stockMovements.catalogItemId, options.catalogItemId));

  return executor
    .select({
      id: stockMovements.id,
      catalogItemId: stockMovements.catalogItemId,
      itemName: catalogItems.name,
      itemSku: catalogItems.sku,
      outletId: stockMovements.outletId,
      outletName: outlets.name,
      type: stockMovements.type,
      quantityDelta: stockMovements.quantityDelta,
      referenceId: stockMovements.referenceId,
      note: stockMovements.note,
      staffId: stockMovements.staffId,
      staffName: users.name,
      createdAt: stockMovements.createdAt,
    })
    .from(stockMovements)
    .innerJoin(catalogItems, eq(stockMovements.catalogItemId, catalogItems.id))
    .innerJoin(outlets, eq(stockMovements.outletId, outlets.id))
    .innerJoin(users, eq(stockMovements.staffId, users.id))
    .where(filters.length > 0 ? and(...filters) : undefined)
    .orderBy(desc(stockMovements.createdAt))
    .limit(options?.limit ?? 100);
}
