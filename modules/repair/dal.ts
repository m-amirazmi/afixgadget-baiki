import "server-only";

import { randomBytes } from "node:crypto";
import { and, asc, desc, eq, ilike, inArray, like, or } from "drizzle-orm";
import { db } from "@/db";
import {
  brands,
  catalogItems,
  categories,
  categoryScopes,
  customers,
  models,
  outlets,
  repairAttachments,
  repairIssueOptions,
  repairStatusLogs,
  repairTicketItems,
  repairTicketIssues,
  repairTickets,
  serializedUnits,
  shopSettings,
  users,
  type Customer,
  type RepairAttachment,
  type RepairIssueOption,
  type RepairStatusLog,
  type RepairTicket,
  type RepairTicketItem,
} from "@/db/schema";
import { applyStockMovement } from "@/modules/inventory/dal";
import type {
  AddRepairAttachmentInput,
  AddRepairTicketItemInput,
  CreateRepairTicketInput,
  PublicRepairTrackerDTO,
  RepairStatus,
  UpdateRepairStatusInput,
  SaveRepairIssueOptionInput,
  UpdateRepairIssueOptionStatusInput,
  UpsertCustomerInput,
} from "./schema";

export type DbExecutor =
  typeof db | Parameters<Parameters<typeof db.transaction>[0]>[0];

export type RepairTicketSummaryDTO = RepairTicket & {
  customerName: string;
  customerPhone: string;
  brandName: string;
  modelName: string;
  outletName: string;
  assignedTechnicianName: string | null;
  billedTotal: string;
};

export type RepairTicketDetailDTO = RepairTicketSummaryDTO & {
  categoryName: string;
  createdByName: string;
  selectedIssues: { id: string; label: string }[];
  items: (RepairTicketItem & {
    itemType: "RETAIL" | "PART" | "SERVICE";
    addedByName: string;
  })[];
  attachments: RepairAttachment[];
  statusLogs: (RepairStatusLog & {
    changedByName: string;
  })[];
};

export type RepairIssueOptionSettingsDTO = RepairIssueOption & {
  categoryName: string;
};

function toCents(amount: string | number): number {
  const num = typeof amount === "number" ? amount : Number(amount);
  return Math.round(num * 100);
}

function fromCents(cents: number): string {
  return (cents / 100).toFixed(2);
}

function getMytYearMonthPrefix(): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kuala_Lumpur",
    year: "2-digit",
    month: "2-digit",
  }).formatToParts(new Date());

  const yy = parts.find((p) => p.type === "year")?.value ?? "26";
  const mm = parts.find((p) => p.type === "month")?.value ?? "01";
  return `R-${yy}${mm}-`;
}

async function generateNextTicketNo(executor: DbExecutor): Promise<string> {
  const prefix = getMytYearMonthPrefix();
  const [latest] = await executor
    .select({ ticketNo: repairTickets.ticketNo })
    .from(repairTickets)
    .where(like(repairTickets.ticketNo, `${prefix}%`))
    .orderBy(desc(repairTickets.ticketNo))
    .limit(1);

  const lastSeq = latest
    ? Number.parseInt(latest.ticketNo.slice(prefix.length), 10) || 0
    : 0;
  const nextSeq = String(lastSeq + 1).padStart(4, "0");
  return `${prefix}${nextSeq}`;
}

export async function findCustomerByPhone(
  phone: string,
  executor: DbExecutor = db,
): Promise<Customer | null> {
  const normalized = phone.replace(/[\s-]/g, "");
  if (!normalized) return null;

  const [customer] = await executor
    .select()
    .from(customers)
    .where(eq(customers.phone, normalized))
    .limit(1);

  return customer ?? null;
}

export async function findCustomerIntakeDetailsByPhone(
  phone: string,
  executor: DbExecutor = db,
): Promise<{
  customer: Customer;
  recentDevice: { categoryId: string; brandId: string; modelId: string } | null;
} | null> {
  const customer = await findCustomerByPhone(phone, executor);
  if (!customer) return null;

  const [recentDevice] = await executor
    .select({
      categoryId: categories.id,
      brandId: brands.id,
      modelId: models.id,
    })
    .from(repairTickets)
    .innerJoin(models, eq(repairTickets.modelId, models.id))
    .innerJoin(brands, eq(models.brandId, brands.id))
    .innerJoin(categories, eq(brands.categoryId, categories.id))
    .where(eq(repairTickets.customerId, customer.id))
    .orderBy(desc(repairTickets.createdAt))
    .limit(1);

  return { customer, recentDevice: recentDevice ?? null };
}

