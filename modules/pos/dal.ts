import "server-only";

import { and, asc, desc, eq, ilike, inArray, like, or } from "drizzle-orm";
import { db } from "@/db";
import {
  brands,
  catalogItems,
  categories,
  customers,
  models,
  outlets,
  outletStock,
  repairStatusLogs,
  repairTicketItems,
  repairTickets,
  saleItems,
  sales,
  serializedUnits,
  shopSettings,
  users,
  type Sale,
} from "@/db/schema";
import { applyStockMovement } from "@/modules/inventory/dal";
import type {
  CreateSaleInput,
  PosCatalogItemDTO,
  PosSerializedUnitDTO,
  SaleReceiptDTO,
  SaleStatus,
  SaleSummaryDTO,
} from "./schema";

export type DbExecutor =
  typeof db | Parameters<Parameters<typeof db.transaction>[0]>[0];

export async function listPosCatalogItems(
  outletId: string,
  options?: {
    categoryId?: string;
    brandId?: string;
    modelId?: string;
    search?: string;
  },
  executor: DbExecutor = db,
): Promise<PosCatalogItemDTO[]> {
  const filters = [
    eq(catalogItems.type, "RETAIL"),
    eq(catalogItems.status, "ACTIVE"),
  ];
  if (options?.categoryId)
    filters.push(eq(catalogItems.categoryId, options.categoryId));
  if (options?.brandId) filters.push(eq(catalogItems.brandId, options.brandId));
  if (options?.modelId) filters.push(eq(catalogItems.modelId, options.modelId));
  if (options?.search?.trim()) {
    const pattern = `%${options.search.trim()}%`;
    filters.push(
      or(
        ilike(catalogItems.name, pattern),
        ilike(catalogItems.sku, pattern),
        ilike(catalogItems.barcode, pattern),
        ilike(brands.name, pattern),
        ilike(models.name, pattern),
      )!,
    );
  }

  const rows = await executor
    .select({
      id: catalogItems.id,
      name: catalogItems.name,
      type: catalogItems.type,
      sku: catalogItems.sku,
      barcode: catalogItems.barcode,
      categoryId: catalogItems.categoryId,
      brandId: catalogItems.brandId,
      modelId: catalogItems.modelId,
      categoryName: categories.name,
      brandName: brands.name,
      modelName: models.name,
      sellPrice: catalogItems.sellPrice,
      trackStock: catalogItems.trackStock,
      trackSerial: catalogItems.trackSerial,
      quantity: outletStock.quantity,
    })
    .from(catalogItems)
    .leftJoin(categories, eq(catalogItems.categoryId, categories.id))
    .leftJoin(brands, eq(catalogItems.brandId, brands.id))
    .leftJoin(models, eq(catalogItems.modelId, models.id))
    .leftJoin(
      outletStock,
      and(
        eq(outletStock.catalogItemId, catalogItems.id),
        eq(outletStock.outletId, outletId),
      ),
    )
    .where(and(...filters))
    .orderBy(asc(catalogItems.name));

  return rows.map((row) => ({ ...row, type: "RETAIL", quantity: row.quantity ?? 0 }));
}

export async function findPosCatalogItemByCode(
  outletId: string,
  code: string,
  executor: DbExecutor = db,
): Promise<PosCatalogItemDTO | null> {
  const trimmed = code.trim();
  if (!trimmed) return null;
  const [row] = await executor
    .select({
      id: catalogItems.id,
      name: catalogItems.name,
      type: catalogItems.type,
      sku: catalogItems.sku,
      barcode: catalogItems.barcode,
      categoryId: catalogItems.categoryId,
      brandId: catalogItems.brandId,
      modelId: catalogItems.modelId,
      categoryName: categories.name,
      brandName: brands.name,
      modelName: models.name,
      sellPrice: catalogItems.sellPrice,
      trackStock: catalogItems.trackStock,
      trackSerial: catalogItems.trackSerial,
      quantity: outletStock.quantity,
    })
    .from(catalogItems)
    .leftJoin(categories, eq(catalogItems.categoryId, categories.id))
    .leftJoin(brands, eq(catalogItems.brandId, brands.id))
    .leftJoin(models, eq(catalogItems.modelId, models.id))
    .leftJoin(
      outletStock,
      and(
        eq(outletStock.catalogItemId, catalogItems.id),
        eq(outletStock.outletId, outletId),
      ),
    )
    .where(
      and(
        eq(catalogItems.type, "RETAIL"),
        eq(catalogItems.status, "ACTIVE"),
        or(
          eq(catalogItems.barcode, trimmed),
          eq(catalogItems.sku, trimmed),
        ),
      ),
    )
    .limit(1);
  if (!row) return null;
  return { ...row, type: "RETAIL", quantity: row.quantity ?? 0 };
}

