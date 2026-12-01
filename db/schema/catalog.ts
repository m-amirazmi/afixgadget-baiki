import {
  boolean,
  index,
  integer,
  numeric,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { users } from "./auth";
import { outlets } from "./shop";
import { brands, categories, models } from "./taxonomy";

export const catalogItemTypeEnum = pgEnum("catalog_item_type", [
  "RETAIL",
  "PART",
  "SERVICE",
]);

export const catalogItemStatusEnum = pgEnum("catalog_item_status", [
  "ACTIVE",
  "INACTIVE",
]);

export const serializedConditionEnum = pgEnum("serialized_condition", [
  "NEW",
  "USED",
  "REFURBISHED",
]);

export const serializedStatusEnum = pgEnum("serialized_status", [
  "IN_STOCK",
  "SOLD",
  "RESERVED",
]);

export const stockMovementTypeEnum = pgEnum("stock_movement_type", [
  "STOCK_IN",
  "SALE",
  "REPAIR_PART",
  "TRANSFER",
  "ADJUSTMENT",
]);

export const catalogItems = pgTable(
  "catalog_items",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    type: catalogItemTypeEnum("type").notNull(),
    name: text("name").notNull(),
    sku: text("sku").unique(),
    barcode: text("barcode").unique(),
    categoryId: uuid("category_id").references(() => categories.id, {
      onDelete: "set null",
    }),
    brandId: uuid("brand_id").references(() => brands.id, {
      onDelete: "set null",
    }),
    modelId: uuid("model_id").references(() => models.id, {
      onDelete: "set null",
    }),
    costPrice: numeric("cost_price", { precision: 10, scale: 2 })
      .default("0.00")
      .notNull(),
    sellPrice: numeric("sell_price", { precision: 10, scale: 2 })
      .default("0.00")
      .notNull(),
    trackStock: boolean("track_stock").default(true).notNull(),
    trackSerial: boolean("track_serial").default(false).notNull(),
    status: catalogItemStatusEnum("status").default("ACTIVE").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    index("catalog_items_category_id_idx").on(table.categoryId),
    index("catalog_items_brand_id_idx").on(table.brandId),
    index("catalog_items_model_id_idx").on(table.modelId),
    index("catalog_items_type_status_idx").on(table.type, table.status),
  ],
);

export const outletStock = pgTable(
  "outlet_stock",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    catalogItemId: uuid("catalog_item_id")
      .notNull()
      .references(() => catalogItems.id, { onDelete: "cascade" }),
    outletId: uuid("outlet_id")
      .notNull()
      .references(() => outlets.id, { onDelete: "cascade" }),
    quantity: integer("quantity").default(0).notNull(),
    minAlert: integer("min_alert").default(0).notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    uniqueIndex("outlet_stock_item_outlet_uidx").on(
      table.catalogItemId,
      table.outletId,
    ),
    index("outlet_stock_outlet_id_idx").on(table.outletId),
  ],
);

export const serializedUnits = pgTable(
  "serialized_units",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    catalogItemId: uuid("catalog_item_id")
      .notNull()
      .references(() => catalogItems.id, { onDelete: "restrict" }),
    outletId: uuid("outlet_id")
      .notNull()
      .references(() => outlets.id, { onDelete: "restrict" }),
    imeiOrSerial: text("imei_or_serial").notNull().unique(),
    condition: serializedConditionEnum("condition").default("USED").notNull(),
    costPrice: numeric("cost_price", { precision: 10, scale: 2 }),
    sellPrice: numeric("sell_price", { precision: 10, scale: 2 }),
    status: serializedStatusEnum("status").default("IN_STOCK").notNull(),
    soldAt: timestamp("sold_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    index("serialized_units_item_outlet_status_idx").on(
      table.catalogItemId,
      table.outletId,
      table.status,
    ),
  ],
);

export const stockMovements = pgTable(
  "stock_movements",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    catalogItemId: uuid("catalog_item_id")
      .notNull()
      .references(() => catalogItems.id, { onDelete: "restrict" }),
    outletId: uuid("outlet_id")
      .notNull()
      .references(() => outlets.id, { onDelete: "restrict" }),
    type: stockMovementTypeEnum("type").notNull(),
    quantityDelta: integer("quantity_delta").notNull(),
    referenceId: uuid("reference_id"),
    note: text("note"),
    staffId: text("staff_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("stock_movements_item_outlet_idx").on(
      table.catalogItemId,
      table.outletId,
    ),
    index("stock_movements_created_at_idx").on(table.createdAt),
  ],
);

export type CatalogItem = typeof catalogItems.$inferSelect;
export type NewCatalogItem = typeof catalogItems.$inferInsert;

export type OutletStock = typeof outletStock.$inferSelect;
export type NewOutletStock = typeof outletStock.$inferInsert;

export type SerializedUnit = typeof serializedUnits.$inferSelect;
export type NewSerializedUnit = typeof serializedUnits.$inferInsert;

export type StockMovement = typeof stockMovements.$inferSelect;
export type NewStockMovement = typeof stockMovements.$inferInsert;