export async function listRepairIssueOptions(
  options?: { categoryId?: string; includeInactive?: boolean },
  executor: DbExecutor = db,
): Promise<RepairIssueOptionSettingsDTO[]> {
  const filters = [
    eq(categoryScopes.scope, "REPAIR"),
    eq(categories.status, "ACTIVE"),
  ];
  if (!options?.includeInactive) {
    filters.push(eq(repairIssueOptions.status, "ACTIVE"));
  }
  if (options?.categoryId) {
    filters.push(eq(repairIssueOptions.categoryId, options.categoryId));
  }

  const rows = await executor
    .select({
      issue: repairIssueOptions,
      categoryName: categories.name,
    })
    .from(repairIssueOptions)
    .innerJoin(categories, eq(repairIssueOptions.categoryId, categories.id))
    .innerJoin(
      categoryScopes,
      eq(repairIssueOptions.categoryId, categoryScopes.categoryId),
    )
    .where(and(...filters))
    .orderBy(
      asc(categories.sortOrder),
      asc(repairIssueOptions.sortOrder),
      asc(repairIssueOptions.label),
    );

  return rows.map(({ issue, categoryName }) => ({
    ...issue,
    categoryName,
  }));
}

export async function saveRepairIssueOption(
  input: SaveRepairIssueOptionInput,
): Promise<RepairIssueOption> {
  return db.transaction(async (tx) => {
    const [category] = await tx
      .select({ id: categories.id })
      .from(categories)
      .innerJoin(
        categoryScopes,
        eq(categories.id, categoryScopes.categoryId),
      )
      .where(
        and(
          eq(categories.id, input.categoryId),
          eq(categories.status, "ACTIVE"),
          eq(categoryScopes.scope, "REPAIR"),
        ),
      )
      .limit(1);

    if (!category) {
      throw new Error("Select an active repair device category.");
    }

    if (input.id) {
      const [updated] = await tx
        .update(repairIssueOptions)
        .set({
          categoryId: input.categoryId,
          label: input.label,
          sortOrder: input.sortOrder,
          status: input.status,
        })
        .where(eq(repairIssueOptions.id, input.id))
        .returning();

      if (!updated) throw new Error("Repair issue option not found.");
      return updated;
    }

    const [created] = await tx
      .insert(repairIssueOptions)
      .values({
        categoryId: input.categoryId,
        label: input.label,
        sortOrder: input.sortOrder,
        status: input.status,
      })
      .returning();

    return created;
  });
}

export async function updateRepairIssueOptionStatus(
  input: UpdateRepairIssueOptionStatusInput,
): Promise<RepairIssueOption> {
  const [updated] = await db
    .update(repairIssueOptions)
    .set({ status: input.status })
    .where(eq(repairIssueOptions.id, input.id))
    .returning();

  if (!updated) throw new Error("Repair issue option not found.");
  return updated;
}

export async function upsertCustomerByPhone(
  input: UpsertCustomerInput,
  executor: DbExecutor = db,
): Promise<Customer> {
  const existing = await findCustomerByPhone(input.phone, executor);
  if (existing) {
    const [updated] = await executor
      .update(customers)
      .set({
        name: input.name,
        notes: input.notes ?? existing.notes,
      })
      .where(eq(customers.id, existing.id))
      .returning();
    return updated;
  }

  const [created] = await executor
    .insert(customers)
    .values({
      name: input.name,
      phone: input.phone,
      notes: input.notes ?? null,
    })
    .returning();

  return created;
}

