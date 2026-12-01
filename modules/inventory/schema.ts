import { z } from "zod";
import {
  catalogItemStatusEnum,
  catalogItemTypeEnum,
  serializedConditionEnum,
  serializedStatusEnum,
  stockMovementTypeEnum,
  type CatalogItem,
  type SerializedUnit,
  type StockMovement,
} from "@/db/schema/catalog";
import type { Outlet } from "@/db/schema/shop";

export type ActionResult<T = void> =
  | { ok: true; data: T }
  | { ok: false; error: string; fieldErrors?: Record<string, string[]> };

export type BranchStockLevel = {
  outletId: string;
  outletName: string;
  isHq: boolean;
  quantity: number;
  minAlert: number;
};

export type CatalogItemWithStockDTO = CatalogItem & {
  categoryName: string | null;
  brandName: string | null;
  modelName: string | null;
  branchStocks: BranchStockLevel[];
  totalStock: number;
};

export type BarcodeCatalogLookupDTO = Pick<
  CatalogItem,
  | "id"
  | "type"
  | "name"
  | "sku"
  | "barcode"
  | "status"
  | "sellPrice"
  | "trackStock"
  | "trackSerial"
>;

export type StockMovementDTO = {
  id: string;
  catalogItemId: string;
  itemName: string;
  itemSku: string | null;
  outletId: string;
  outletName: string;
  type: StockMovement["type"];
  quantityDelta: number;
  referenceId: string | null;
  note: string | null;
  staffId: string;
  staffName: string;
  createdAt: Date;
};

export type InventoryOutletOption = Pick<Outlet, "id" | "name" | "isHq">;
export type InventorySerializedUnitDTO = Pick<
  SerializedUnit,
  "id" | "imeiOrSerial" | "condition" | "status" | "sellPrice" | "createdAt"
>;

export const catalogItemTypeSchema = z.enum(catalogItemTypeEnum.enumValues);
export const catalogItemStatusSchema = z.enum(catalogItemStatusEnum.enumValues);
export const serializedConditionSchema = z.enum(
  serializedConditionEnum.enumValues,
);
export const serializedStatusSchema = z.enum(serializedStatusEnum.enumValues);
export const stockMovementTypeSchema = z.enum(stockMovementTypeEnum.enumValues);

export type CatalogItemType = CatalogItem["type"];
export type CatalogItemStatus = CatalogItem["status"];
export type SerializedCondition = SerializedUnit["condition"];
export type SerializedStatus = SerializedUnit["status"];
export type StockMovementType = StockMovement["type"];

export const moneySchema = z
  .union([z.number(), z.string().trim()])
  .transform((val) => {
    const num = typeof val === "number" ? val : Number(val);
    return Number.isFinite(num) ? num : NaN;
  })
  .refine(
    (num) => !Number.isNaN(num) && num >= 0,
    "Must be a valid amount >= 0",
  )
  .transform((num) => num.toFixed(2));

const optionalNullableString = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullable()
    .optional()
    .transform((v) => (!v || v === "" ? null : v));

const optionalNullableUuid = z
  .union([z.uuid(), z.literal("")])
  .nullable()
  .optional()
  .transform((v) => (!v || v === "" ? null : v));

export const upsertCatalogItemSchema = z
  .object({
    id: z.uuid().optional(),
    type: catalogItemTypeSchema,
    name: z.string().trim().min(1, "Item name is required").max(140),
    sku: optionalNullableString(60),
    barcode: optionalNullableString(80),
    categoryId: optionalNullableUuid,
    brandId: optionalNullableUuid,
    modelId: optionalNullableUuid,
    costPrice: moneySchema.default("0.00"),
    sellPrice: moneySchema.default("0.00"),
    trackStock: z.boolean().default(true),
    trackSerial: z.boolean().default(false),
    minAlert: z.coerce.number().int().min(0).default(0),
    status: catalogItemStatusSchema.default("ACTIVE"),
  })
  .transform((data) => {
    if (data.type === "SERVICE")
      return { ...data, trackStock: false, trackSerial: false };
    if (data.trackSerial) return { ...data, trackStock: true };
    return data;
  });

export const stockInSchema = z.object({
  catalogItemId: z.uuid("Valid catalog item ID is required"),
  quantity: z.coerce.number().int().positive("Quantity must be at least 1"),
  note: optionalNullableString(250),
});

export const adjustStockSchema = z.object({
  catalogItemId: z.uuid("Valid catalog item ID is required"),
  quantityDelta: z.coerce
    .number()
    .int()
    .refine((n) => n !== 0, "Adjustment delta cannot be 0"),
  note: z
    .string()
    .trim()
    .min(1, "Reason is required for stock adjustment")
    .max(250),
  managerPin: z
    .string()
    .trim()
    .regex(/^\d{4}$/, "Manager 4-digit PIN is required"),
});

export const transferStockSchema = z
  .object({
    catalogItemId: z.uuid("Valid catalog item ID is required"),
    fromOutletId: z.uuid("Source outlet is required"),
    toOutletId: z.uuid("Destination outlet is required"),
    quantity: z.coerce.number().int().positive("Quantity must be at least 1"),
    note: optionalNullableString(250),
  })
  .refine((d) => d.fromOutletId !== d.toOutletId, {
    message: "Source and destination outlets must be different",
    path: ["toOutletId"],
  });

export const registerSerializedUnitSchema = z.object({
  catalogItemId: z.uuid("Valid catalog item ID is required"),
  imeiOrSerial: z
    .string()
    .trim()
    .min(4, "IMEI or serial number is required")
    .max(80),
  condition: serializedConditionSchema.default("USED"),
  costPrice: moneySchema.nullable().optional(),
  sellPrice: moneySchema.nullable().optional(),
});

export type UpsertCatalogItemInput = z.infer<typeof upsertCatalogItemSchema>;
export type StockInInput = z.infer<typeof stockInSchema>;
export type AdjustStockInput = z.infer<typeof adjustStockSchema>;
export type TransferStockInput = z.infer<typeof transferStockSchema>;
export type RegisterSerializedUnitInput = z.infer<
  typeof registerSerializedUnitSchema
>;
