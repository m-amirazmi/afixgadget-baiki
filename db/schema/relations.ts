import { relations } from "drizzle-orm";
import { accounts, sessions, users } from "./auth";
import {
  catalogItems,
  outletStock,
  serializedUnits,
  stockMovements,
} from "./catalog";
import {
  customers,
  repairIssueOptions,
  repairAttachments,
  repairStatusLogs,
  repairTicketItems,
  repairTicketIssues,
  repairTickets,
} from "./repair";
import { saleItems, sales } from "./sales";
import { outlets, terminals } from "./shop";
import { brands, categories, categoryScopes, models } from "./taxonomy";

// --- Shop & Outlets ---
export const outletsRelations = relations(outlets, ({ many }) => ({
  users: many(users),
  terminals: many(terminals),
  outletStock: many(outletStock),
  serializedUnits: many(serializedUnits),
  stockMovements: many(stockMovements),
  repairTickets: many(repairTickets),
  sales: many(sales),
}));

export const terminalsRelations = relations(terminals, ({ one }) => ({
  outlet: one(outlets, {
    fields: [terminals.outletId],
    references: [outlets.id],
  }),
  activatedBy: one(users, {
    fields: [terminals.activatedById],
    references: [users.id],
  }),
}));

// --- Auth & Staff ---
export const usersRelations = relations(users, ({ one, many }) => ({
  outlet: one(outlets, {
    fields: [users.outletId],
    references: [outlets.id],
  }),
  sessions: many(sessions),
  accounts: many(accounts),
  assignedRepairTickets: many(repairTickets, {
    relationName: "assignedTechnician",
  }),
  createdRepairTickets: many(repairTickets, {
    relationName: "createdBy",
  }),
  addedRepairTicketItems: many(repairTicketItems),
  uploadedRepairAttachments: many(repairAttachments),
  repairStatusChanges: many(repairStatusLogs),
  stockMovements: many(stockMovements),
  sales: many(sales, {
    relationName: "cashier",
  }),
  approvedDiscounts: many(sales, {
    relationName: "discountApprover",
  }),
  approvedVoids: many(sales, {
    relationName: "voidApprover",
  }),
}));

export const sessionsRelations = relations(sessions, ({ one }) => ({
  user: one(users, {
    fields: [sessions.userId],
    references: [users.id],
  }),
}));

export const accountsRelations = relations(accounts, ({ one }) => ({
  user: one(users, {
    fields: [accounts.userId],
    references: [users.id],
  }),
}));

// --- Taxonomy ---
export const categoriesRelations = relations(categories, ({ many }) => ({
  scopes: many(categoryScopes),
  brands: many(brands),
  catalogItems: many(catalogItems),
  repairIssueOptions: many(repairIssueOptions),
}));

export const categoryScopesRelations = relations(categoryScopes, ({ one }) => ({
  category: one(categories, {
    fields: [categoryScopes.categoryId],
    references: [categories.id],
  }),
}));

export const brandsRelations = relations(brands, ({ one, many }) => ({
  category: one(categories, {
    fields: [brands.categoryId],
    references: [categories.id],
  }),
  models: many(models),
  catalogItems: many(catalogItems),
}));

export const modelsRelations = relations(models, ({ one, many }) => ({
  brand: one(brands, {
    fields: [models.brandId],
    references: [brands.id],
  }),
  catalogItems: many(catalogItems),
  repairTickets: many(repairTickets),
}));

// --- Catalog & Stock ---
export const catalogItemsRelations = relations(
  catalogItems,
  ({ one, many }) => ({
    category: one(categories, {
      fields: [catalogItems.categoryId],
      references: [categories.id],
    }),
    brand: one(brands, {
      fields: [catalogItems.brandId],
      references: [brands.id],
    }),
    model: one(models, {
      fields: [catalogItems.modelId],
      references: [models.id],
    }),
    outletStock: many(outletStock),
    serializedUnits: many(serializedUnits),
    stockMovements: many(stockMovements),
    repairTicketItems: many(repairTicketItems),
    saleItems: many(saleItems),
  }),
);

export const outletStockRelations = relations(outletStock, ({ one }) => ({
  catalogItem: one(catalogItems, {
    fields: [outletStock.catalogItemId],
    references: [catalogItems.id],
  }),
  outlet: one(outlets, {
    fields: [outletStock.outletId],
    references: [outlets.id],
  }),
}));

export const serializedUnitsRelations = relations(
  serializedUnits,
  ({ one, many }) => ({
    catalogItem: one(catalogItems, {
      fields: [serializedUnits.catalogItemId],
      references: [catalogItems.id],
    }),
    outlet: one(outlets, {
      fields: [serializedUnits.outletId],
      references: [outlets.id],
    }),
    repairTicketItems: many(repairTicketItems),
    saleItems: many(saleItems),
  }),
);