export async function createRepairTicket(
  input: CreateRepairTicketInput,
  outletId: string,
  staffId: string,
): Promise<RepairTicket> {
  return db.transaction(async (tx) => {
    const [settings] = await tx.select().from(shopSettings).limit(1);
    if (!settings) {
      throw new Error("Shop settings must be configured before intake");
    }

    const [device] = await tx
      .select({ categoryId: brands.categoryId })
      .from(models)
      .innerJoin(brands, eq(models.brandId, brands.id))
      .where(eq(models.id, input.modelId))
      .limit(1);

    if (!device) {
      throw new Error("Selected device model is not available.");
    }

    const issueOptions = await tx
      .select({
        id: repairIssueOptions.id,
        label: repairIssueOptions.label,
      })
      .from(repairIssueOptions)
      .where(
        and(
          inArray(repairIssueOptions.id, input.selectedIssueOptionIds),
          eq(repairIssueOptions.categoryId, device.categoryId),
          eq(repairIssueOptions.status, "ACTIVE"),
        ),
      );

    if (issueOptions.length !== input.selectedIssueOptionIds.length) {
      throw new Error("Selected issue choices are invalid for this device.");
    }

    const issueOptionsById = new Map(
      issueOptions.map((option) => [option.id, option]),
    );
    const selectedIssues = input.selectedIssueOptionIds.map((id) => {
      const option = issueOptionsById.get(id);
      if (!option) throw new Error("Selected issue choice is unavailable.");
      return option;
    });

    const customer = await upsertCustomerByPhone(
      {
        name: input.customerName,
        phone: input.customerPhone,
        notes: input.customerNotes ?? null,
      },
      tx,
    );

    const ticketNo = await generateNextTicketNo(tx);
    const trackingToken = randomBytes(16).toString("base64url");

    const [ticket] = await tx
      .insert(repairTickets)
      .values({
        ticketNo,
        trackingToken,
        outletId,
        customerId: customer.id,
        modelId: input.modelId,
        deviceImeiOrSerial: input.deviceImeiOrSerial ?? null,
        devicePasscode: input.devicePasscode ?? null,
        reportedIssue: input.reportedIssue,
        estimatedPrice: input.estimatedPrice,
        status: "INTAKE",
        assignedTechnicianId: input.assignedTechnicianId ?? null,
        createdById: staffId,
        tncSnapshot: settings.tncContent,
        customerSignature: input.customerSignature ?? null,
        signedAt: input.customerSignature ? new Date() : null,
      })
      .returning();

    await tx.insert(repairStatusLogs).values({
      repairTicketId: ticket.id,
      fromStatus: null,
      toStatus: "INTAKE",
      note: input.assignedTechnicianId
        ? "Ticket created and assigned at intake"
        : "Ticket created in intake queue",
      changedById: staffId,
    });

    await tx.insert(repairTicketIssues).values(
      selectedIssues.map((issue) => ({
        repairTicketId: ticket.id,
        issueOptionId: issue.id,
        labelSnapshot: issue.label,
      })),
    );

    if (input.intakeAttachmentKeys.length > 0) {
      await tx.insert(repairAttachments).values(
        input.intakeAttachmentKeys.map((objectKey) => ({
          repairTicketId: ticket.id,
          stage: "INTAKE" as const,
          objectKey,
          caption: null,
          uploadedById: staffId,
        })),
      );
    }

    return ticket;
  });
}

export async function assignRepairTechnician(
  ticketId: string,
  technicianId: string,
  actorStaffId: string,
): Promise<void> {
  await db.transaction(async (tx) => {
    const [ticket] = await tx
      .select()
      .from(repairTickets)
      .where(eq(repairTickets.id, ticketId))
      .limit(1);

    if (!ticket) {
      throw new Error("Repair ticket not found");
    }

    if (ticket.status === "COMPLETED" || ticket.status === "CANCELLED") {
      throw new Error("Cannot reassign a closed repair ticket");
    }

    const [tech] = await tx
      .select({ id: users.id, name: users.name })
      .from(users)
      .where(and(eq(users.id, technicianId), eq(users.status, "ACTIVE")))
      .limit(1);

    if (!tech) {
      throw new Error("Selected technician is invalid or inactive");
    }

    await tx
      .update(repairTickets)
      .set({ assignedTechnicianId: tech.id })
      .where(eq(repairTickets.id, ticketId));

    await tx.insert(repairStatusLogs).values({
      repairTicketId: ticketId,
      fromStatus: ticket.status,
      toStatus: ticket.status,
      note: `Assigned to technician: ${tech.name}`,
      changedById: actorStaffId,
    });
  });
}

