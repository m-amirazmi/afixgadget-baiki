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
import { outlets } from "./shop";
import { models } from "./taxonomy";

export const repairStatusEnum = pgEnum("repair_status", [
  "INTAKE",
  "DIAGNOSING",
  "WAITING_PARTS",
  "IN_PROGRESS",
  "READY",
  "COMPLETED",
  "CANCELLED",
]);

export const attachmentStageEnum = pgEnum("attachment_stage", [
  "INTAKE",
  "DIAGNOSTIC",
  "AFTER_REPAIR",
]);

export const customers = pgTable("customers", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: text("name").notNull(),
  phone: text("phone").notNull().unique(),
  notes: text("notes"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
});

export const repairTickets = pgTable(
  "repair_tickets",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ticketNo: text("ticket_no").notNull().unique(),
    trackingToken: text("tracking_token").notNull().unique(),
    outletId: uuid("outlet_id")
      .notNull()
      .references(() => outlets.id, { onDelete: "restrict" }),
    customerId: uuid("customer_id")
      .notNull()
      .references(() => customers.id, { onDelete: "restrict" }),
    modelId: uuid("model_id")
      .notNull()
      .references(() => models.id, { onDelete: "restrict" }),
    deviceImeiOrSerial: text("device_imei_or_serial"),
    devicePasscode: text("device_passcode"),
    reportedIssue: text("reported_issue").notNull(),
    technicianNotes: text("technician_notes"),
    estimatedPrice: numeric("estimated_price", { precision: 10, scale: 2 })
      .default("0.00")
      .notNull(),
    status: repairStatusEnum("status").default("INTAKE").notNull(),
    assignedTechnicianId: text("assigned_technician_id").references(
      () => users.id,
      { onDelete: "set null" },
    ),
    createdById: text("created_by_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    tncSnapshot: text("tnc_snapshot").notNull(),
    customerSignature: text("customer_signature"),
    signedAt: timestamp("signed_at", { withTimezone: true }),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    index("repair_tickets_outlet_status_idx").on(table.outletId, table.status),
    index("repair_tickets_customer_id_idx").on(table.customerId),
    index("repair_tickets_technician_idx").on(table.assignedTechnicianId),
  ],
);

export const repairTicketItems = pgTable(
  "repair_ticket_items",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    repairTicketId: uuid("repair_ticket_id")
      .notNull()
      .references(() => repairTickets.id, { onDelete: "cascade" }),
    catalogItemId: uuid("catalog_item_id")
      .notNull()
      .references(() => catalogItems.id, { onDelete: "restrict" }),
    serializedUnitId: uuid("serialized_unit_id").references(
      () => serializedUnits.id,
      { onDelete: "set null" },
    ),
    description: text("description").notNull(),
    quantity: integer("quantity").default(1).notNull(),
    unitPrice: numeric("unit_price", { precision: 10, scale: 2 }).notNull(),
    addedById: text("added_by_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("repair_ticket_items_ticket_id_idx").on(table.repairTicketId),
  ],
);

export const repairAttachments = pgTable(
  "repair_attachments",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    repairTicketId: uuid("repair_ticket_id")
      .notNull()
      .references(() => repairTickets.id, { onDelete: "cascade" }),
    stage: attachmentStageEnum("stage").default("INTAKE").notNull(),
    objectKey: text("object_key").notNull(),
    caption: text("caption"),
    uploadedById: text("uploaded_by_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("repair_attachments_ticket_id_idx").on(table.repairTicketId),
  ],
);

export const repairStatusLogs = pgTable(
  "repair_status_logs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    repairTicketId: uuid("repair_ticket_id")
      .notNull()
      .references(() => repairTickets.id, { onDelete: "cascade" }),
    fromStatus: repairStatusEnum("from_status"),
    toStatus: repairStatusEnum("to_status").notNull(),
    note: text("note"),
    changedById: text("changed_by_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("repair_status_logs_ticket_id_idx").on(table.repairTicketId),
  ],
);

export type Customer = typeof customers.$inferSelect;
export type NewCustomer = typeof customers.$inferInsert;

export type RepairTicket = typeof repairTickets.$inferSelect;
export type NewRepairTicket = typeof repairTickets.$inferInsert;

export type RepairTicketItem = typeof repairTicketItems.$inferSelect;
export type NewRepairTicketItem = typeof repairTicketItems.$inferInsert;

export type RepairAttachment = typeof repairAttachments.$inferSelect;
export type NewRepairAttachment = typeof repairAttachments.$inferInsert;

export type RepairStatusLog = typeof repairStatusLogs.$inferSelect;
export type NewRepairStatusLog = typeof repairStatusLogs.$inferInsert;
