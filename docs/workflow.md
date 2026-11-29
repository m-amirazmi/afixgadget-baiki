# Baiki POS (`afixgadget-baiki`) — Workflow Coverage & End-to-End Architecture

## 1. System Overview & Stack

- **Application:** Baiki POS (`afixgadget-baiki` / RMS) — Unified Multi-Branch POS & Repair Management System
- **Framework:** Next.js App Router (full-stack monolith with Server Actions & Data Access Layer)
- **Database & ORM:** PostgreSQL 16 (`postgres:16-alpine`) with Drizzle ORM (`db/schema/*.ts` — 6 domain files, 18 tables)
- **Authentication:** Better Auth (`users`, `sessions`, `accounts`, `verifications`) with role-based access (`owner`, `outlet_manager`, `technician`, `frontdesk`) and 4-digit counter PIN switching (`pinHash`)
- **Object Storage:** RustFS (`rustfs/rustfs:latest`) for brand logos, device model photos, and repair stage attachments (`INTAKE`, `DIAGNOSTIC`, `AFTER_REPAIR`)
- **Core Architectural Principle:** Strict separation between pure device classification (`taxonomy.ts` — zero stock or price) and priced, stock-tracked inventory (`catalog.ts`), connected to unified repair intake (`repair.ts`) and POS checkout (`sales.ts`).

---

## 2. End-to-End Workflow Coverage Matrix

| Workflow                                     | Schema Modules & Tables Used                                                                                                                                                   | How It Is Handled                                                                                                                                                                                                                                                                                                            |
| :------------------------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **1. Counter Login & Shift PIN Switching**   | `auth.ts` (`users`, `sessions`), `shop.ts` (`outlets`)                                                                                                                         | Counter terminal signs in once via Better Auth; branch context resolves to `outlets.id` via `users.outletId` (or owner branch switcher). Floor staff switch shifts in seconds using their 4-digit `pinHash`.                                                                                                                 |
| **2. Repair Intake & Digital T&C**           | `repair.ts` (`customers`, `repair_tickets`, `repair_attachments`), `taxonomy.ts` (`categories`, `category_scopes`, `brands`, `models`), `shop.ts` (`shop_settings`, `outlets`) | Repeat customers are looked up or created by unique `phone`. Device is selected via visual taxonomy cards (`scope = 'REPAIR'`) without affecting stock. Master T&C from `shop_settings.tncContent` is frozen into `tncSnapshot` with customer canvas signature (`customerSignature`, `signedAt`) and RustFS `INTAKE` photos. |
| **3. Technician Assignment & Queue**         | `repair.ts` (`repair_tickets`, `repair_status_logs`), `auth.ts` (`users`)                                                                                                      | Frontdesk can assign `assignedTechnicianId` (`role = 'technician'` in the active outlet) at intake or leave it `null` in the `INTAKE` queue for a technician to claim when starting `DIAGNOSING` or `IN_PROGRESS`.                                                                                                           |
| **4. Diagnostics, Parts & Labor Billing**    | `repair.ts` (`repair_tickets`, `repair_ticket_items`, `repair_attachments`, `repair_status_logs`), `catalog.ts` (`catalog_items`, `outlet_stock`, `stock_movements`)           | Technicians log status updates in `repair_status_logs`, upload `DIAGNOSTIC` / `AFTER_REPAIR` photos, and add `PART` or `SERVICE` lines to `repair_ticket_items`. `PART` rows atomically decrement `outlet_stock` and log `REPAIR_PART` in `stock_movements`; `SERVICE` rows skip stock tracking.                             |
| **5. Public Customer Repair Tracker**        | `repair.ts` (`repair_tickets`, `repair_ticket_items`, `repair_attachments`, `repair_status_logs`), `taxonomy.ts` (`brands`, `models`)                                          | Login-free status page at `/r/[trackingToken]` displays live repair stage timeline, itemized parts/labor breakdown, intake/after-repair photos, and the signed T&C record.                                                                                                                                                   |
| **6. Walk-In Retail & IMEI Device Selling**  | `catalog.ts` (`catalog_items`, `outlet_stock`, `serialized_units`, `stock_movements`), `taxonomy.ts` (`categories`, `category_scopes`)                                         | POS product grid filters categories with `scope = 'POS'`, supports barcode/SKU scan, displays live stock across all branches, and sells either standard `RETAIL` items or specific `IN_STOCK` IMEI/serial units (`serialized_units`).                                                                                        |
| **7. Unified Cashier Checkout & Settlement** | `sales.ts` (`sales`, `sale_items`), `repair.ts` (`repair_tickets`, `repair_status_logs`), `catalog.ts` (`outlet_stock`, `serialized_units`, `stock_movements`)                 | Single receipt (`sales.receiptNo`) combines walk-in retail items, serialized handsets, and `READY` repair tickets in one cart across `CASH`, `DUITNOW_QR`, `CARD`, or `TRANSFER`, atomically deducting stock and marking settled tickets `COMPLETED`.                                                                        |
| **8. Stock Restocking, Transfers & Audit**   | `catalog.ts` (`outlet_stock`, `stock_movements`), `shop.ts` (`outlets`), `auth.ts` (`users`)                                                                                   | Every `STOCK_IN`, `SALE`, `REPAIR_PART`, `TRANSFER`, and `ADJUSTMENT` mutation writes an immutable `stock_movements` audit entry tagged with `outletId`, `staffId`, `quantityDelta`, and `referenceId`.                                                                                                                      |