export async function updateRepairStatus(
  input: UpdateRepairStatusInput,
  staffId: string,
): Promise<RepairTicket> {
  return db.transaction(async (tx) => {
    const [ticket] = await tx
      .select()
      .from(repairTickets)
      .where(eq(repairTickets.id, input.ticketId))
      .for("update");

    if (!ticket) {
      throw new Error("Repair ticket not found");
    }

    if (ticket.status === "COMPLETED" || ticket.status === "CANCELLED") {
      throw new Error(`Ticket is already ${ticket.status}`);
    }

    if (input.toStatus === "CANCELLED") {
      const items = await tx
        .select({
          item: repairTicketItems,
          trackStock: catalogItems.trackStock,
        })
        .from(repairTicketItems)
        .innerJoin(
          catalogItems,
          eq(repairTicketItems.catalogItemId, catalogItems.id),
        )
        .where(eq(repairTicketItems.repairTicketId, ticket.id));

      for (const row of items) {
        if (row.trackStock) {
          await applyStockMovement(
            {
              catalogItemId: row.item.catalogItemId,
              outletId: ticket.outletId,
              type: "ADJUSTMENT",
              quantityDelta: row.item.quantity,
              staffId,
              referenceId: ticket.id,
              note: `Restocked from cancelled ticket ${ticket.ticketNo}`,
            },
            tx,
          );
        }

        if (row.item.serializedUnitId) {
          await tx
            .update(serializedUnits)
            .set({ status: "IN_STOCK" })
            .where(eq(serializedUnits.id, row.item.serializedUnitId));
        }
      }
    }

    const [updated] = await tx
      .update(repairTickets)
      .set({
        status: input.toStatus,
        technicianNotes:
          input.technicianNotes !== undefined
            ? input.technicianNotes
            : ticket.technicianNotes,
        completedAt:
          input.toStatus === "COMPLETED" ? new Date() : ticket.completedAt,
      })
      .where(eq(repairTickets.id, ticket.id))
      .returning();

    await tx.insert(repairStatusLogs).values({
      repairTicketId: ticket.id,
      fromStatus: ticket.status,
      toStatus: input.toStatus,
      note: input.note ?? null,
      changedById: staffId,
    });

    return updated;
  });
}

export async function addRepairTicketItem(
  input: AddRepairTicketItemInput,
  staffId: string,
): Promise<RepairTicketItem> {
  return db.transaction(async (tx) => {
    const [ticket] = await tx
      .select()
      .from(repairTickets)
      .where(eq(repairTickets.id, input.ticketId))
      .for("update");

    if (!ticket) {
      throw new Error("Repair ticket not found");
    }

    if (ticket.status === "COMPLETED" || ticket.status === "CANCELLED") {
      throw new Error("Cannot add parts or labor to a closed repair ticket");
    }

    const [catalogItem] = await tx
      .select()
      .from(catalogItems)
      .where(eq(catalogItems.id, input.catalogItemId))
      .limit(1);

    if (!catalogItem || catalogItem.status !== "ACTIVE") {
      throw new Error("Selected catalog item is unavailable");
    }

    let unitPrice = input.unitPrice ?? catalogItem.sellPrice;

    if (catalogItem.trackSerial) {
      if (!input.serializedUnitId) {
        throw new Error(`Select an IMEI/serial unit for "${catalogItem.name}"`);
      }
      if (input.quantity !== 1) {
        throw new Error("Serialized items must have quantity 1");
      }

      const [unit] = await tx
        .select()
        .from(serializedUnits)
        .where(eq(serializedUnits.id, input.serializedUnitId))
        .for("update");

      if (
        !unit ||
        unit.catalogItemId !== catalogItem.id ||
        unit.outletId !== ticket.outletId ||
        unit.status !== "IN_STOCK"
      ) {
        throw new Error(
          "Selected IMEI/serial unit is not in stock at this branch",
        );
      }

      if (!input.unitPrice && unit.sellPrice) {
        unitPrice = unit.sellPrice;
      }

      await tx
        .update(serializedUnits)
        .set({ status: "RESERVED" })
        .where(eq(serializedUnits.id, unit.id));
    }

    if (catalogItem.trackStock) {
      await applyStockMovement(
        {
          catalogItemId: catalogItem.id,
          outletId: ticket.outletId,
          type: "REPAIR_PART",
          quantityDelta: -input.quantity,
          staffId,
          referenceId: ticket.id,
          note: `Repair ticket ${ticket.ticketNo}`,
        },
        tx,
      );
    }

    const [createdItem] = await tx
      .insert(repairTicketItems)
      .values({
        repairTicketId: ticket.id,
        catalogItemId: catalogItem.id,
        serializedUnitId: input.serializedUnitId ?? null,
        description: input.description ?? catalogItem.name,
        quantity: input.quantity,
        unitPrice,
        addedById: staffId,
      })
      .returning();

    return createdItem;
  });
}

