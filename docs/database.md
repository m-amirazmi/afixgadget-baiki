# Baiki POS (`afixgadget-baiki`) — Database Schema & Architecture Reference

- **Framework:** Next.js App Router (Single-stack RMS & POS)
- **Database:** PostgreSQL 16 (`postgres:16-alpine`)
- **ORM:** Drizzle ORM (`db/schema/*.ts`)
- **Authentication:** Better Auth (`drizzleAdapter` configured with `usePlural: true`) + 4-digit staff PIN counter switching
- **Object Storage:** RustFS (`rustfs/rustfs:latest`) — always store relative object keys (e.g., `taxonomy/models/iphone-14.webp`), never full URLs
- **Conventions:**
  - Use explicit PostgreSQL `status` enums (`ACTIVE` / `INACTIVE`) instead of `isActive` booleans.
  - Use `numeric(10, 2)` for all monetary fields.
  - Keep Drizzle `relations()` isolated in `db/schema/relations.ts` to prevent circular imports between domain files.

---

## 1. Entity-Relationship Diagram

```mermaid
erDiagram
    outlets ||--o{ users : "assigns"
    outlets ||--o{ outlet_stock : "holds"
    outlets ||--o{ serialized_units : "stocks"
    outlets ||--o{ stock_movements : "logs"
    outlets ||--o{ repair_tickets : "services"
    outlets ||--o{ sales : "processes"

    users ||--o{ sessions : "has"
    users ||--o{ accounts : "has"
    users ||--o{ repair_tickets : "assigned / created"
    users ||--o{ stock_movements : "records"
    users ||--o{ sales : "cashier / approves"

    categories ||--o{ category_scopes : "scoped to"
    categories ||--o{ brands : "groups"
    brands ||--o{ models : "has"

    categories ||--o{ catalog_items : "categorizes"
    brands ||--o{ catalog_items : "brands"
    models ||--o{ catalog_items : "fits"
    models ||--o{ repair_tickets : "identifies device"

    catalog_items ||--o{ outlet_stock : "tracked in"
    catalog_items ||--o{ serialized_units : "serialized as"
    catalog_items ||--o{ stock_movements : "audited in"
    catalog_items ||--o{ repair_ticket_items : "used in"
    catalog_items ||--o{ sale_items : "sold in"

    customers ||--o{ repair_tickets : "submits"
    customers ||--o{ sales : "buys"

    repair_tickets ||--o{ repair_ticket_items : "bills"
    repair_tickets ||--o{ repair_attachments : "attaches"
    repair_tickets ||--o{ repair_status_logs : "tracks"
    repair_tickets ||--o{ sale_items : "settled via"

    sales ||--o{ sale_items : "contains"
    serialized_units ||--o{ sale_items : "sold via"
    serialized_units ||--o{ repair_ticket_items : "used via"
```

---

## 2. Domain File & Table Breakdown

| Schema File                  | Tables                                                                                           | Responsibility                                                                                                  |
| :--------------------------- | :----------------------------------------------------------------------------------------------- | :-------------------------------------------------------------------------------------------------------------- |
| `db/schema/shop.ts`      | `shop_settings`, `outlets`                                                                       | Store profile, global receipt header/footer, master T&C template, and branch locations (`isHq`)                 |
| `db/schema/auth.ts`      | `users`, `sessions`, `accounts`, `verifications`                                                 | Better Auth tables, staff roles (`owner`, `outlet_manager`, `technician`, `frontdesk`), and 4-digit `pinHash`   |
| `db/schema/taxonomy.ts`  | `categories`, `category_scopes`, `brands`, `models`                                              | Pure visual device reference (`REPAIR` / `POS` / both) and RustFS media keys with zero price or stock data      |
| `db/schema/catalog.ts`   | `catalog_items`, `outlet_stock`, `serialized_units`, `stock_movements`                           | Unified `RETAIL`, `PART`, and `SERVICE` items, per-outlet live stock, IMEI tracking, and immutable stock ledger |
| `db/schema/repair.ts`    | `customers`, `repair_tickets`, `repair_ticket_items`, `repair_attachments`, `repair_status_logs` | Repair intake jobs, `/r/[trackingToken]` tracker, snapshotted parts/labor, RustFS photos, and status history    |
| `db/schema/sales.ts`     | `sales`, `sale_items`                                                                            | Unified POS checkout for walk-in retail items, IMEI units, and repair ticket settlements                        |
| `db/schema/relations.ts` | _(Drizzle Query Relations)_                                                                      | Type-safe `one` and `many` definitions for `db.query.*.findMany({ with: { ... } })`                             |
| `db/schema/index.ts`     | _(Barrel Export)_                                                                                | Re-exports all schema modules and relations for `drizzle()` and `drizzle-kit`                                   |