---

## 3. Detailed Step-by-Step Operational Flows

### 3.1 Counter Authentication & Multi-Branch Context

1. **Terminal Login:** An `owner` or `outlet_manager` authenticates on the counter browser via Better Auth, creating a session in `sessions`.
2. **Outlet Resolution:**
   - Staff assigned to a specific branch (`users.outletId` populated) automatically lock the terminal's active branch cookie (`active_outlet_id`) to their assigned `outlets.id`.
   - `owner` accounts (cross-branch access) select the active branch via a navbar branch switcher, storing the chosen `outlets.id` in `active_outlet_id`.
3. **Fast 4-Digit PIN Switching:** Tapping **"Lock / Switch Staff"** keeps the terminal logged in and prompts for a 4-digit PIN verified against `users.pinHash`, updating `active_staff_id` so every ticket, stock movement, and sale attributes `createdById`, `addedById`, or `staffId` accurately.

### 3.2 Repair Intake & Technician Assignment Lifecycle

1. **Customer & Device Capture:**
   - Search `customers` by `phone` (or create a new customer row).
   - Pick **Category** (`category_scopes.scope = 'REPAIR'`) -> **Brand** -> **Model** from `taxonomy.ts`, plus optional `deviceImeiOrSerial`, `devicePasscode`, `reportedIssue`, and `estimatedPrice`.
2. **Technician Assignment (`assignedTechnicianId`):**
   - **Direct Assignment:** Frontdesk selects an active technician in the current `outletId` during intake.
   - **Queue Claiming:** If left unassigned (`null`), the ticket lands in the branch's `INTAKE` queue where any branch technician can claim it (`assignedTechnicianId = currentStaff.id`) when moving the status to `DIAGNOSING` or `IN_PROGRESS`.
   - **Audit Separation:** `createdById` preserves who accepted the device at the counter, `assignedTechnicianId` tracks repair ownership, and `repair_ticket_items.addedById` records who consumed each part.
3. **T&C Snapshot & Thermal Receipt:**
   - Copy `shop_settings.tncContent` into `repair_tickets.tncSnapshot` and save the customer's signature into `customerSignature` with `signedAt`.
   - Upload optional intake condition photos to RustFS (`repair_attachments` with `stage = 'INTAKE'`).
   - Print an 80mm thermal intake receipt containing `ticketNo` and a QR code pointing to `/r/[trackingToken]`.

### 3.3 Technician Workbench & Parts Consumption

1. **Status Progression (`repair_status_logs`):**
   - Valid statuses: `INTAKE` -> `DIAGNOSING` -> `WAITING_PARTS` -> `IN_PROGRESS` -> `READY` -> `COMPLETED` (or `CANCELLED`).
   - Every transition updates `repair_tickets.status` and inserts a row into `repair_status_logs` (`fromStatus`, `toStatus`, `note`, `changedById`).
2. **Adding Spare Parts & Labor (`repair_ticket_items`):**
   - Technician searches compatible `PART` and `SERVICE` items in `catalog_items` (filtered by `modelId` or universal parts).
   - `unitPrice` is copied from `catalog_items.sellPrice` at insertion time so future catalog price updates never alter existing tickets.
   - **If `type = 'PART'` (`trackStock: true`):** Inside a single `db.transaction()`, decrement `outlet_stock.quantity` for the active `outletId` and insert a negative `REPAIR_PART` row in `stock_movements` (`referenceId = repairTicketId`).
   - **If `type = 'SERVICE'` (`trackStock: false`):** Insert the line item directly without touching `outlet_stock` or `stock_movements`.