export async function removeRepairTicketItem(
  ticketId: string,
  itemId: string,
  staffId: string,
): Promise<void> {
  await db.transaction(async (tx) => {
    const [ticket] = await tx
      .select()
      .from(repairTickets)
      .where(eq(repairTickets.id, ticketId))
      .for("update");

    if (!ticket) {
      throw new Error("Repair ticket not found");
    }

    if (ticket.status === "COMPLETED" || ticket.status === "CANCELLED") {
      throw new Error("Cannot modify items on a closed repair ticket");
    }

    const [row] = await tx
      .select({
        item: repairTicketItems,
        trackStock: catalogItems.trackStock,
      })
      .from(repairTicketItems)
      .innerJoin(
        catalogItems,
        eq(repairTicketItems.catalogItemId, catalogItems.id),
      )
      .where(
        and(
          eq(repairTicketItems.id, itemId),
          eq(repairTicketItems.repairTicketId, ticketId),
        ),
      );

    if (!row) {
      throw new Error("Repair line item not found");
    }

    await tx.delete(repairTicketItems).where(eq(repairTicketItems.id, itemId));

    if (row.item.serializedUnitId) {
      await tx
        .update(serializedUnits)
        .set({ status: "IN_STOCK" })
        .where(eq(serializedUnits.id, row.item.serializedUnitId));
    }

    if (row.trackStock) {
      await applyStockMovement(
        {
          catalogItemId: row.item.catalogItemId,
          outletId: ticket.outletId,
          type: "ADJUSTMENT",
          quantityDelta: row.item.quantity,
          staffId,
          referenceId: ticket.id,
          note: `Removed from repair ticket ${ticket.ticketNo}`,
        },
        tx,
      );
    }
  });
}

export async function addRepairAttachment(
  input: AddRepairAttachmentInput,
  staffId: string,
  executor: DbExecutor = db,
): Promise<RepairAttachment> {
  const [created] = await executor
    .insert(repairAttachments)
    .values({
      repairTicketId: input.ticketId,
      stage: input.stage,
      objectKey: input.objectKey,
      caption: input.caption ?? null,
      uploadedById: staffId,
    })
    .returning();

  return created;
}

export async function deleteRepairAttachment(
  attachmentId: string,
  executor: DbExecutor = db,
): Promise<string | null> {
  const [deleted] = await executor
    .delete(repairAttachments)
    .where(eq(repairAttachments.id, attachmentId))
    .returning({ objectKey: repairAttachments.objectKey });

  return deleted?.objectKey ?? null;
}