export const stockMovementsRelations = relations(stockMovements, ({ one }) => ({
  catalogItem: one(catalogItems, {
    fields: [stockMovements.catalogItemId],
    references: [catalogItems.id],
  }),
  outlet: one(outlets, {
    fields: [stockMovements.outletId],
    references: [outlets.id],
  }),
  staff: one(users, {
    fields: [stockMovements.staffId],
    references: [users.id],
  }),
}));

// --- Repairs ---
export const customersRelations = relations(customers, ({ many }) => ({
  repairTickets: many(repairTickets),
  sales: many(sales),
}));

export const repairTicketsRelations = relations(
  repairTickets,
  ({ one, many }) => ({
    outlet: one(outlets, {
      fields: [repairTickets.outletId],
      references: [outlets.id],
    }),
    customer: one(customers, {
      fields: [repairTickets.customerId],
      references: [customers.id],
    }),
    model: one(models, {
      fields: [repairTickets.modelId],
      references: [models.id],
    }),
    assignedTechnician: one(users, {
      fields: [repairTickets.assignedTechnicianId],
      references: [users.id],
      relationName: "assignedTechnician",
    }),
    createdBy: one(users, {
      fields: [repairTickets.createdById],
      references: [users.id],
      relationName: "createdBy",
    }),
    items: many(repairTicketItems),
    issues: many(repairTicketIssues),
    attachments: many(repairAttachments),
    statusLogs: many(repairStatusLogs),
    saleItems: many(saleItems),
  }),
);

export const repairIssueOptionsRelations = relations(
  repairIssueOptions,
  ({ one, many }) => ({
    category: one(categories, {
      fields: [repairIssueOptions.categoryId],
      references: [categories.id],
    }),
    tickets: many(repairTicketIssues),
  }),
);

export const repairTicketIssuesRelations = relations(
  repairTicketIssues,
  ({ one }) => ({
    repairTicket: one(repairTickets, {
      fields: [repairTicketIssues.repairTicketId],
      references: [repairTickets.id],
    }),
    issueOption: one(repairIssueOptions, {
      fields: [repairTicketIssues.issueOptionId],
      references: [repairIssueOptions.id],
    }),
  }),
);

export const repairTicketItemsRelations = relations(
  repairTicketItems,
  ({ one }) => ({
    repairTicket: one(repairTickets, {
      fields: [repairTicketItems.repairTicketId],
      references: [repairTickets.id],
    }),
    catalogItem: one(catalogItems, {
      fields: [repairTicketItems.catalogItemId],
      references: [catalogItems.id],
    }),
    serializedUnit: one(serializedUnits, {
      fields: [repairTicketItems.serializedUnitId],
      references: [serializedUnits.id],
    }),
    addedBy: one(users, {
      fields: [repairTicketItems.addedById],
      references: [users.id],
    }),
  }),
);

export const repairAttachmentsRelations = relations(
  repairAttachments,
  ({ one }) => ({
    repairTicket: one(repairTickets, {
      fields: [repairAttachments.repairTicketId],
      references: [repairTickets.id],
    }),
    uploadedBy: one(users, {
      fields: [repairAttachments.uploadedById],
      references: [users.id],
    }),
  }),
);

export const repairStatusLogsRelations = relations(
  repairStatusLogs,
  ({ one }) => ({
    repairTicket: one(repairTickets, {
      fields: [repairStatusLogs.repairTicketId],
      references: [repairTickets.id],
    }),
    changedBy: one(users, {
      fields: [repairStatusLogs.changedById],
      references: [users.id],
    }),
  }),
);

// --- POS Sales ---
export const salesRelations = relations(sales, ({ one, many }) => ({
  outlet: one(outlets, {
    fields: [sales.outletId],
    references: [outlets.id],
  }),
  customer: one(customers, {
    fields: [sales.customerId],
    references: [customers.id],
  }),
  staff: one(users, {
    fields: [sales.staffId],
    references: [users.id],
    relationName: "cashier",
  }),
  discountApprovedBy: one(users, {
    fields: [sales.discountApprovedById],
    references: [users.id],
    relationName: "discountApprover",
  }),
  voidApprovedBy: one(users, {
    fields: [sales.voidApprovedById],
    references: [users.id],
    relationName: "voidApprover",
  }),
  items: many(saleItems),
}));

export const saleItemsRelations = relations(saleItems, ({ one }) => ({
  sale: one(sales, {
    fields: [saleItems.saleId],
    references: [sales.id],
  }),
  catalogItem: one(catalogItems, {
    fields: [saleItems.catalogItemId],
    references: [catalogItems.id],
  }),
  serializedUnit: one(serializedUnits, {
    fields: [saleItems.serializedUnitId],
    references: [serializedUnits.id],
  }),
  repairTicket: one(repairTickets, {
    fields: [saleItems.repairTicketId],
    references: [repairTickets.id],
  }),
}));