export async function listPosAvailableSerializedUnits(
  catalogItemId: string,
  outletId: string,
  executor: DbExecutor = db,
): Promise<PosSerializedUnitDTO[]> {
  const rows = await executor
    .select({
      id: serializedUnits.id,
      imeiOrSerial: serializedUnits.imeiOrSerial,
      condition: serializedUnits.condition,
      sellPrice: serializedUnits.sellPrice,
    })
    .from(serializedUnits)
    .innerJoin(
      catalogItems,
      and(
        eq(serializedUnits.catalogItemId, catalogItems.id),
        eq(catalogItems.type, "RETAIL"),
        eq(catalogItems.trackSerial, true),
        eq(catalogItems.status, "ACTIVE"),
      ),
    )
    .where(
      and(
        eq(serializedUnits.catalogItemId, catalogItemId),
        eq(serializedUnits.outletId, outletId),
        eq(serializedUnits.status, "IN_STOCK"),
      ),
    )
    .orderBy(asc(serializedUnits.imeiOrSerial));
  return rows;
}

function toCents(amount: string | number): number {
  const num = typeof amount === "number" ? amount : Number(amount);
  return Math.round(num * 100);
}

function fromCents(cents: number): string {
  return (cents / 100).toFixed(2);
}

function getMytReceiptPrefix(): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kuala_Lumpur",
    year: "2-digit",
    month: "2-digit",
  }).formatToParts(new Date());

  const yy = parts.find((p) => p.type === "year")?.value ?? "26";
  const mm = parts.find((p) => p.type === "month")?.value ?? "01";
  return `INV-${yy}${mm}-`;
}

async function generateNextReceiptNo(executor: DbExecutor): Promise<string> {
  const prefix = getMytReceiptPrefix();
  const [latest] = await executor
    .select({ receiptNo: sales.receiptNo })
    .from(sales)
    .where(like(sales.receiptNo, `${prefix}%`))
    .orderBy(desc(sales.receiptNo))
    .limit(1);

  const lastSeq = latest
    ? Number.parseInt(latest.receiptNo.slice(prefix.length), 10) || 0
    : 0;
  const nextSeq = String(lastSeq + 1).padStart(4, "0");
  return `${prefix}${nextSeq}`;
}

