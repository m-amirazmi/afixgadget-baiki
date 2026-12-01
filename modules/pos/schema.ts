import { z } from "zod";
import {
  paymentMethodEnum,
  saleStatusEnum,
  type Sale,
  type SaleItem,
} from "@/db/schema/sales";
import { moneySchema } from "@/modules/inventory/schema";

export type ActionResult<T = void> =
  | { ok: true; data: T }
  | { ok: false; error: string; fieldErrors?: Record<string, string[]> };

export type PosCatalogItemDTO = {
  id: string;
  name: string;
  type: "RETAIL";
  sku: string | null;
  barcode: string | null;
  categoryId: string | null;
  brandId: string | null;
  modelId: string | null;
  categoryName: string | null;
  brandName: string | null;
  modelName: string | null;
  sellPrice: string;
  trackStock: boolean;
  trackSerial: boolean;
  quantity: number;
};

export type PosSerializedUnitDTO = {
  id: string;
  imeiOrSerial: string;
  condition: "NEW" | "USED" | "REFURBISHED";
  sellPrice: string | null;
};

export type PosReadyRepairDTO = {
  id: string;
  ticketNo: string;
  customerName: string;
  customerPhone: string;
  brandName: string;
  modelName: string;
  estimatedPrice: string;
  billedTotal: string;
};

export type SaleSummaryDTO = Sale & {
  outletName: string;
  staffName: string;
  customerName: string | null;
  itemCount: number;
};

export type SaleReceiptDTO = {
  sale: Sale;
  shop: {
    shopName: string;
    registrationNo: string | null;
    phone: string | null;
    receiptHeader: string | null;
    receiptFooter: string | null;
  };
  outlet: {
    id: string;
    name: string;
    address: string | null;
    phone: string | null;
    receiptHeader: string | null;
    receiptFooter: string | null;
  };
  staffName: string;
  customer: {
    name: string;
    phone: string;
  } | null;
  items: SaleItem[];
};

export const paymentMethodSchema = z.enum(paymentMethodEnum.enumValues);
export const saleStatusSchema = z.enum(saleStatusEnum.enumValues);

export type PaymentMethod = Sale["paymentMethod"];
export type SaleStatus = Sale["status"];

const optionalNullableUuid = z
  .union([z.uuid(), z.literal("")])
  .nullable()
  .optional()
  .transform((v) => (!v || v === "" ? null : v));

export const cartLineSchema = z
  .object({
    catalogItemId: optionalNullableUuid,
    serializedUnitId: optionalNullableUuid,
    repairTicketId: optionalNullableUuid,
    quantity: z.coerce
      .number()
      .int()
      .positive("Quantity must be at least 1")
      .default(1),
  })
  .refine(
    (line) => Boolean(line.catalogItemId || line.repairTicketId),
    "Each cart item must reference a catalog item or repair ticket",
  )
  .refine(
    (line) => !(line.catalogItemId && line.repairTicketId),
    "Select either a retail item or a repair ticket",
  )
  .refine(
    (line) => !line.serializedUnitId || Boolean(line.catalogItemId),
    "A serialized unit must reference its catalog item",
  )
  .refine(
    (line) => !(line.repairTicketId && line.quantity !== 1),
    "Repair ticket settlement must have quantity 1",
  )
  .refine(
    (line) => !(line.serializedUnitId && line.quantity !== 1),
    "Serialized IMEI item must have quantity 1",
  );

export const createSaleSchema = z
  .object({
    customerId: optionalNullableUuid,
    items: z
      .array(cartLineSchema)
      .min(1, "Cart cannot be empty")
      .max(100, "A sale cannot contain more than 100 lines"),
    discountAmount: moneySchema.default("0.00"),
    managerPin: z
      .string()
      .trim()
      .regex(/^\d{4}$/, "Manager PIN must be 4 digits")
      .nullable()
      .optional()
      .transform((v) => (!v || v === "" ? null : v)),
    paymentMethod: paymentMethodSchema,
  })
  .refine(
    (data) => Number(data.discountAmount) === 0 || Boolean(data.managerPin),
    {
      message:
        "Manager 4-digit PIN override is required when applying a discount",
      path: ["managerPin"],
    },
  );

export const voidSaleSchema = z.object({
  saleId: z.uuid("Invalid sale receipt ID"),
  managerPin: z
    .string()
    .trim()
    .regex(/^\d{4}$/, "Manager 4-digit PIN is required to void a receipt"),
});

export type CartLineInput = z.infer<typeof cartLineSchema>;
export type CreateSaleInput = z.infer<typeof createSaleSchema>;
export type VoidSaleInput = z.infer<typeof voidSaleSchema>;
