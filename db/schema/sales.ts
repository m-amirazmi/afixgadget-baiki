import {
  index,
  integer,
  numeric,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import { users } from "./auth";
import { catalogItems, serializedUnits } from "./catalog";
import { customers, repairTickets } from "./repair";
import { outlets } from "./shop";

export const paymentMethodEnum = pgEnum("payment_method", [
  "CASH",
  "DUITNOW_QR",
  "CARD",
  "TRANSFER",
]);

export const saleStatusEnum = pgEnum("sale_status", ["COMPLETED", "VOIDED"]);

export const sales = pgTable(
  "sales",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    receiptNo: text("receipt_no").notNull().unique(),
    outletId: uuid("outlet_id")
      .notNull()
      .references(() => outlets.id, { onDelete: "restrict" }),
    customerId: uuid("customer_id").references(() => customers.id, {
      onDelete: "set null",
    }),
    staffId: text("staff_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    subtotal: numeric("subtotal", { precision: 10, scale: 2 }).notNull(),
    discountAmount: numeric("discount_amount", { precision: 10, scale: 2 })
      .default("0.00")
      .notNull(),
    discountApprovedById: text("discount_approved_by_id").references(
      () => users.id,
      { onDelete: "set null" },
    ),
    total: numeric("total", { precision: 10, scale: 2 }).notNull(),
    paymentMethod: paymentMethodEnum("payment_method").notNull(),
    status: saleStatusEnum("status").default("COMPLETED").notNull(),
    voidApprovedById: text("void_approved_by_id").references(() => users.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("sales_outlet_created_at_idx").on(table.outletId, table.createdAt),
    index("sales_staff_id_idx").on(table.staffId),
  ],
);

export const saleItems = pgTable(
  "sale_items",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    saleId: uuid("sale_id")
      .notNull()
      .references(() => sales.id, { onDelete: "cascade" }),
    catalogItemId: uuid("catalog_item_id").references(() => catalogItems.id, {
      onDelete: "restrict",
    }),
    serializedUnitId: uuid("serialized_unit_id").references(
      () => serializedUnits.id,
      { onDelete: "restrict" },
    ),
    repairTicketId: uuid("repair_ticket_id").references(
      () => repairTickets.id,
      { onDelete: "restrict" },
    ),
    description: text("description").notNull(),
    quantity: integer("quantity").default(1).notNull(),
    unitPrice: numeric("unit_price", { precision: 10, scale: 2 }).notNull(),
    lineTotal: numeric("line_total", { precision: 10, scale: 2 }).notNull(),
  },
  (table) => [
    index("sale_items_sale_id_idx").on(table.saleId),
    index("sale_items_repair_ticket_id_idx").on(table.repairTicketId),
  ],
);

export type Sale = typeof sales.$inferSelect;
export type NewSale = typeof sales.$inferInsert;

export type SaleItem = typeof saleItems.$inferSelect;
export type NewSaleItem = typeof saleItems.$inferInsert;