### 3.4 Unified POS Checkout & Repair Settlement

1. **Building the Cart (`sale_items`):**
   - **Walk-in Retail (`catalogItemId`):** Scanned by `barcode`/`sku` or picked from `POS`-scoped categories.
   - **Serialized Handset (`serializedUnitId`):** Cashier selects a specific `IN_STOCK` IMEI/serial from `serialized_units` (using unit-level `sellPrice` if set, otherwise `catalog_items.sellPrice`).
   - **Repair Ticket Pickup (`repairTicketId`):** Cashier loads a `READY` repair ticket; line total is computed from `SUM(quantity * unitPrice)` across `repair_ticket_items` (or `estimatedPrice` if no itemized lines were added).
2. **Manager PIN Override (Discounts & Voids):**
   - Custom receipt discounts or post-sale voids require entering an active `owner` or `outlet_manager` PIN, recording the approver's user ID in `sales.discountApprovedById` or `sales.voidApprovedById`.
3. **Atomic Payment Commit (`db.transaction`):**
   - Insert `sales` (`receiptNo`, `subtotal`, `discountAmount`, `total`, `paymentMethod`, `status = 'COMPLETED'`) and `sale_items`.
   - For each `RETAIL` line item: decrement `outlet_stock.quantity` and insert a negative `SALE` row in `stock_movements`.
   - For each `serializedUnitId`: update `serialized_units.status = 'SOLD'` and set `soldAt = now()`.
   - For each `repairTicketId`: update `repair_tickets.status = 'COMPLETED'`, set `completedAt = now()`, and insert a `COMPLETED` entry in `repair_status_logs`.

---

## 4. Role-Based Access Control (RBAC) Matrix

| Capability / Module                      | `owner`   | `outlet_manager`  | `technician`     | `frontdesk`       |
| :--------------------------------------- | :-------- | :---------------- | :--------------- | :---------------- |
| Switch active branch (`outlets`)         | Yes (All) | Assigned Branch   | Assigned Branch  | Assigned Branch   |
| Repair Intake & Customer T&C             | Yes       | Yes               | Yes              | Yes               |
| Assign / Reassign Technicians            | Yes       | Yes               | Self-claim       | At Intake         |
| Update Repair Status & Add Parts         | Yes       | Yes               | Yes              | View Only         |
| POS Checkout & Ticket Settlement         | Yes       | Yes               | No               | Yes               |
| Custom Discount / Void Override PIN      | Yes       | Yes               | No               | Requires Override |
| Live Cross-Branch Stock Lookup           | Yes       | Read-Only Others  | Read-Only Others | Read-Only Others  |
| Stock-In, Transfers & Adjustments        | Yes       | Yes               | No               | No                |
| Catalog Pricing, Staff PINs & T&C Editor | Yes       | Branch Staff Only | No               | No                |

---

## 5. Non-Negotiable Data & Transaction Invariants

1. **Atomic Stock Integrity:** Never mutate `outlet_stock.quantity` without inserting a corresponding `stock_movements` ledger row in the same database transaction.
2. **Historical Price & Legal Immutability:** Always snapshot `unitPrice` onto `repair_ticket_items` and `sale_items`, and always snapshot `tncContent` onto `repair_tickets.tncSnapshot` at signature time.
3. **Relative RustFS Object Keys:** Store relative storage keys (e.g., `repairs/<ticketId>/intake-1.webp`, `taxonomy/models/iphone-14.webp`) rather than full URLs so endpoint/domain changes never require database migrations.
4. **High-Entropy Public Tokens:** Always look up public customer tracking pages by `repair_tickets.trackingToken` (`nanoid(21)`), never by sequential `ticketNo`.

---

## 6. Optional V1.1 / Future Schema Enhancements

- **`quoteApprovedAt` on `repair_tickets`:** Distinguishes customer approval of a post-diagnostic itemized quote on `/r/[trackingToken]` from the initial intake T&C signature (`signedAt`).
- **`amountTendered` and `paymentReference` on `sales`:** Enables printing cash received + change returned on 80mm thermal receipts and recording DuitNow QR / bank transfer reference numbers.
- **Dedicated `inventory.ts` Expansion (Post-V1):** Only needed if expanding into multi-step inter-branch transit manifests (`stock_transfers`), supplier purchase orders (`purchase_orders`), or scheduled branch stock-takes (`stock_takes`).