export async function createSale(params: {
  input: CreateSaleInput;
  outletId: string;
  staffId: string;
  discountApprovedById: string | null;
}): Promise<Sale> {
  return db.transaction(async (tx) => {
    const { input, outletId, staffId, discountApprovedById } = params;

    const preparedLines: {
      catalogItemId: string | null;
      serializedUnitId: string | null;
      repairTicketId: string | null;
      description: string;
      quantity: number;
      unitPriceCents: number;
      lineTotalCents: number;
      stockDeductionCatalogId: string | null;
    }[] = [];

    let inferredCustomerId: string | null = input.customerId ?? null;

    for (const line of input.items) {
      if (line.repairTicketId) {
        const [ticketRow] = await tx
          .select({
            ticket: repairTickets,
            brandName: brands.name,
            modelName: models.name,
          })
          .from(repairTickets)
          .innerJoin(models, eq(repairTickets.modelId, models.id))
          .innerJoin(brands, eq(models.brandId, brands.id))
          .where(eq(repairTickets.id, line.repairTicketId))
          .for("update");

        if (!ticketRow) {
          throw new Error("Repair ticket not found");
        }

        const { ticket, brandName, modelName } = ticketRow;

        if (ticket.outletId !== outletId) {
          throw new Error(
            `Repair ticket ${ticket.ticketNo} belongs to another branch`,
          );
        }

        if (ticket.status !== "READY") {
          throw new Error(
            `Repair ticket ${ticket.ticketNo} must be READY before checkout (current: ${ticket.status})`,
          );
        }

        const ticketItems = await tx
          .select()
          .from(repairTicketItems)
          .where(eq(repairTicketItems.repairTicketId, ticket.id));

        const itemsTotalCents = ticketItems.reduce(
          (sum, item) => sum + toCents(item.unitPrice) * item.quantity,
          0,
        );
        const ticketPriceCents =
          itemsTotalCents > 0
            ? itemsTotalCents
            : toCents(ticket.estimatedPrice);

        if (!inferredCustomerId) {
          inferredCustomerId = ticket.customerId;
        }

        await tx
          .update(repairTickets)
          .set({
            status: "COMPLETED",
            completedAt: new Date(),
          })
          .where(eq(repairTickets.id, ticket.id));

        await tx.insert(repairStatusLogs).values({
          repairTicketId: ticket.id,
          fromStatus: "READY",
          toStatus: "COMPLETED",
          note: "Settled at POS counter",
          changedById: staffId,
        });

        const reservedUnitIds = ticketItems
          .map((i) => i.serializedUnitId)
          .filter((id): id is string => Boolean(id));

        if (reservedUnitIds.length > 0) {
          await tx
            .update(serializedUnits)
            .set({ status: "SOLD", soldAt: new Date() })
            .where(inArray(serializedUnits.id, reservedUnitIds));
        }

        preparedLines.push({
          catalogItemId: null,
          serializedUnitId: null,
          repairTicketId: ticket.id,
          description: `Repair ${ticket.ticketNo} — ${brandName} ${modelName}`,
          quantity: 1,
          unitPriceCents: ticketPriceCents,
          lineTotalCents: ticketPriceCents,
          stockDeductionCatalogId: null,
        });
        continue;
      }

      if (!line.catalogItemId) {
        throw new Error("Missing catalog item ID");
      }

      const [catalogItem] = await tx
        .select()
        .from(catalogItems)
        .where(eq(catalogItems.id, line.catalogItemId))
        .limit(1);

      if (!catalogItem || catalogItem.status !== "ACTIVE") {
        throw new Error("One or more selected products are unavailable");
      }
      if (catalogItem.type !== "RETAIL") {
        throw new Error(`"${catalogItem.name}" is not a retail POS item`);
      }

      if (catalogItem.trackSerial) {
        if (!line.serializedUnitId) {
          throw new Error(`Select an IMEI/serial for "${catalogItem.name}"`);
        }

        const [unit] = await tx
          .select()
          .from(serializedUnits)
          .where(eq(serializedUnits.id, line.serializedUnitId))
          .for("update");

        if (
          !unit ||
          unit.catalogItemId !== catalogItem.id ||
          unit.outletId !== outletId ||
          unit.status !== "IN_STOCK"
        ) {
          throw new Error(
            `Selected IMEI/serial for "${catalogItem.name}" is not available at this branch`,
          );
        }

        await tx
          .update(serializedUnits)
          .set({ status: "SOLD", soldAt: new Date() })
          .where(eq(serializedUnits.id, unit.id));

        const resolvedUnitPrice = unit.sellPrice ?? catalogItem.sellPrice;
        const unitPriceCents = toCents(resolvedUnitPrice);

        preparedLines.push({
          catalogItemId: catalogItem.id,
          serializedUnitId: unit.id,
          repairTicketId: null,
          description: `${catalogItem.name} (IMEI/SN: ${unit.imeiOrSerial})`,
          quantity: 1,
          unitPriceCents,
          lineTotalCents: unitPriceCents,
          stockDeductionCatalogId: catalogItem.trackStock
            ? catalogItem.id
            : null,
        });
        continue;
      }

      if (line.serializedUnitId) {
        throw new Error(
          `Select an IMEI/serial-tracked product for unit "${line.serializedUnitId}"`,
        );
      }

      const unitPriceCents = toCents(catalogItem.sellPrice);
      const lineTotalCents = unitPriceCents * line.quantity;

      preparedLines.push({
        catalogItemId: catalogItem.id,
        serializedUnitId: null,
        repairTicketId: null,
        description: catalogItem.name,
        quantity: line.quantity,
        unitPriceCents,
        lineTotalCents,
        stockDeductionCatalogId: catalogItem.trackStock ? catalogItem.id : null,
      });
    }

    const subtotalCents = preparedLines.reduce(
      (sum, line) => sum + line.lineTotalCents,
      0,
    );
    const discountCents = toCents(input.discountAmount);

    if (discountCents > subtotalCents) {
      throw new Error("Discount amount cannot exceed subtotal");
    }
    if (discountCents > 0 && !discountApprovedById) {
      throw new Error("Manager approval is required for discounts");
    }

    const totalCents = subtotalCents - discountCents;
    const receiptNo = await generateNextReceiptNo(tx);

    const [sale] = await tx
      .insert(sales)
      .values({
        receiptNo,
        outletId,
        customerId: inferredCustomerId,
        staffId,
        subtotal: fromCents(subtotalCents),
        discountAmount: fromCents(discountCents),
        discountApprovedById: discountCents > 0 ? discountApprovedById : null,
        total: fromCents(totalCents),
        paymentMethod: input.paymentMethod,
        status: "COMPLETED",
      })
      .returning();

    await tx.insert(saleItems).values(
      preparedLines.map((line) => ({
        saleId: sale.id,
        catalogItemId: line.catalogItemId,
        serializedUnitId: line.serializedUnitId,
        repairTicketId: line.repairTicketId,
        description: line.description,
        quantity: line.quantity,
        unitPrice: fromCents(line.unitPriceCents),
        lineTotal: fromCents(line.lineTotalCents),
      })),
    );

    for (const line of preparedLines) {
      if (line.stockDeductionCatalogId) {
        await applyStockMovement(
          {
            catalogItemId: line.stockDeductionCatalogId,
            outletId,
            type: "SALE",
            quantityDelta: -line.quantity,
            staffId,
            referenceId: sale.id,
            note: `Receipt ${sale.receiptNo}`,
          },
          tx,
        );
      }
    }

    return sale;
  });
}

