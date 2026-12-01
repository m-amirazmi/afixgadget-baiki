import {
  boolean,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";

export const outletStatusEnum = pgEnum("outlet_status", ["ACTIVE", "INACTIVE"]);

export const shopSettings = pgTable("shop_settings", {
  id: uuid("id").defaultRandom().primaryKey(),
  shopName: text("shop_name").notNull(),
  registrationNo: text("registration_no"),
  phone: text("phone"),
  email: text("email"),
  receiptHeader: text("receipt_header"),
  receiptFooter: text("receipt_footer"),
  tncContent: text("tnc_content").notNull().default(""),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
});

export const outlets = pgTable("outlets", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: text("name").notNull(),
  address: text("address"),
  phone: text("phone"),
  receiptHeader: text("receipt_header"),
  receiptFooter: text("receipt_footer"),
  isHq: boolean("is_hq").default(false).notNull(),
  status: outletStatusEnum("status").default("ACTIVE").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
});

export type ShopSettings = typeof shopSettings.$inferSelect;
export type NewShopSettings = typeof shopSettings.$inferInsert;

export type Outlet = typeof outlets.$inferSelect;
export type NewOutlet = typeof outlets.$inferInsert;