export async function listRepairTickets(
  options?: {
    outletId?: string;
    statuses?: RepairStatus[];
    assignedTechnicianId?: string;
    search?: string;
  },
  executor: DbExecutor = db,
): Promise<RepairTicketSummaryDTO[]> {
  const filters = [];
  if (options?.outletId) {
    filters.push(eq(repairTickets.outletId, options.outletId));
  }
  if (options?.statuses && options.statuses.length > 0) {
    filters.push(inArray(repairTickets.status, options.statuses));
  }
  if (options?.assignedTechnicianId) {
    filters.push(
      eq(repairTickets.assignedTechnicianId, options.assignedTechnicianId),
    );
  }
  if (options?.search && options.search.trim().length > 0) {
    const pattern = `%${options.search.trim()}%`;
    filters.push(
      or(
        ilike(repairTickets.ticketNo, pattern),
        ilike(customers.name, pattern),
        ilike(customers.phone, pattern),
        ilike(models.name, pattern),
      ),
    );
  }

  const rows = await executor
    .select({
      ticket: repairTickets,
      customerName: customers.name,
      customerPhone: customers.phone,
      brandName: brands.name,
      modelName: models.name,
      outletName: outlets.name,
      assignedTechnicianName: users.name,
    })
    .from(repairTickets)
    .innerJoin(customers, eq(repairTickets.customerId, customers.id))
    .innerJoin(models, eq(repairTickets.modelId, models.id))
    .innerJoin(brands, eq(models.brandId, brands.id))
    .innerJoin(outlets, eq(repairTickets.outletId, outlets.id))
    .leftJoin(users, eq(repairTickets.assignedTechnicianId, users.id))
    .where(filters.length > 0 ? and(...filters) : undefined)
    .orderBy(desc(repairTickets.createdAt));

  if (rows.length === 0) return [];

  const ticketIds = rows.map((r) => r.ticket.id);
  const itemRows = await executor
    .select({
      repairTicketId: repairTicketItems.repairTicketId,
      quantity: repairTicketItems.quantity,
      unitPrice: repairTicketItems.unitPrice,
    })
    .from(repairTicketItems)
    .where(inArray(repairTicketItems.repairTicketId, ticketIds));

  const totalsMap = new Map<string, number>();
  for (const item of itemRows) {
    const lineCents = toCents(item.unitPrice) * item.quantity;
    totalsMap.set(
      item.repairTicketId,
      (totalsMap.get(item.repairTicketId) ?? 0) + lineCents,
    );
  }

  return rows.map((row) => {
    const billedCents = totalsMap.get(row.ticket.id) ?? 0;
    return {
      ...row.ticket,
      customerName: row.customerName,
      customerPhone: row.customerPhone,
      brandName: row.brandName,
      modelName: row.modelName,
      outletName: row.outletName,
      assignedTechnicianName: row.assignedTechnicianName,
      billedTotal: fromCents(billedCents),
    };
  });
}

export async function getRepairTicketDetail(
  ticketId: string,
  executor: DbExecutor = db,
): Promise<RepairTicketDetailDTO | null> {
  const [header] = await executor
    .select({
      ticket: repairTickets,
      customerName: customers.name,
      customerPhone: customers.phone,
      categoryName: categories.name,
      brandName: brands.name,
      modelName: models.name,
      outletName: outlets.name,
    })
    .from(repairTickets)
    .innerJoin(customers, eq(repairTickets.customerId, customers.id))
    .innerJoin(models, eq(repairTickets.modelId, models.id))
    .innerJoin(brands, eq(models.brandId, brands.id))
    .innerJoin(categories, eq(brands.categoryId, categories.id))
    .innerJoin(outlets, eq(repairTickets.outletId, outlets.id))
    .where(eq(repairTickets.id, ticketId))
    .limit(1);

  if (!header) return null;

  const staffIds = [
    header.ticket.createdById,
    header.ticket.assignedTechnicianId,
  ].filter((id): id is string => Boolean(id));

  const [staffRows, itemRows, issueRows, attachmentRows, logRows] =
    await Promise.all([
    executor
      .select({ id: users.id, name: users.name })
      .from(users)
      .where(inArray(users.id, staffIds)),
    executor
      .select({
        item: repairTicketItems,
        itemType: catalogItems.type,
        addedByName: users.name,
      })
      .from(repairTicketItems)
      .innerJoin(
        catalogItems,
        eq(repairTicketItems.catalogItemId, catalogItems.id),
      )
      .innerJoin(users, eq(repairTicketItems.addedById, users.id))
      .where(eq(repairTicketItems.repairTicketId, ticketId))
      .orderBy(asc(repairTicketItems.createdAt)),
    executor
      .select()
      .from(repairTicketIssues)
      .where(eq(repairTicketIssues.repairTicketId, ticketId))
      .orderBy(asc(repairTicketIssues.createdAt)),
    executor
      .select()
      .from(repairAttachments)
      .where(eq(repairAttachments.repairTicketId, ticketId))
      .orderBy(asc(repairAttachments.createdAt)),
    executor
      .select({
        log: repairStatusLogs,
        changedByName: users.name,
      })
      .from(repairStatusLogs)
      .innerJoin(users, eq(repairStatusLogs.changedById, users.id))
      .where(eq(repairStatusLogs.repairTicketId, ticketId))
      .orderBy(asc(repairStatusLogs.createdAt)),
    ]);

  const staffNameMap = new Map(staffRows.map((s) => [s.id, s.name]));
  const items = itemRows.map((r) => ({
    ...r.item,
    itemType: r.itemType,
    addedByName: r.addedByName,
  }));

  const billedCents = items.reduce(
    (sum, item) => sum + toCents(item.unitPrice) * item.quantity,
    0,
  );

  return {
    ...header.ticket,
    customerName: header.customerName,
    customerPhone: header.customerPhone,
    categoryName: header.categoryName,
    brandName: header.brandName,
    modelName: header.modelName,
    outletName: header.outletName,
    assignedTechnicianName: header.ticket.assignedTechnicianId
      ? (staffNameMap.get(header.ticket.assignedTechnicianId) ?? null)
      : null,
    createdByName: staffNameMap.get(header.ticket.createdById) ?? "Staff",
    billedTotal: fromCents(billedCents),
    selectedIssues: issueRows.map((issue) => ({
      id: issue.issueOptionId,
      label: issue.labelSnapshot,
    })),
    items,
    attachments: attachmentRows,
    statusLogs: logRows.map((l) => ({
      ...l.log,
      changedByName: l.changedByName,
    })),
  };
}