export async function voidSale(params: {
  saleId: string;
  outletId: string;
  staffId: string;
  voidApprovedById: string;
}): Promise<Sale> {
  return db.transaction(async (tx) => {
    const [sale] = await tx
      .select()
      .from(sales)
      .where(and(eq(sales.id, params.saleId), eq(sales.outletId, params.outletId)))
      .for("update");

    if (!sale) {
      throw new Error("Sale receipt not found");
    }

    if (sale.status === "VOIDED") {
      throw new Error("This receipt has already been voided");
    }

    const items = await tx
      .select()
      .from(saleItems)
      .where(eq(saleItems.saleId, sale.id));

    for (const item of items) {
      if (item.repairTicketId) {
        await tx
          .update(repairTickets)
          .set({
            status: "READY",
            completedAt: null,
          })
          .where(eq(repairTickets.id, item.repairTicketId));

        await tx.insert(repairStatusLogs).values({
          repairTicketId: item.repairTicketId,
          fromStatus: "COMPLETED",
          toStatus: "READY",
          note: `Reopened due to voided receipt ${sale.receiptNo}`,
          changedById: params.staffId,
        });

        const ticketItems = await tx
          .select({ serializedUnitId: repairTicketItems.serializedUnitId })
          .from(repairTicketItems)
          .where(eq(repairTicketItems.repairTicketId, item.repairTicketId));

        const reservedUnitIds = ticketItems
          .map((t) => t.serializedUnitId)
          .filter((id): id is string => Boolean(id));

        if (reservedUnitIds.length > 0) {
          await tx
            .update(serializedUnits)
            .set({ status: "RESERVED", soldAt: null })
            .where(inArray(serializedUnits.id, reservedUnitIds));
        }
        continue;
      }

      if (item.serializedUnitId) {
        await tx
          .update(serializedUnits)
          .set({ status: "IN_STOCK", soldAt: null })
          .where(eq(serializedUnits.id, item.serializedUnitId));
      }

      if (item.catalogItemId) {
        const [catalogItem] = await tx
          .select({ trackStock: catalogItems.trackStock })
          .from(catalogItems)
          .where(eq(catalogItems.id, item.catalogItemId))
          .limit(1);

        if (catalogItem?.trackStock) {
          await applyStockMovement(
            {
              catalogItemId: item.catalogItemId,
              outletId: sale.outletId,
              type: "ADJUSTMENT",
              quantityDelta: item.quantity,
              staffId: params.staffId,
              referenceId: sale.id,
              note: `Voided receipt ${sale.receiptNo}`,
            },
            tx,
          );
        }
      }
    }

    const [voided] = await tx
      .update(sales)
      .set({
        status: "VOIDED",
        voidApprovedById: params.voidApprovedById,
      })
      .where(eq(sales.id, sale.id))
      .returning();

    return voided;
  });
}

