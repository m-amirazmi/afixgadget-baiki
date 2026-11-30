import { z } from "zod";
import {
  paymentMethodEnum,
  saleStatusEnum,
  type Sale,
} from "@/db/schema/sales";
import { moneySchema } from "@/modules/inventory/schema";

export const paymentMethodSchema = z.enum(paymentMethodEnum.enumValues);
export const saleStatusSchema = z.enum(saleStatusEnum.enumValues);

export type PaymentMethod = Sale["paymentMethod"];
export type SaleStatus = Sale["status"];

const optionalNullableUuid = z
  .union([z.uuid(), z.literal("")])
  .nullable()
  .optional()
  .transform((v) => (!v || v === "" ? null : v));

const optionalNullableString = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullable()
    .optional()
    .transform((v) => (!v || v === "" ? null : v));

export const cartLineSchema = z
  .object({
    catalogItemId: optionalNullableUuid,
    serializedUnitId: optionalNullableUuid,
    repairTicketId: optionalNullableUuid,
    description: optionalNullableString(200),
    quantity: z.coerce
      .number()
      .int()
      .positive("Quantity must be at least 1")
      .default(1),
    unitPrice: moneySchema.optional(),
  })
  .refine(
    (line) => Boolean(line.catalogItemId || line.repairTicketId),
    "Each cart item must reference a catalog item or repair ticket",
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
    items: z.array(cartLineSchema).min(1, "Cart cannot be empty"),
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
