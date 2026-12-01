# Baiki POS (`afixgadget-baiki`) — Unified POS & Repair Intake System (GitHub Copilot Requirements)

You are building **Baiki POS** (`afixgadget-baiki` / RMS), a unified Point-of-Sale (POS), Multi-Branch Inventory, and Device Repair Intake web application designed for multi-branch repair shops in Malaysia (initial deployment: **Farah's Repair Shops**).

Follow every architectural decision, scope boundary, database invariant, and security rule in this document strictly. For full table definitions and workflow matrices, refer to `docs/database.md` and `docs/workflows.md`.

---

## 1. Business Context, Volume & Delivery Milestones

- **Target Operational Scale:** ~300 repairs/month average across branches, architected to comfortably handle **500+ repairs/month** during peak periods without performance degradation.
- **Currency & Locale:** Malaysian Ringgit (`MYR` / `RM`), English/Bahasa Melayu counter terminology, supporting Malaysian payment flows (`CASH`, `DUITNOW_QR`, `CARD`, `TRANSFER`).
- **Legacy System Replaced:** Replaces **Deepsky POS**, directly solving two critical operational pain points:
  1. **Stock-tally drift:** Unaudited manual stock edits causing physical vs. system inventory discrepancies.
  2. **Blind cross-branch stock:** Counter staff unable to check live part/product stock across other branches on the spot.
- **Delivery Roadmap:**
  - **Milestone 1 (End of December):** Working demo build tested on counter hardware (80mm thermal receipt printer, USB/Bluetooth barcode scanner).
  - **Milestone 2 (January – February):** Full POS + Repair Intake implementation, legacy Deepsky catalog CSV import, and staff UAT.
  - **Milestone 3 (March / Bulan 3):** Full production cutover prior to Deepsky POS license renewal.

---

## 2. Strict V1 Scope Boundaries & Architectural Guardrails

1. **NO WhatsApp API / External Messaging Queues:** Do NOT build Meta WhatsApp Cloud API integrations, webhook endpoints, SMS gateways, or background job queues. Customers check repair status independently by scanning the QR code printed on their 80mm thermal receipt (`/r/[trackingToken]`).
2. **NO Terminal QR Pairing Tables (`paired_devices` / `pairing_tokens`):** Do NOT create device pairing tables or QR pairing flows. Counter terminals authenticate once via **Better Auth** (`sessions`), resolve their active branch via `outlets.id`, and switch floor staff via 4-digit PIN (`users.pinHash`).
3. **RustFS for Media Attachments (Relative Keys Only):** Use self-hosted **RustFS** (`rustfs/rustfs:latest`) for brand logos (`brands.logoKey`), device model photos (`models.imageKey`), and repair stage photos (`repair_attachments.objectKey`). Always store relative object keys (e.g., `repairs/<ticketId>/intake-1.webp`), never full URLs.
4. **Embedded Digital Signatures Only:** Customer Terms & Conditions (TnC) signatures are captured on an HTML5 `<canvas>` pad and saved directly in PostgreSQL on `repair_tickets.customerSignature` (compact PNG data URL or SVG path string) paired with an immutable `tncSnapshot` text copy and `signedAt` timestamp.
5. **Explicit Status Enums:** Never use `isActive` booleans on domain tables. Always use explicit PostgreSQL status enums (`ACTIVE` / `INACTIVE`).

---

## 3. Tech Stack, Deployment & Architectural Boundaries

- **Framework:** Next.js App Router (TypeScript, React Server Components, Server Actions & Route Handlers).
- **UI & Styling:** Tailwind CSS + Shadcn/UI, built with touch-first ergonomics for counter iPads/tablets and desktop POS terminals.
- **Database & ORM:** PostgreSQL 16 (`postgres:16-alpine`) + **Drizzle ORM** (`db/schema/*.ts` — 6 domain files, 18 tables + `relations.ts`).
- **Authentication & Security:** **Better Auth** (`drizzleAdapter` configured with `usePlural: true`) + HTTP-only cookies (`active_outlet_id` and `active_staff_id`) for fast 4-digit PIN counter switching.
- **Object Storage:** RustFS (`rustfs/rustfs:latest`, S3-compatible API).
- **Thermal Printing & QR:** Browser `@media print` CSS formatted specifically for **80mm thermal receipt printers**, generating QR codes via `qrcode` or `qrcode.react`.
- **Hosting Strategy:**
  - _Demo / Staging:_ Vercel Free + NeonDB Free (or Docker Compose with Postgres 16 + RustFS).
  - _Production Launch:_ Single Node.js server/container on a Singapore VPS (~$5–$6/mo) connected to PostgreSQL and RustFS for low-latency Malaysian counter responsiveness without serverless cold starts.
- **Backend Portability Rule:** Keep all business logic, stock ledger transactions, and authorization checks encapsulated inside `server/dal/*` (Data Access Layer). UI components and Next.js Route Handlers must be thin wrappers over the DAL so the backend can optionally be ported to Go (Golang) in the future without altering the PostgreSQL schema.

---

## 4. Navigation Structure & Core Functional Modules

### Collapsible Sidebar Navigation Hierarchy

```text
📁 DASHBOARD / OVERVIEW (Today's sales, active repairs by status, branch cash summary)
🛒 1. Unified POS
   ├── Product & Accessory Selling (Walk-in retail, IMEI units & barcode scan)
   └── Repair Intake & Checkout (New repair intake + 1-tap ticket settlement)
📦 2. Inventory & Stock
   ├── Live Branch Stock (Instant cross-branch view across outlets)
   ├── Stock Movements / Audit Trail (Immutable ledger of every stock change)
   └── Catalog & Pricing (RETAIL products, PART spare parts, SERVICE labor & serialized IMEIs)
🔧 3. Repair Management
   ├── Active Tickets & Queue (Filter by status, outlet, assigned technician)
   ├── Status & Diagnostic Updates (Technician notes, parts consumption, status logs)
   └── TnC Templates & Signatures (Owner editable TnC + signed customer records)
🗂️ 4. Device Taxonomy (Categories, category scopes, brands & models with RustFS images)
👥 5. Users & Roles (Staff accounts, roles, 4-digit PINs & assigned outlets)
⚙️ 6. Shop Settings (Owner Only — Shop profile, outlets CRUD, receipt headers/footers, master TnC)
```

### Detailed Module Specifications

#### A. Taxonomy vs. Catalog Separation (`taxonomy.ts` vs. `catalog.ts`)

- **Device Taxonomy (`taxonomy.ts`):** Pure visual classification (`categories` -> `brands` -> `models`) with RustFS `logoKey` / `imageKey` and **zero price, SKU, or stock count**. `category_scopes` controls workflow visibility (`REPAIR`, `POS`, or 2 rows for both).
- **Sellable & Billable Catalog (`catalog.ts`):** Unified `catalog_items` table supporting three item types:
  - `RETAIL` (`trackStock: true`): Walk-in accessories and phones.
  - `PART` (`trackStock: true`): Spare parts consumed on repair tickets or sold over the counter.
  - `SERVICE` (`trackStock: false`): Labor and diagnostic fees (skips `outlet_stock` and `stock_movements`).
  - `catalog_items.modelId` (nullable) links model-specific phones/parts to `models.id` for compatibility filtering, while universal items link only to `categoryId` or `brandId`.

#### B. Unified POS (`sales.ts` — Walk-In Retail, IMEI Units & Repair Settlement)

- **Single Unified Cart:** Counter staff can ring up walk-in `RETAIL` items (`catalogItemId`), specific `IN_STOCK` serialized handsets (`serializedUnitId`), **and** one or more `READY` `repair_tickets` (`repairTicketId`) into the exact same checkout cart (`sale_items`).
- **Payment Methods:** Supports `CASH`, `DUITNOW_QR`, `CARD`, and `TRANSFER`.
- **Atomic Settlement (`db.transaction`):** Completing payment inside a single transaction:
  1. Inserts `sales` (`receiptNo`, `subtotal`, `discountAmount`, `total`, `paymentMethod`, `status = 'COMPLETED'`) and `sale_items` (with snapshotted `unitPrice` and `lineTotal`).
  2. Decrements `outlet_stock.quantity` and inserts negative `SALE` rows in `stock_movements` for `RETAIL` items.
  3. Updates sold `serialized_units` (`status = 'SOLD'`, `soldAt = now()`).
  4. Transitions settled `repair_tickets` to `COMPLETED` (`completedAt = now()`) and inserts a `COMPLETED` entry in `repair_status_logs`.

#### C. Repair Intake, Technician Assignment & Digital TnC (`repair.ts`)

- **Fast Intake Form:** Searches `customers` by unique `phone` (or creates a new record), selects Category (`scope = 'REPAIR'`) -> Brand -> Model from `taxonomy.ts`, and captures `deviceImeiOrSerial`, `devicePasscode`, `reportedIssue`, `estimatedPrice`, and optional `assignedTechnicianId`.
- **Technician Assignment (`assignedTechnicianId`):**
  - Frontdesk can assign an active `technician` in the current `outletId` at intake, or leave `assignedTechnicianId = null` so the ticket enters the branch's `INTAKE` queue for a technician to claim when moving status to `DIAGNOSING` or `IN_PROGRESS`.
  - `createdById` records intake staff, `assignedTechnicianId` tracks repair ownership, and `repair_ticket_items.addedById` tracks who consumed each part.
- **Digital TnC & RustFS Attachments:**
  - Copies `shop_settings.tncContent` verbatim into `repair_tickets.tncSnapshot` and saves the HTML5 `<canvas>` signature in `customerSignature` with `signedAt`.
  - Supports uploading `INTAKE`, `DIAGNOSTIC`, and `AFTER_REPAIR` photo evidence to RustFS (`repair_attachments`).
- **80mm Thermal Intake Receipt:** Prints `ticketNo`, customer/device details, `estimatedPrice`, TnC summary, and a QR code pointing to `https://<APP_URL>/r/<trackingToken>`.

#### D. Public Customer Repair Tracker (`/r/[trackingToken]`)

- **Zero-Login Access:** Public route keyed by a high-entropy random `trackingToken` (`nanoid(21)`), never by sequential `ticketNo`.
- **Live Status Timeline:** Renders status history from `repair_status_logs` (`INTAKE` -> `DIAGNOSING` -> `WAITING_PARTS` -> `IN_PROGRESS` -> `READY` -> `COMPLETED` / `CANCELLED`), itemized `repair_ticket_items`, RustFS photos, and read-only `tncSnapshot` + `customerSignature`.

#### E. Live Multi-Branch Stock & Immutable Audit Trail (`catalog.ts`)

- **Instant Cross-Branch Stock Lookup:** Displays live `outlet_stock.quantity` across all `ACTIVE` outlets side-by-side (e.g., `HQ: 4 | Dungun: 1`).
- **Strict Ledger Invariant:** Direct mutations to `outlet_stock.quantity` outside the stock ledger helper are **forbidden**. Every stock change (`STOCK_IN`, `SALE`, `REPAIR_PART`, `TRANSFER`, `ADJUSTMENT`) must execute inside `db.transaction()` and simultaneously update `outlet_stock.quantity` and insert an immutable `stock_movements` row with signed `quantityDelta`, `outletId`, `staffId`, and `referenceId`.

---

## 5. Authentication & Authorization Architecture

Baiki POS uses **Better Auth** combined with **Counter Shift PIN Switching**:

1. **Terminal Login (Better Auth):** An `owner` or `outlet_manager` signs into the counter browser via Better Auth, creating a session in `sessions`.
2. **Active Outlet Resolution (`active_outlet_id` HTTP-only cookie):**
   - Staff assigned to a specific branch (`users.outletId` populated) automatically lock `active_outlet_id` to their `users.outletId`.
   - `owner` accounts (cross-branch access) pick their active branch from the navbar outlet switcher, saving `outlets.id` in `active_outlet_id`.
3. **Fast 4-Digit PIN Switching (`active_staff_id` HTTP-only cookie):**
   - Tapping **Lock / Switch Staff** keeps the Better Auth terminal session active and prompts for a 4-digit PIN verified against `users.pinHash`.
   - Never trust `outletId` or `staffId` from client form payloads—always resolve them from verified server cookies/sessions inside `server/dal/*`.
4. **Role-Based Access Control (`user_role` enum):**
   - `owner`: Full cross-branch access, outlet CRUD, catalog pricing, staff/PIN management, T&C editor, and override approvals.
   - `outlet_manager`: Branch operations, stock-in/transfers/adjustments, technician reassignment, and Manager PIN overrides within their outlet.
   - `technician`: Claim/update repair tickets, upload RustFS attachments, and consume `PART` / `SERVICE` items on tickets.
   - `frontdesk`: Repair intake, customer lookup, POS checkout, and ticket settlement (requires `owner` or `outlet_manager` PIN override for custom discounts or receipt voids).
5. **PIN Brute-Force Rate Limiting:** Enforce per-session/IP rate limiting (max **5 failed PIN attempts** before a **60-second lockout**).

---

## 6. Database Schema (`db/schema/*.ts`)

The PostgreSQL schema is split into **6 domain files** (`18` tables) plus `relations.ts` and `index.ts`. Do **not** alter column names or enums without updating `docs/database.md`:

- `db/schema/shop.ts`: `shop_settings`, `outlets`
- `db/schema/auth.ts`: `users`, `sessions`, `accounts`, `verifications`
- `db/schema/taxonomy.ts`: `categories`, `category_scopes`, `brands`, `models`
- `db/schema/catalog.ts`: `catalog_items`, `outlet_stock`, `serialized_units`, `stock_movements`
- `db/schema/repair.ts`: `customers`, `repair_tickets`, `repair_ticket_items`, `repair_attachments`, `repair_status_logs`
- `db/schema/sales.ts`: `sales`, `sale_items`
- `db/schema/relations.ts`: Drizzle `relations()` definitions for `db.query.*.findMany({ with: { ... } })`
- `db/schema/index.ts`: Barrel export for `drizzle(pool, { schema })` and `drizzle.config.ts`

_(See `docs/database.md` for full Drizzle table definitions and ERD.)_

---

## 7. Hardware & Counter UI Specifications

1. **80mm Thermal Receipt Printing (`@media print`):**
   - Include dedicated thermal print components (`IntakeThermalReceipt` and `SaleThermalReceipt`) resolving branch-specific `outlets.receiptHeader` / `receiptFooter` with fallback to `shop_settings`.
   - Enforce strict CSS print rules so standard browser headers/footers and sidebar UI never print:
     ```css
     @media print {
       @page {
         size: 80mm auto;
         margin: 2mm;
       }
       body * {
         visibility: hidden;
       }
       #thermal-receipt,
       #thermal-receipt * {
         visibility: visible;
       }
       #thermal-receipt {
         position: absolute;
         left: 0;
         top: 0;
         width: 76mm;
         font-family: monospace;
         font-size: 12px;
         color: #000;
       }
     }
     ```
2. **Barcode Scanner Integration:**
   - USB/Bluetooth counter barcode scanners act as HID keyboard wedges (typing digits + `Enter`).
   - In Unified POS and Live Stock Lookup, bind a barcode listener so scanning `catalog_items.barcode`, `catalog_items.sku`, or `serialized_units.imeiOrSerial` immediately adds the item to the cart or opens its cross-branch stock view.
3. **Money & Decimal Handling:**
   - Never use floating-point arithmetic (`number`) for money calculations. Use integer sen (`cents`) or `Decimal.js` arithmetic in TypeScript and `numeric(10, 2)` in PostgreSQL, formatting outputs as `RM 0.00`.

---

## 8. Recommended Project Directory Structure

```text
├── app/
│   ├── (public)/
│   │   ├── login/page.tsx                 # Better Auth email/password login
│   │   └── r/[trackingToken]/page.tsx     # Public customer repair tracker
│   ├── (counter)/                         # Protected by Better Auth session + active_outlet_id + active_staff_id
│   │   ├── layout.tsx                     # Collapsible sidebar + branch/staff switcher + PIN lock modal
│   │   ├── dashboard/page.tsx             # Overview & shift cash summary
│   │   ├── pos/page.tsx                   # Unified POS checkout (Retail, Serialized IMEIs & Repair Tickets)
│   │   ├── intake/page.tsx                # Visual Taxonomy Repair Intake + Canvas TnC + 80mm print
│   │   ├── repairs/page.tsx               # Active tickets queue, technician assignment & parts/status logs
│   │   ├── stock/page.tsx                 # Live cross-branch stock, movements ledger, catalog & CSV import
│   │   ├── taxonomy/page.tsx              # Categories, scopes, brands & models (RustFS uploads)
│   │   ├── users/page.tsx                 # Staff accounts, roles & 4-digit PIN management
│   │   └── settings/page.tsx              # Shop profile, outlets management, TnC editor & receipt headers
│   └── api/
│       ├── auth/[...all]/route.ts         # Better Auth handler
│       └── ...                            # Thin Route Handlers delegating to server/dal/*
├── components/
│   ├── ui/                                # Shadcn/UI primitives
│   ├── signature-pad.tsx                  # Touch & mouse HTML5 <canvas> signature capture
│   ├── manager-pin-modal.tsx              # Owner / Outlet Manager 4-digit PIN override dialog
│   └── thermal-receipt.tsx                # 80mm print layout + QR code generator
├── db/
│   ├── index.ts                           # Singleton Drizzle PostgreSQL client
│   └── schema/                            # shop.ts, auth.ts, taxonomy.ts, catalog.ts, repair.ts, sales.ts, relations.ts, index.ts
└── server/
    ├── auth/                              # Better Auth config, active_outlet_id / active_staff_id helpers, PIN rate limiter
    ├── storage/                           # RustFS S3 client & presigned/upload helpers
    └── dal/                               # Pure transactional business logic (Go-portable boundary)
        ├── stock.dal.ts                   # Atomic stock adjustment, transfer & stock_movements ledger
        ├── repair.dal.ts                  # Ticket creation, technician assignment, TnC snapshot & status logs
        ├── pos.dal.ts                     # Unified checkout, void/discount with manager override, EOD cash tally
        └── taxonomy.dal.ts                # Category/scope/brand/model queries & mutations

docs/
├── database.md                            # Complete Drizzle schema source files & Mermaid ERD
└── workflows.md                           # End-to-end operational workflows, RBAC matrix & invariants
```

---

## 9. Copilot Code Generation Checklist

Whenever generating code for this repository, verify:

- [ ] **No legacy Prisma or QR pairing code:** Use Drizzle ORM (`db/schema/*`), Better Auth, and `outlets.id`—never Prisma, `PairedDevice`, or `PairingToken`.
- [ ] **No WhatsApp API calls:** Zero Meta WhatsApp Cloud API webhooks or messaging queues.
- [ ] **Atomic inventory:** Every `outlet_stock` mutation runs inside `db.transaction()` and inserts a `stock_movements` row with signed `quantityDelta`, `outletId`, and `staffId`.
- [ ] **Price & T&C immutability:** Copy `catalog_items.sellPrice` into `repair_ticket_items.unitPrice` / `sale_items.unitPrice`, and copy `shop_settings.tncContent` into `repair_tickets.tncSnapshot` at write time.
- [ ] **Server-trusted context:** `outletId` and `staffId` are always resolved from verified server cookies/sessions, never trusted from client request bodies.
- [ ] **Audit accountability:** Custom discounts and receipt voids by `frontdesk` enforce `owner` / `outlet_manager` PIN verification and populate `discountApprovedById` or `voidApprovedById`.