---

## 3. Core Architectural & Transactional Rules

### A. Taxonomy vs. Catalog Separation

- **Device Taxonomy (`taxonomy.ts`):** Used by Repair Intake (`categories` -> `brands` -> `models`) as a visual picker without touching inventory. `repair_tickets.modelId` identifies the customer's device and filters compatible spare parts.
- **Sellable Catalog (`catalog.ts`):** Used by POS Checkout and Technician Parts lookup. `catalog_items.modelId` (nullable) links model-specific phones or accessories to `models.id`, while universal items (e.g., USB-C cables) link only to `categoryId` or `brandId`.

### B. Counter Session & Outlet Resolution (No `paired_devices` Table)

- An `owner` or `outlet_manager` signs into the counter browser via Better Auth (`sessions`).
- Staff with an assigned `users.outletId` resolve their branch automatically into an HTTP-only `active_outlet_id` cookie; an `owner` selects the active branch upon login.
- Switching counter staff updates a lightweight `active_staff_id` cookie by verifying the 4-digit `users.pinHash` without logging out the terminal session.

### C. Stock Deduction & Immutability Invariants (`db.transaction`)

1. **`RETAIL` (`trackStock: true`):** Decrements `outlet_stock.quantity` and inserts a negative `SALE` row in `stock_movements` upon POS payment.
2. **`PART` (`trackStock: true`):** Decrements `outlet_stock.quantity` and inserts a negative `REPAIR_PART` row in `stock_movements` when added to `repair_ticket_items` (or `SALE` if sold over the counter).
3. **`SERVICE` (`trackStock: false`):** Bypasses `outlet_stock` and `stock_movements` (diagnostics, labor fees).
4. **Serialized Units (`trackSerial: true`):** Marks the selected `serialized_units.status` as `SOLD` (with `soldAt`) atomically alongside `outlet_stock` decrement.
5. **Price & T&C Snapshots:** Always copy `catalog_items.sellPrice` into `repair_ticket_items.unitPrice` / `sale_items.unitPrice`, and copy `shop_settings.tncContent` into `repair_tickets.tncSnapshot` at creation time.

---

## 4. Schema Source Files

### `db/schema/shop.ts`

```ts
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
```

### `db/schema/auth.ts`

```ts
import {
  boolean,
  index,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import { outlets } from "./shop";

export const userRoleEnum = pgEnum("user_role", [
  "owner",
  "outlet_manager",
  "technician",
  "frontdesk",
]);

export const userStatusEnum = pgEnum("user_status", ["ACTIVE", "INACTIVE"]);

export const users = pgTable(
  "users",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    email: text("email").notNull().unique(),
    emailVerified: boolean("email_verified").default(false).notNull(),
    image: text("image"),
    role: userRoleEnum("role").default("frontdesk").notNull(),
    pinHash: text("pin_hash").unique(),
    outletId: uuid("outlet_id").references(() => outlets.id, {
      onDelete: "set null",
    }),
    status: userStatusEnum("status").default("ACTIVE").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [index("users_outlet_id_idx").on(table.outletId)],
);

export const sessions = pgTable(
  "sessions",
  {
    id: text("id").primaryKey(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    token: text("token").notNull().unique(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
  },
  (table) => [index("sessions_user_id_idx").on(table.userId)],
);

export const accounts = pgTable(
  "accounts",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: timestamp("access_token_expires_at", {
      withTimezone: true,
    }),
    refreshTokenExpiresAt: timestamp("refresh_token_expires_at", {
      withTimezone: true,
    }),
    scope: text("scope"),
    password: text("password"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [index("accounts_user_id_idx").on(table.userId)],
);

export const verifications = pgTable(
  "verifications",
  {
    id: text("id").primaryKey(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [index("verifications_identifier_idx").on(table.identifier)],
);

export type User = typeof users.$inferSelect;
export type NewUser = typeof users.$inferInsert;

export type Session = typeof sessions.$inferSelect;
export type NewSession = typeof sessions.$inferInsert;

export type Account = typeof accounts.$inferSelect;
export type NewAccount = typeof accounts.$inferInsert;

export type Verification = typeof verifications.$inferSelect;
export type NewVerification = typeof verifications.$inferInsert;
```