export async function getRepairTicketByTrackingToken(
  trackingToken: string,
  executor: DbExecutor = db,
): Promise<PublicRepairTrackerDTO | null> {
  const [header] = await executor
    .select({
      ticket: repairTickets,
      customerName: customers.name,
      brandName: brands.name,
      modelName: models.name,
      outletName: outlets.name,
      outletPhone: outlets.phone,
    })
    .from(repairTickets)
    .innerJoin(customers, eq(repairTickets.customerId, customers.id))
    .innerJoin(models, eq(repairTickets.modelId, models.id))
    .innerJoin(brands, eq(models.brandId, brands.id))
    .innerJoin(outlets, eq(repairTickets.outletId, outlets.id))
    .where(eq(repairTickets.trackingToken, trackingToken))
    .limit(1);

  if (!header) return null;

  const [itemRows, issueRows, attachmentRows, logRows] = await Promise.all([
    executor
      .select()
      .from(repairTicketItems)
      .where(eq(repairTicketItems.repairTicketId, header.ticket.id))
      .orderBy(asc(repairTicketItems.createdAt)),
    executor
      .select()
      .from(repairTicketIssues)
      .where(eq(repairTicketIssues.repairTicketId, header.ticket.id))
      .orderBy(asc(repairTicketIssues.createdAt)),
    executor
      .select()
      .from(repairAttachments)
      .where(eq(repairAttachments.repairTicketId, header.ticket.id))
      .orderBy(asc(repairAttachments.createdAt)),
    executor
      .select()
      .from(repairStatusLogs)
      .where(eq(repairStatusLogs.repairTicketId, header.ticket.id))
      .orderBy(asc(repairStatusLogs.createdAt)),
  ]);

  const items = itemRows.map((item) => {
    const lineCents = toCents(item.unitPrice) * item.quantity;
    return {
      id: item.id,
      description: item.description,
      quantity: item.quantity,
      unitPrice: item.unitPrice,
      lineTotal: fromCents(lineCents),
    };
  });

  const billedCents = itemRows.reduce(
    (sum, item) => sum + toCents(item.unitPrice) * item.quantity,
    0,
  );

  return {
    ticketNo: header.ticket.ticketNo,
    trackingToken: header.ticket.trackingToken,
    status: header.ticket.status,
    outletName: header.outletName,
    outletPhone: header.outletPhone,
    customerName: header.customerName,
    brandName: header.brandName,
    modelName: header.modelName,
    deviceImeiOrSerial: header.ticket.deviceImeiOrSerial,
    reportedIssue: header.ticket.reportedIssue,
    selectedIssues: issueRows.map((issue) => issue.labelSnapshot),
    technicianNotes: header.ticket.technicianNotes,
    estimatedPrice: header.ticket.estimatedPrice,
    billedTotal: fromCents(billedCents),
    tncSnapshot: header.ticket.tncSnapshot,
    customerSignature: header.ticket.customerSignature,
    signedAt: header.ticket.signedAt,
    completedAt: header.ticket.completedAt,
    createdAt: header.ticket.createdAt,
    items,
    attachments: attachmentRows.map((a) => ({
      id: a.id,
      stage: a.stage,
      objectKey: a.objectKey,
      caption: a.caption,
      createdAt: a.createdAt,
    })),
    statusLogs: logRows.map((l) => ({
      id: l.id,
      fromStatus: l.fromStatus,
      toStatus: l.toStatus,
      note: l.note,
      createdAt: l.createdAt,
    })),
  };
}
