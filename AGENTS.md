<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Project Architecture & Current Implementation State

**Baiki POS (`afixgadget-baiki`)** is a unified POS and smartphone repair intake web application built with **Next.js App Router**, **PostgreSQL 16 + Drizzle ORM**, **Better Auth** (with 4-digit counter PIN shift switching), **RustFS** (S3-compatible object storage), **Zod v4**, and **Bun**.

Treat the live TypeScript codebase in `db/schema/*` and `modules/*` as the single source of truth. Do **not** introduce Prisma, `/src` folders, or terminal device-pairing tables/routes.

### 1. Repository Layout (Root-Level, No `/src`)

- `app/` — Thin Next.js App Router layer (routes, layouts, API handlers). Delegates all queries and mutations to `modules/*/actions.ts`:
  - `app/api/auth/[...all]/route.ts` — Better Auth HTTP route handler.
  - `app/login/` — Public Better Auth terminal login.
  - `app/r/[trackingToken]/` — Public zero-login customer repair status tracker.
  - `app/(counter)/` — Authenticated counter shell (`layout.tsx`) and routes: `/pos`, `/intake`, `/repairs`, `/stock`, `/users`, `/settings`.
- `db/` — Shared Drizzle singleton (`db/index.ts`), migrations (`drizzle/`), seed script (`db/seed.ts`, run via `bun --conditions=react-server db/seed.ts`), and 6 domain schema files (`db/schema/shop.ts`, `auth.ts`, `taxonomy.ts`, `catalog.ts`, `repair.ts`, `sales.ts`, `relations.ts`, `index.ts`).
- `lib/` — Infrastructure singletons:
  - `lib/auth.ts` & `lib/auth-client.ts` — Better Auth server & React client.
  - `lib/storage.ts` — S3-compatible client backed by RustFS (`S3_*` env vars) enforcing relative object keys (`taxonomy/brands/<slug>.webp`, `taxonomy/models/<slug>.webp`, `repairs/<ticketId>/<stage>-<id>.webp`).
- `modules/` — Self-contained domain modules (`auth`, `shop`, `taxonomy`, `users`, `inventory`, `repair`, `pos`). Each domain houses `schema.ts` (Zod v4 + schema-derived types), `dal.ts` (transactional Drizzle queries), `actions.ts` (`"use server"` Server Actions), and feature UI components (`components/`).

### 2. Server/Client & Module Boundaries (Strict)

- **Server-only isolation:** `import "server-only";` lives in `dal.ts`, `modules/auth/pin.ts`, `modules/auth/counter-session.ts`, and `modules/auth/guards.ts`—never in `db/index.ts`, `db/schema/*`, `modules/auth/pin-hash.ts`, or `modules/*/schema.ts`.
- **Client Component imports:** Client Components must import Server Actions exclusively from `@/modules/<domain>/actions` and types/schemas from `@/modules/<domain>/schema` or `@/db/schema/*`. Never import `dal.ts` or barrel files that re-export `"server-only"` modules into Client Components.
- **Action return contract:** All Server Actions return `ActionResult<T>`:
  `{ ok: true; data: T } | { ok: false; error: string; fieldErrors?: Record<string, string[]> }`.
- **Zod v4 conventions:** Always use standalone `z.flattenError(parsed.error).fieldErrors` (never deprecated `parsed.error.flatten()`).
- **Auth & RBAC guards:**
  - `requireCounterSession()` resolves `{ outlet: { id, ... }, staff: { id, ... } }` from verified HTTP-only cookies.
  - `requireRole(["OWNER"])` or `requireRole(["OWNER", "OUTLET_MANAGER"])` enforces role gates.
  - `verifyManagerOverridePin(pin, rateLimitKey)` validates manager overrides (discounts, receipt voids, stock adjustments) with `rateLimitKey` scoped to `${session.outlet.id}:${session.staff.id}`.
- **Database enum literals (uppercase):**
  - `user_role`: `"OWNER" | "OUTLET_MANAGER" | "TECHNICIAN" | "FRONTDESK"`
  - Status enums: `"ACTIVE" | "INACTIVE"`
  - `category_scope`: `"REPAIR" | "POS"`
  - `catalog_item_type`: `"RETAIL" | "PART" | "SERVICE"`
  - `repair_status`: `"INTAKE" | "DIAGNOSING" | "WAITING_PARTS" | "IN_PROGRESS" | "READY" | "COMPLETED" | "CANCELLED"`
  - `payment_method`: `"CASH" | "DUITNOW_QR" | "CARD" | "TRANSFER"`