### `db/schema/taxonomy.ts`

```ts
import {
  index,
  integer,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

export const taxonomyStatusEnum = pgEnum("taxonomy_status", [
  "ACTIVE",
  "INACTIVE",
]);

export const categoryScopeEnum = pgEnum("category_scope", ["REPAIR", "POS"]);

export const categories = pgTable("categories", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: text("name").notNull(),
  slug: text("slug").notNull().unique(),
  icon: text("icon").notNull(),
  sortOrder: integer("sort_order").default(0).notNull(),
  status: taxonomyStatusEnum("status").default("ACTIVE").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
});

export const categoryScopes = pgTable(
  "category_scopes",
  {
    categoryId: uuid("category_id")
      .notNull()
      .references(() => categories.id, { onDelete: "cascade" }),
    scope: categoryScopeEnum("scope").notNull(),
  },
  (table) => [primaryKey({ columns: [table.categoryId, table.scope] })],
);

export const brands = pgTable(
  "brands",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    categoryId: uuid("category_id")
      .notNull()
      .references(() => categories.id, { onDelete: "restrict" }),
    name: text("name").notNull(),
    slug: text("slug").notNull(),
    logoKey: text("logo_key"),
    status: taxonomyStatusEnum("status").default("ACTIVE").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    uniqueIndex("brands_category_slug_uidx").on(table.categoryId, table.slug),
    index("brands_category_id_idx").on(table.categoryId),
  ],
);

export const models = pgTable(
  "models",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    brandId: uuid("brand_id")
      .notNull()
      .references(() => brands.id, { onDelete: "restrict" }),
    name: text("name").notNull(),
    slug: text("slug").notNull(),
    imageKey: text("image_key"),
    status: taxonomyStatusEnum("status").default("ACTIVE").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    uniqueIndex("models_brand_slug_uidx").on(table.brandId, table.slug),
    index("models_brand_id_idx").on(table.brandId),
  ],
);

export type Category = typeof categories.$inferSelect;
export type NewCategory = typeof categories.$inferInsert;

export type CategoryScope = typeof categoryScopes.$inferSelect;
export type NewCategoryScope = typeof categoryScopes.$inferInsert;

export type Brand = typeof brands.$inferSelect;
export type NewBrand = typeof brands.$inferInsert;

export type Model = typeof models.$inferSelect;
export type NewModel = typeof models.$inferInsert;
```

### `db/schema/catalog.ts`

```ts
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
```

### `db/schema/repair.ts`

```ts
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
```

### `db/schema/sales.ts`

```ts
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
```

### `db/schema/relations.ts`

```ts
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
  repairAttachments,
  repairStatusLogs,
  repairTicketItems,
  repairTickets,
} from "./repair";
import { saleItems, sales } from "./sales";
import { outlets } from "./shop";
import { brands, categories, categoryScopes, models } from "./taxonomy";

// --- Shop & Outlets ---
export const outletsRelations = relations(outlets, ({ many }) => ({
  users: many(users),
  outletStock: many(outletStock),
  serializedUnits: many(serializedUnits),
  stockMovements: many(stockMovements),
  repairTickets: many(repairTickets),
  sales: many(sales),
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
    attachments: many(repairAttachments),
    statusLogs: many(repairStatusLogs),
    saleItems: many(saleItems),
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
```

### `db/schema/index.ts`

```ts
export * from "./shop";
export * from "./auth";
export * from "./taxonomy";
export * from "./catalog";
export * from "./repair";
export * from "./sales";
export * from "./relations";
```