export async function listSales(
  options?: {
    outletId?: string;
    status?: SaleStatus;
    limit?: number;
  },
  executor: DbExecutor = db,
): Promise<SaleSummaryDTO[]> {
  const filters = [];
  if (options?.outletId) {
    filters.push(eq(sales.outletId, options.outletId));
  }
  if (options?.status) {
    filters.push(eq(sales.status, options.status));
  }

  const rows = await executor
    .select({
      sale: sales,
      outletName: outlets.name,
      staffName: users.name,
      customerName: customers.name,
    })
    .from(sales)
    .innerJoin(outlets, eq(sales.outletId, outlets.id))
    .innerJoin(users, eq(sales.staffId, users.id))
    .leftJoin(customers, eq(sales.customerId, customers.id))
    .where(filters.length > 0 ? and(...filters) : undefined)
    .orderBy(desc(sales.createdAt))
    .limit(options?.limit ?? 100);

  if (rows.length === 0) return [];

  const saleIds = rows.map((r) => r.sale.id);
  const items = await executor
    .select({ saleId: saleItems.saleId })
    .from(saleItems)
    .where(inArray(saleItems.saleId, saleIds));

  const countMap = new Map<string, number>();
  for (const item of items) {
    countMap.set(item.saleId, (countMap.get(item.saleId) ?? 0) + 1);
  }

  return rows.map((r) => ({
    ...r.sale,
    outletName: r.outletName,
    staffName: r.staffName,
    customerName: r.customerName,
    itemCount: countMap.get(r.sale.id) ?? 0,
  }));
}

export async function getSaleReceipt(
  saleId: string,
  outletId: string,
  executor: DbExecutor = db,
): Promise<SaleReceiptDTO | null> {
  const [header] = await executor
    .select({
      sale: sales,
      outlet: outlets,
      staffName: users.name,
      customerName: customers.name,
      customerPhone: customers.phone,
    })
    .from(sales)
    .innerJoin(outlets, eq(sales.outletId, outlets.id))
    .innerJoin(users, eq(sales.staffId, users.id))
    .leftJoin(customers, eq(sales.customerId, customers.id))
    .where(and(eq(sales.id, saleId), eq(sales.outletId, outletId)))
    .limit(1);

  if (!header) return null;

  const [[shop], items] = await Promise.all([
    executor.select().from(shopSettings).limit(1),
    executor
      .select()
      .from(saleItems)
      .where(eq(saleItems.saleId, saleId))
      .orderBy(asc(saleItems.id)),
  ]);

  return {
    sale: header.sale,
    shop: {
      shopName: shop?.shopName ?? "Baiki POS",
      registrationNo: shop?.registrationNo ?? null,
      phone: shop?.phone ?? null,
      receiptHeader: shop?.receiptHeader ?? null,
      receiptFooter: shop?.receiptFooter ?? null,
    },
    outlet: {
      id: header.outlet.id,
      name: header.outlet.name,
      address: header.outlet.address,
      phone: header.outlet.phone,
      receiptHeader: header.outlet.receiptHeader,
      receiptFooter: header.outlet.receiptFooter,
    },
    staffName: header.staffName,
    customer:
      header.customerName && header.customerPhone
        ? { name: header.customerName, phone: header.customerPhone }
        : null,
    items,
  };
}