### 3. Available Domain Actions (`modules/*/actions.ts`)

- **`modules/shop/actions.ts`:** `getShopSettingsAction`, `updateShopSettingsAction`, `listOutletsAction`, `createOutletAction`, `updateOutletAction`
- **`modules/taxonomy/actions.ts`:** `getTaxonomyTreeAction`, `listCategoriesAction`, `listBrandsAction`, `listModelsAction`, `saveCategoryAction`, `saveBrandAction`, `saveModelAction`
- **`modules/users/actions.ts`:** `listStaffAction`, `listOutletTechniciansAction`, `createStaffAction`, `updateStaffAction`, `resetStaffPinAction`
- **`modules/inventory/actions.ts`:** `listCatalogWithStockAction`, `scanBarcodeAction`, `saveCatalogItemAction`, `stockInAction`, `adjustStockAction`, `transferStockAction`, `registerSerializedUnitAction`, `listAvailableSerializedUnitsAction`, `listStockMovementsAction`
- **`modules/repair/actions.ts`:** `findCustomerByPhoneAction`, `createRepairTicketAction`, `listRepairTicketsAction`, `getRepairTicketDetailAction`, `claimRepairTicketAction`, `assignRepairTechnicianAction`, `updateRepairStatusAction`, `addRepairTicketItemAction`, `removeRepairTicketItemAction`, `addRepairAttachmentAction`, `deleteRepairAttachmentAction`, `getPublicRepairTrackerAction`
- **`modules/pos/actions.ts`:** `createSaleAction`, `voidSaleAction`, `listSalesAction`, `getSaleReceiptAction`, `listReadyRepairsForPosAction`

### 4. Phase 5 UI & Counter Hardware Rules

- **Counter Shell (`app/(counter)/layout.tsx`):** Collapsible sidebar for route navigation (`/pos`, `/intake`, `/repairs`, `/stock`, `/users`, `/settings`). Keep the top header strictly for active branch badge/switcher, active staff indicator, and 4-digit PIN lock/switch trigger—never put primary route links in the header. Enforce `OWNER`-only UI hiding and server-side route protection on `/users` and `/settings`.
- **Visual Device Picker:** Render `taxonomy` (`categories` → `brands` → `models`) as touch-friendly visual cards with RustFS images, filtered by scope (`REPAIR` on `/intake`, `POS` on `/pos`). Never mix taxonomy tables with stock counts.
- **Repair Intake (`/intake`):** Customer phone lookup/auto-fill (`findCustomerByPhoneAction`), visual device picker, optional technician dropdown (`listOutletTechniciansAction`), HTML5 `<canvas>` T&C signature pad saved as PNG data URL, and 80mm thermal intake receipt printout with `/r/[trackingToken]` QR code.
- **Technician Workbench (`/repairs`):** Unassigned `INTAKE` queue with one-tap self-claim (`claimRepairTicketAction`), status progression (`DIAGNOSING` → `WAITING_PARTS` → `IN_PROGRESS` → `READY`), RustFS photo uploads (`INTAKE`, `DIAGNOSTIC`, `AFTER_REPAIR`), and parts/service line-item billing (`PART` auto-deducts stock; `SERVICE` skips stock).
- **Unified POS Checkout (`/pos`):** Combines walk-in `RETAIL` items, global HID barcode scanner input (ignore rapid keystrokes when an `<input>`/`<textarea>` is focused), `IN_STOCK` IMEI selection (`listAvailableSerializedUnitsAction`), and `READY` repair ticket settlement (`listReadyRepairsForPosAction`) in one cart across `CASH`, `DUITNOW_QR`, `CARD`, and `TRANSFER`.
- **80mm Thermal Receipts:** Use dedicated `@media print` stylesheets (`80mm` page width, zero margins, monochrome high-contrast layout, hiding counter chrome) for both repair intake tickets and POS sales receipts (`getSaleReceiptAction`).

### 5. UI Styling

Follow [`docs/styling.md`](docs/styling.md) for the shared square-corner rule.
Use `rounded-none` for UI elements and do not introduce rounded corners without
an explicit request.

Before changing Next.js code, read the matching version-specific guide under `node_modules/next/dist/docs/`.
